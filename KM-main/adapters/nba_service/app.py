import os
import time
import json
import logging
import threading
import requests
import random
from urllib.parse import quote
from typing import Any, Dict, List, Tuple, Optional
from datetime import datetime, timezone, timedelta
from flask import Flask, jsonify, request
from flask_cors import CORS

# ==========================================
# Configuration & Setup
# ==========================================

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler()
    ]
)
logger = logging.getLogger('NBA_Service')

# Environment Variables
BASE_URL = (os.environ.get('NEXT_PUBLIC_API_BASE_URL') or os.environ.get('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')
ADMIN_TOKEN = os.environ.get('ADMIN_BEARER_TOKEN')
CONTRACT_ADDRESS = os.environ.get('CONTRACT_ADDRESS') # SVC_TOKEN
ADMIN_TOKEN = os.environ.get('ADMIN_BEARER_TOKEN')
ONCHAIN_ENABLED = os.environ.get('ONCHAIN_ETH_ENABLED', 'false').lower() == 'true'
DATABASE_URL = os.environ.get("DATABASE_URL")
NBA_SOURCE_URL = os.environ.get("NBA_SCOREBOARD_REMOTE")

app = Flask(__name__)
CORS(app)

# ==========================================
# Database Manager
# ==========================================

class DBManager:
    def __init__(self):
        self.db_url = DATABASE_URL
        self.conn = None

    def connect(self):
        if not self.db_url:
            logger.warning("DATABASE_URL not set, skipping DB connection")
            return
        try:
            import psycopg2
            self.conn = psycopg2.connect(self.db_url)
            logger.info("Connected to PostgreSQL database")
        except ImportError:
            logger.error("psycopg2 not installed, DB operations will fail")
        except Exception as e:
            logger.error(f"Failed to connect to database: {e}")
            raise

    def close(self):
        if self.conn:
            self.conn.close()
            self.conn = None

    def execute_batch(self, query, data):
        if not self.conn:
            self.connect()
        if not self.conn:
            return
        try:
            from psycopg2.extras import execute_values
            with self.conn.cursor() as cur:
                execute_values(cur, query, data)
                self.conn.commit()
        except Exception as e:
            self.conn.rollback()
            logger.error(f"Error executing batch: {e}")
            raise

# ==========================================
# Helper Functions (Restored)
# ==========================================

def extract_scoreboard_data(data: dict):
    """Extract and normalize scoreboard data from scoreboardv2 API"""
    result = {
        'games': [],
        'lineScores': [],
        'teamLeaders': [],
        'standings': {'east': [], 'west': []}
    }
    
    if not data.get('resultSets'):
        return result
    
    # Extract data from different result sets
    for rs in data['resultSets']:
        name = rs.get('name', '')
        headers = rs.get('headers', [])
        rows = rs.get('rowSet', [])
        
        if name == 'GameHeader':
            result['games'] = [dict(zip(headers, row)) for row in rows]
        elif name == 'LineScore':
            result['lineScores'] = [dict(zip(headers, row)) for row in rows]
        elif name == 'TeamLeaders':
            result['teamLeaders'] = [dict(zip(headers, row)) for row in rows]
        elif name == 'EastConfStandingsByDay':
            result['standings']['east'] = [dict(zip(headers, row)) for row in rows]
        elif name == 'WestConfStandingsByDay':
            result['standings']['west'] = [dict(zip(headers, row)) for row in rows]
    
    return result

def normalize_games(scoreboard_data: dict):
    """Normalize games data with complete statistics"""
    games = []
    game_headers = scoreboard_data.get('games', [])
    line_scores = scoreboard_data.get('lineScores', [])
    team_leaders = scoreboard_data.get('teamLeaders', [])
    
    # Create lookup maps for line scores and team leaders
    line_score_map = {}
    for ls in line_scores:
        game_id = ls.get('GAME_ID')
        if game_id not in line_score_map:
            line_score_map[game_id] = []
        line_score_map[game_id].append(ls)
    
    leader_map = {}
    for tl in team_leaders:
        game_id = tl.get('GAME_ID')
        team_id = tl.get('TEAM_ID')
        key = f"{game_id}_{team_id}"
        leader_map[key] = tl
    
    for game in game_headers:
        try:
            game_id = game.get('GAME_ID', '')
            
            # Get line scores for this game
            game_line_scores = line_score_map.get(game_id, [])
            home_line = next((ls for ls in game_line_scores if ls.get('TEAM_ID') == game.get('HOME_TEAM_ID')), {})
            away_line = next((ls for ls in game_line_scores if ls.get('TEAM_ID') == game.get('VISITOR_TEAM_ID')), {})
            
            # Get team leaders
            home_leader = leader_map.get(f"{game_id}_{game.get('HOME_TEAM_ID')}", {})
            away_leader = leader_map.get(f"{game_id}_{game.get('VISITOR_TEAM_ID')}", {})
            
            # Build comprehensive game data
            game_data = {
                'gameId': game_id,
                'gameDate': game.get('GAME_DATE_EST'),
                'gameStatus': game.get('GAME_STATUS_TEXT'),
                'gameStatusId': int(game.get('GAME_STATUS_ID', 0)),
                'gameTimeUTC': game.get('GAME_TIME_UTC'),
                'gameCode': game.get('GAMECODE'),
                'season': game.get('SEASON'),
                'livePeriod': int(game.get('LIVE_PERIOD', 0)),
                'livePCTime': game.get('LIVE_PC_TIME'),
                'arena': game.get('ARENA_NAME'),
                'broadcast': {
                    'national': game.get('NATL_TV_BROADCASTER_ABBREVIATION'),
                    'home': game.get('HOME_TV_BROADCASTER_ABBREVIATION'),
                    'away': game.get('AWAY_TV_BROADCASTER_ABBREVIATION')
                },
                'homeTeam': {
                    'teamId': game.get('HOME_TEAM_ID'),
                    'teamName': game.get('HOME_TEAM_NAME'),
                    'teamCity': game.get('HOME_TEAM_CITY'),
                    'teamAbbreviation': game.get('HOME_TEAM_ABBREVIATION'),
                    'score': int(home_line.get('PTS') or 0) if home_line else 0,
                    'wins': int(home_line.get('TEAM_WINS_LOSSES', '').split('-')[0]) if home_line and home_line.get('TEAM_WINS_LOSSES') and '-' in home_line.get('TEAM_WINS_LOSSES', '') else 0,
                    'losses': int(home_line.get('TEAM_WINS_LOSSES', '').split('-')[1]) if home_line and home_line.get('TEAM_WINS_LOSSES') and '-' in home_line.get('TEAM_WINS_LOSSES', '') else 0,
                    'quarters': {
                        'Q1': int(home_line.get('PTS_QTR1') or 0) if home_line else 0,
                        'Q2': int(home_line.get('PTS_QTR2') or 0) if home_line else 0,
                        'Q3': int(home_line.get('PTS_QTR3') or 0) if home_line else 0,
                        'Q4': int(home_line.get('PTS_QTR4') or 0) if home_line else 0,
                        'OT1': int(home_line.get('PTS_OT1') or 0) if home_line else 0,
                        'OT2': int(home_line.get('PTS_OT2') or 0) if home_line else 0,
                    },
                    'stats': {
                        'fieldGoalPct': float(home_line.get('FG_PCT') or 0) if home_line else 0,
                        'freeThrowPct': float(home_line.get('FT_PCT') or 0) if home_line else 0,
                        'threePointPct': float(home_line.get('FG3_PCT') or 0) if home_line else 0,
                        'assists': int(home_line.get('AST') or 0) if home_line else 0,
                        'rebounds': int(home_line.get('REB') or 0) if home_line else 0,
                        'turnovers': int(home_line.get('TOV') or 0) if home_line else 0,
                    },
                    'leader': {
                        'points': {
                            'playerId': home_leader.get('PTS_PLAYER_ID'),
                            'playerName': home_leader.get('PTS_PLAYER_NAME'),
                            'points': int(home_leader.get('PTS') or 0) if home_leader else 0
                        },
                        'rebounds': {
                            'playerId': home_leader.get('REB_PLAYER_ID'),
                            'playerName': home_leader.get('REB_PLAYER_NAME'),
                            'rebounds': int(home_leader.get('REB') or 0) if home_leader else 0
                        },
                        'assists': {
                            'playerId': home_leader.get('AST_PLAYER_ID'),
                            'playerName': home_leader.get('AST_PLAYER_NAME'),
                            'assists': int(home_leader.get('AST') or 0) if home_leader else 0
                        }
                    } if home_leader else {}
                },
                'awayTeam': {
                    'teamId': game.get('VISITOR_TEAM_ID'),
                    'teamName': game.get('VISITOR_TEAM_NAME'),
                    'teamCity': game.get('VISITOR_TEAM_CITY'),
                    'teamAbbreviation': game.get('VISITOR_TEAM_ABBREVIATION'),
                    'score': int(away_line.get('PTS') or 0) if away_line else 0,
                    'wins': int(away_line.get('TEAM_WINS_LOSSES', '').split('-')[0]) if away_line and away_line.get('TEAM_WINS_LOSSES') and '-' in away_line.get('TEAM_WINS_LOSSES', '') else 0,
                    'losses': int(away_line.get('TEAM_WINS_LOSSES', '').split('-')[1]) if away_line and away_line.get('TEAM_WINS_LOSSES') and '-' in away_line.get('TEAM_WINS_LOSSES', '') else 0,
                    'quarters': {
                        'Q1': int(away_line.get('PTS_QTR1') or 0) if away_line else 0,
                        'Q2': int(away_line.get('PTS_QTR2') or 0) if away_line else 0,
                        'Q3': int(away_line.get('PTS_QTR3') or 0) if away_line else 0,
                        'Q4': int(away_line.get('PTS_QTR4') or 0) if away_line else 0,
                        'OT1': int(away_line.get('PTS_OT1') or 0) if away_line else 0,
                        'OT2': int(away_line.get('PTS_OT2') or 0) if away_line else 0,
                    },
                    'stats': {
                        'fieldGoalPct': float(away_line.get('FG_PCT') or 0) if away_line else 0,
                        'freeThrowPct': float(away_line.get('FT_PCT') or 0) if away_line else 0,
                        'threePointPct': float(away_line.get('FG3_PCT') or 0) if away_line else 0,
                        'assists': int(away_line.get('AST') or 0) if away_line else 0,
                        'rebounds': int(away_line.get('REB') or 0) if away_line else 0,
                        'turnovers': int(away_line.get('TOV') or 0) if away_line else 0,
                    },
                    'leader': {
                        'points': {
                            'playerId': away_leader.get('PTS_PLAYER_ID'),
                            'playerName': away_leader.get('PTS_PLAYER_NAME'),
                            'points': int(away_leader.get('PTS') or 0) if away_leader else 0
                        },
                        'rebounds': {
                            'playerId': away_leader.get('REB_PLAYER_ID'),
                            'playerName': away_leader.get('REB_PLAYER_NAME'),
                            'rebounds': int(away_leader.get('REB') or 0) if away_leader else 0
                        },
                        'assists': {
                            'playerId': away_leader.get('AST_PLAYER_ID'),
                            'playerName': away_leader.get('AST_PLAYER_NAME'),
                            'assists': int(away_leader.get('AST') or 0) if away_leader else 0
                        }
                    } if away_leader else {}
                }
            }
            games.append(game_data)
        except Exception as e:
            logger.error(f"Error processing game {game.get('GAME_ID', 'unknown')}: {e}")
            continue
    
    return games

def try_scoreboard(date: str | None):
    # Prefer remote source if configured
    src = NBA_SOURCE_URL
    if src:
        try:
            r = requests.get(src, timeout=10)
            j = r.json() if 'application/json' in (r.headers.get('content-type') or '') else {}
            if 'games' in j:
                return j['games']
            else:
                scoreboard_data = extract_scoreboard_data(j)
                return normalize_games(scoreboard_data)
        except Exception as e:
            logger.warning(f"Error fetching from remote source: {e}")
    
    # Try scoreboardv2 API first
    try:
        from nba_api.stats.endpoints import scoreboardv2
        if date and len(date) == 8 and date.isdigit():
             formatted_date = f"{date[:4]}-{date[4:6]}-{date[6:8]}"
        else:
             formatted_date = date

        sb = scoreboardv2.ScoreboardV2(game_date=formatted_date)
        data = sb.get_dict()
        scoreboard_data = extract_scoreboard_data(data)
        return normalize_games(scoreboard_data)
    except Exception as e:
        logger.warning(f"Error fetching from scoreboardv2 API: {e}")
    
    # Fallback to live API if scoreboardv2 fails
    try:
        from nba_api.live.nba.endpoints import scoreboard
        sb = scoreboard.ScoreBoard() if not date else scoreboard.ScoreBoard(gameDate=date)
        data = sb.get_dict()
        if 'games' in data:
            return data['games']
    except Exception as e:
        logger.warning(f"Error fetching from live API: {e}")
    
    # Final fallback to mock data
    try:
        from mock_data import create_mock_scoreboard_data
        mock_data = create_mock_scoreboard_data()
        logger.info("Using mock data for testing")
        return mock_data['games']
    except Exception as e:
        logger.error(f"Error loading mock data: {e}")
        return []

def parse_utils_result_set(result_set):
    if not result_set: return []
    headers = result_set['headers']
    rows = result_set['rowSet']
    return [dict(zip(headers, row)) for row in rows]

# ==========================================
# Ingestion Logic 
# ==========================================

class TeamIngester:
    def __init__(self, db_manager): self.db = db_manager
    def run(self):
        try:
            from nba_api.stats.static import teams as static_teams
            from nba_api.stats.endpoints import teaminfocommon
            logger.info("Starting teams ingestion...")
            nba_teams = static_teams.get_teams()
            teams_data = []
            for team in nba_teams:
                try:
                    time.sleep(0.5)
                    t_id = team['id']; info = teaminfocommon.TeamInfoCommon(team_id=t_id).get_normalized_dict()['TeamInfoCommon'][0]
                    teams_data.append((t_id, team['full_name'], team['abbreviation'], team['city'], team['year_founded'], f"https://cdn.nba.com/logos/nba/{t_id}/global/L/logo.svg", info.get('TEAM_CONFERENCE'), info.get('TEAM_DIVISION')))
                except Exception as e: logger.error(f"Error processing team {team.get('full_name')}: {e}")
            if teams_data:
                self.db.execute_batch("""
                    INSERT INTO nba_teams (team_id, full_name, abbreviation, city, founded_year, logo_url, conference, division) VALUES %s
                    ON CONFLICT (team_id) DO UPDATE SET full_name = EXCLUDED.full_name, abbreviation = EXCLUDED.abbreviation, logo_url = EXCLUDED.logo_url, conference = EXCLUDED.conference, division = EXCLUDED.division, updated_at = CURRENT_TIMESTAMP;
                """, teams_data)
                logger.info(f"Ingested {len(teams_data)} teams")
        except Exception as e: logger.error(str(e))

class PlayerIngester:
    def __init__(self, db_manager): self.db = db_manager
    def run(self):
        try:
            from nba_api.stats.static import teams as static_teams
            from nba_api.stats.endpoints import commonteamroster
            logger.info("Starting players ingestion...")
            nba_teams = static_teams.get_teams()
            for team in nba_teams:
                try:
                    time.sleep(0.5); t_id = team['id']; roster = commonteamroster.CommonTeamRoster(team_id=t_id).get_normalized_dict()['CommonTeamRoster']; players_data = []
                    for p in roster:
                        p_id = p['PLAYER_ID']
                        players_data.append((p_id, t_id, p['PLAYER'], p['POSITION'], p['NUM'], p['AGE'], p['HEIGHT'], p['WEIGHT'], f"https://ak-static.cms.nba.com/wp-content/uploads/headshots/nba/latest/260x190/{p_id}.png", True))
                    if players_data:
                        self.db.execute_batch("""
                            INSERT INTO nba_players (player_id, team_id, full_name, position, jersey_number, age, height, weight, photo_url, active) VALUES %s
                            ON CONFLICT (player_id) DO UPDATE SET team_id = EXCLUDED.team_id, full_name = EXCLUDED.full_name, active = EXCLUDED.active, updated_at = CURRENT_TIMESTAMP;
                        """, players_data)
                        logger.info(f"Ingested {len(players_data)} players for {team['full_name']}")
                except Exception as e: logger.error(f"Error processing roster for {team['full_name']}: {e}")
        except Exception as e: logger.error(str(e))

class ScheduleIngester:
    def __init__(self, db_manager): 
        self.db = db_manager
        self.url = "http://data.nba.com/data/10s/v2015/json/mobile_teams/nba/2025/league/00_full_schedule.json"
    def run(self):
        logger.info("Starting schedule ingestion...")
        try:
            r = requests.get(self.url.replace('2025', '2024'), timeout=30)
            if not r.ok: r = requests.get(self.url, timeout=30)
            data = r.json(); games_data = []
            for month in data.get('lscd', []):
                for game in month.get('mscd', {}).get('g', []):
                    try:
                        status = 'Scheduled'
                        if game.get('st') == 2: status = 'Live'
                        elif game.get('st') == 3: status = 'Finished'
                        games_data.append((game['gid'], 'nba', 'NBA', '2024-25', game['h']['tid'], game['v']['tid'], f"{game['gdtutc']}T{game['utctm']}:00Z", status, int(game['h']['s']) if game['h'].get('s') else None, int(game['v']['s']) if game['v'].get('s') else None, f"{game.get('an')}, {game.get('ac')}"))
                    except: continue
            if games_data:
                self.db.execute_batch("""
                    INSERT INTO fixtures (external_id, sport, league_name, season, home_team_id, away_team_id, start_time, status, home_score, away_score, venue) VALUES %s
                    ON CONFLICT (external_id) DO UPDATE SET start_time = EXCLUDED.start_time, status = EXCLUDED.status, home_score = EXCLUDED.home_score, away_score = EXCLUDED.away_score, updated_at = CURRENT_TIMESTAMP;
                """, games_data)
                logger.info(f"Ingested {len(games_data)} schedule items")
        except Exception as e: logger.error(f"Schedule ingestion failed: {e}")

# ==========================================
# Live Sync Logic
# ==========================================

class LiveSyncService:
    def __init__(self): self.running = False; self.thread = None
    def start(self): 
        if not self.running: self.running = True; self.thread = threading.Thread(target=self._run_adaptive_loop, daemon=True); self.thread.start(); logger.info("Live Sync Service started with adaptive scheduling")
    def _run_adaptive_loop(self):
        try:
            from scheduler import adaptive_stream
            adaptive_stream(self._run_once)
        except ImportError:
            logger.warning("scheduler module not found, falling back to fixed interval")
            self._run_fixed_loop()
    def _run_fixed_loop(self):
        while self.running:
            try: self._run_once()
            except Exception as e: logger.error(f"Live Sync Cycle Error: {e}")
            time.sleep(15)
    def stop(self):
        if self.running:
            self.running = False
            if self.thread and self.thread.is_alive():
                self.thread.join(timeout=30)
            logger.info("Live Sync Service stopped")
    def _run_once(self):
        games = self._fetch_games()
        if not games: 
            logger.debug("No games found in this cycle")
            return
        odds_map = self._fetch_odds()
        logger.info(f"Processing {len(games)} games with odds for {len(odds_map)} games")
        for game in games: self._process_game(game, odds_map)
    def _fetch_games(self):
        try:
            r = requests.get("https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json", timeout=10)
            if r.ok: return r.json().get('scoreboard', {}).get('games', [])
        except: pass
        return []
    def _fetch_odds(self):
        try:
            from nba_api.live.nba.endpoints import Odds
            return {g['gameId']: g for g in Odds().get_dict().get('games', [])}
        except: return {}
    def _parse_clock(self, clock_str):
        try:
            if not clock_str or ':' not in clock_str: return 0
            parts = clock_str.strip().split(':')
            return int(parts[0]) * 60 + int(parts[1])
        except: return 0

    def _process_game(self, game, odds_map):
        try:
            gid = game['gameId']; status_text = game['gameStatusText'].strip()
            status = 'pending'
            if 'Final' in status_text: status = 'settled'
            elif 'Game' in status_text or 'Q' in status_text or ':' in status_text: status = 'active'
            
            period = int(game.get('livePeriod', 0))
            clock_str = game.get('livePCTime', '')
            clock_seconds = self._parse_clock(clock_str)
            
            game_odds = odds_map.get(gid)
            
            self._sync_market(game, status, int(game['homeTeam']['score']), int(game['awayTeam']['score']), gid, period, clock_seconds, game_odds)
        except Exception as e: logger.debug(f"Game process error: {e}")

    def admin_bind_onchain(self, internal_id: int, onchain_market_id: int, contract_address: str | None = None) -> Dict[str, Any]:
        u = f"{BASE_URL}/admin/markets/{internal_id}/bind_onchain"
        body = {'onchain_market_id': int(onchain_market_id), 'contract_address': str(contract_address or (CONTRACT_ADDRESS or ''))}
        hs = (ADMIN_TOKEN and {'authorization': f"Bearer {ADMIN_TOKEN}"}) or {}
        try:
            r = requests.post(u, json=body, headers=hs, timeout=8)
            return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
        except Exception as e:
            return {'ok': False, 'error': str(e)}

    def get_market_internal_id(self, market_id: str) -> int:
        info = self.get_market_info(market_id)
        val = info.get('id')
        return int(val) if val else 0

    def get_market_info(self, market_id: str) -> Dict[str, Any]:
        try:
            u = f"{BASE_URL}/markets/raw/by-market-id?market_id={quote(str(market_id), safe='')}&latest=true&limit=1"
            r = requests.get(u, timeout=8)
            j = r.json()
            arr = j.get('data') if isinstance(j, dict) else None
            if isinstance(arr, list) and arr:
                row = arr[0]
                if isinstance(row, dict):
                    return row
        except Exception:
            pass
        # Fallback
        try:
            u2 = f"{BASE_URL}/markets/{quote(str(market_id), safe='')}"
            r2 = requests.get(u2, timeout=8)
            j2 = r2.json()
            d2 = j2.get('data') if isinstance(j2, dict) else None
            return d2 or {}
        except Exception:
            return {}

    def update_market_status_public(self, internal_id: int, expected_version: int, status: str, end_time_iso: str | None = None) -> Dict[str, Any]:
        u = f"{BASE_URL}/markets/{internal_id}"
        body: Dict[str, Any] = {'expected_version': int(expected_version), 'status': status}
        if end_time_iso:
            body['end_time'] = end_time_iso
        try:
            r = requests.put(u, json=body, timeout=8)
            return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
        except Exception as e:
            return {'ok': False, 'error': str(e)}

    def update_status_retry(self, mid_str: str, internal_id: int, status: str, end_time_iso: str | None = None) -> None:
        info = self.get_market_info(mid_str)
        ver = int(info.get('version') or 0)
        res = self.update_market_status_public(internal_id, ver, status, end_time_iso)
        if not bool(res.get('ok')):
            info2 = self.get_market_info(mid_str)
            ver2 = int(info2.get('version') or 0)
            _ = self.update_market_status_public(internal_id, ver2, status, end_time_iso)

    def _sync_market(self, game, status, home_score, away_score, gid, period, clock_seconds, odds_data):
        mid = int(gid)
        mid_str = str(mid)
        ts = int(time.time() * 1000)
        
        home = game['homeTeam']['teamName']
        away = game['awayTeam']['teamName']
        start = game['gameTimeUTC']
        end = (datetime.fromisoformat(game['gameTimeUTC'].replace('Z','+00:00')) + timedelta(hours=3)).isoformat()
        
        # 1. Update Market Metadata (Period/Clock/Scores)
        # 1. Check if market already exists
        internal_id = self.get_market_internal_id(mid_str)
        
        if internal_id == 0:
            # Market does not exist, create it
            payload = {
                'market_id': mid, 'title': f"{home} vs {away}", 'description': 'NBA Match',
                'option_a': home, 'option_b': away, 'start_time': start, 'end_time': end,
                'status': status, 'home_name': home, 'away_name': away,
                'home_code': game['homeTeam']['teamId'], 'away_code': game['awayTeam']['teamId'], 'league': 'NBA',
                'home_score': home_score, 'away_score': away_score, 'api_match_id': int(gid) if str(gid).isdigit() else 0,
                'period': period, 'clock_seconds': clock_seconds
            }
            try: 
                r = requests.post(f"{BASE_URL}/markets", json=payload, timeout=5)
                if not r.ok:
                    logger.error(f"Market create failed: {r.status_code} {r.text}")
                else:
                    logger.debug(f"Market created: {r.status_code}")
                    # Fetch ID again after creation
                    internal_id = self.get_market_internal_id(mid_str)
            except Exception as e:
                logger.error(f"Error creating market: {e}")
        else:
             logger.debug(f"Market {mid_str} already exists (id={internal_id}), skipping creation")

        if internal_id == 0:
            logger.warning(f"Failed to get internal ID for market {mid_str}")
            return
            
        # 3. Update status
        self.update_status_retry(mid_str, internal_id, status)
        
        # 4. On-chain create & bind if not bound
        try:
            info = self.get_market_info(mid_str)
            addr = str((info.get('market_address') or info.get('contract_address') or '')).strip()
            enabled = ONCHAIN_ENABLED
            token_set = bool(CONTRACT_ADDRESS)
            logger.debug(f"[onchain.sync.conditions] internal_id={internal_id} market_id={mid_str} addr_set={bool(addr)} enabled={enabled} token_set={token_set}")
            
            if (not addr) and enabled and token_set:
                st = int(datetime.utcnow().timestamp())
                et = st + 3 * 3600
                u = BASE_URL.replace('/api/v1', '') + '/api/v1/onchain/public/markets/create'
                body = {
                    'title': f"{home} vs {away}",
                    'description': f"{home} vs {away}",
                    'option_a': home,
                    'option_b': away,
                    'start_time': st,
                    'end_time': et
                }
                masked = (CONTRACT_ADDRESS[:6] + '...' + CONTRACT_ADDRESS[-4:]) if isinstance(CONTRACT_ADDRESS, str) and len(CONTRACT_ADDRESS) >= 10 else 'set'
                logger.info(f"[onchain.create] start url={u} token={masked} title='{body['title']}' st={st} et={et}")
                hs = {'content-type': 'application/json', 'X-Service-Token': CONTRACT_ADDRESS}
                rc = requests.post(u, json=body, headers=hs, timeout=25)
                body_c = (rc.json() if 'application/json' in (rc.headers.get('content-type') or '') else rc.text)
                logger.info(f"[onchain.create] status={rc.status_code} ok={rc.ok} body={body_c}")
                on_id = None
                try:
                    if isinstance(body_c, dict):
                        data = body_c.get('data') or body_c
                        on_id = data.get('marketId') or data.get('market_id')
                except Exception:
                    on_id = None
                    
                if (not rc.ok) and rc.status_code == 409:
                    ua = BASE_URL.replace('/api/v1', '') + '/api/v1/admin/onchain/markets/create'
                    hsa = {'content-type': 'application/json'}
                    if ADMIN_TOKEN: hsa['authorization'] = f"Bearer {ADMIN_TOKEN}"
                    rca = requests.post(ua, json=body, headers=hsa, timeout=25)
                    body_a = (rca.json() if 'application/json' in (rca.headers.get('content-type') or '') else rca.text)
                    logger.info(f"[onchain.create.admin] status={rca.status_code} ok={rca.ok} body={body_a}")
                    if isinstance(body_a, dict):
                        da = body_a.get('data') or body_a
                        on_id = da.get('marketId') or da.get('market_id')
                        
                if on_id and internal_id > 0:
                    logger.info(f"[onchain.bind.admin] internal_id={internal_id} onchain_market_id={on_id}")
                    rb = self.admin_bind_onchain(int(internal_id), int(on_id), CONTRACT_ADDRESS)
                    logger.info(f"[onchain.bind.admin] resp ok={rb.get('ok')} status={rb.get('status')} body={rb.get('body')}")
                elif not on_id:
                    logger.info("[onchain.bind.admin] skip: onchain marketId missing")
            elif not addr:
                reason = []
                if not enabled: reason.append('ONCHAIN_ETH_ENABLED=false')
                if not token_set: reason.append('CONTRACT_ADDRESS missing')
                logger.info(f"[onchain.create.skip] reason={' & '.join(reason)}")
        except Exception as e:
            logger.error(f"[onchain.sync] error for game {gid}: {e}")
        
        # 5. Process live game updates
        if status == 'active':
            try: 
                requests.post(f"{BASE_URL}/sports/live/scores", json={
                    'market_id': str(mid), 
                    'home': home_score, 
                    'away': away_score, 
                    'ts': ts,
                    'period': period,
                    'clock_seconds': clock_seconds
                }, timeout=5)
                logger.debug(f"Posted scores for {mid}: {home} {home_score} - {away} {away_score}")
            except Exception as e:
                logger.error(f"Error posting scores: {e}")
            
            # Post Odds (if available)
            if odds_data:
                try:
                    # Extract odds from odds_data if available
                    game_odds = odds_data.get(gid)
                    if game_odds:
                        home_odds = game_odds.get('home', 0.0)
                        away_odds = game_odds.get('away', 0.0)
                        if home_odds > 0 and away_odds > 0:
                            requests.post(f"{BASE_URL}/sports/live/odds", json={
                                'market_id': str(mid),
                                'ts': ts,
                                'home': float(home_odds),
                                'away': float(away_odds),
                                'draw': 0.0,
                                'period': period,
                                'clock_seconds': clock_seconds
                            }, timeout=5)
                            logger.debug(f"Posted odds for {mid}: H {home_odds} A {away_odds}")
                except Exception as e:
                    logger.error(f"Error posting odds: {e}")
        elif status == 'settled':
            try:
                requests.post(f"{BASE_URL}/sports/live/finish", json={
                    'market_id': str(mid), 
                    'ts': ts, 
                    'home': home_score, 
                    'away': away_score
                }, timeout=5)
                logger.info(f"Posted finish for {mid}: {home} {home_score} - {away} {away_score}")
                
                # Update end time
                end_iso = datetime.now(timezone.utc).isoformat()
                self.update_status_retry(mid_str, internal_id, 'settled', end_iso)
            except Exception as e:
                logger.error(f"Error posting finish: {e}")

# ==========================================
# Flask Routes
# ==========================================

@app.route('/health')
def health(): return jsonify({'status': 'ok'})

@app.post('/admin/ingest/<type>')
def admin_ingest(type):
    try:
        db = DBManager()
        if type == 'teams': TeamIngester(db).run()
        elif type == 'players': PlayerIngester(db).run()
        elif type == 'schedule': ScheduleIngester(db).run()
        else: return jsonify({'success': False, 'message': 'Invalid type'}), 400
        db.close()
        return jsonify({'success': True, 'message': f'{type} ingestion triggered'})
    except Exception as e: return jsonify({'success': False, 'message': str(e)}), 500

@app.get('/nba/scoreboard')
def nba_scoreboard():
    date = request.args.get('date')
    games = try_scoreboard(date)
    return jsonify({ 'games': games, 'date': date })

@app.get('/nba/teams')
def nba_teams():
    try:
        from nba_api.stats.static import teams as static_teams
        ts = static_teams.get_teams()
        return jsonify({ 'teams': ts })
    except Exception: return jsonify({ 'teams': [] })

@app.get('/nba/teams/full')
def nba_teams_full():
    try:
        from nba_api.stats.static import teams as static_teams
        src = static_teams.get_teams()
        items = [{'team_id': t['id'], 'full_name': t['full_name'], 'abbreviation': t['abbreviation'], 'city': t['city'], 'conference': t.get('state', ''), 'division': ''} for t in src]
        return jsonify({ 'items': items, 'count': len(items) })
    except: return jsonify({ 'items': [], 'count': 0 })

@app.get('/nba/standings')
def nba_standings():
    try:
        from nba_api.stats.endpoints import leaguestandings
        endpoint = leaguestandings.LeagueStandings(season='2024-25')
        data = endpoint.get_dict()
        standings = parse_utils_result_set(data['resultSets'][0]) if data.get('resultSets') else []
        return jsonify({ 'success': True, 'data': standings })
    except Exception as e:
        logger.error(f"Error fetching standings: {e}")
        return jsonify({ 'success': False, 'message': str(e) }), 500

@app.get('/nba/teams/<team_id>/games')
def nba_team_games(team_id):
    try:
        from nba_api.stats.endpoints import teamgamelog
        endpoint = teamgamelog.TeamGameLog(team_id=team_id, season='2024-25')
        data = endpoint.get_dict()
        games = parse_utils_result_set(data['resultSets'][0]) if data.get('resultSets') else []
        return jsonify({ 'success': True, 'data': games })
    except Exception as e:
        logger.error(f"Error fetching team games: {e}")
        return jsonify({ 'success': False, 'message': str(e) }), 500

@app.get('/nba/teams/<team_id>')
def nba_team_details(team_id):
    try:
        from nba_api.stats.endpoints import teaminfocommon, commonteamroster
        info = teaminfocommon.TeamInfoCommon(team_id=team_id).get_dict()
        roster = commonteamroster.CommonTeamRoster(team_id=team_id).get_dict()
        
        def get_rs_data(resp, idx=0):
            rs = resp.get('resultSets', [])
            return parse_utils_result_set(rs[idx]) if len(rs) > idx else []

        team_info = get_rs_data(info)[0] if get_rs_data(info) else {}
        players = get_rs_data(roster)
        
        mapped_players = [{
            'id': str(p.get('PLAYER_ID')),
            'name': p.get('PLAYER'),
            'number': p.get('NUM'),
            'position': p.get('POSITION'),
            'height': p.get('HEIGHT'),
            'weight': p.get('WEIGHT'),
            'age': p.get('AGE'),
            'school': p.get('SCHOOL')
        } for p in players]
        
        return jsonify({
            'success': True,
            'data': {
                'info': {
                    'id': str(team_id), 'name': team_info.get('TEAM_NAME'), 'city': team_info.get('TEAM_CITY'),
                    'conference': team_info.get('TEAM_CONFERENCE'), 'division': team_info.get('TEAM_DIVISION')
                }, 'players': mapped_players
            }
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.get('/nba/game/<game_id>/summary')
def nba_game_summary(game_id):
    try:
        from nba_api.stats.endpoints import boxscoresummaryv2
        endpoint = boxscoresummaryv2.BoxScoreSummaryV2(game_id=game_id)
        data = endpoint.get_dict()
        summary = {rs.get('name'): parse_utils_result_set(rs) for rs in data.get('resultSets', []) if rs.get('name')}
        return jsonify({ 'success': True, 'data': summary })
    except Exception as e:
        return jsonify({ 'success': False, 'message': str(e) }), 500

# Global LiveSyncService instance
live_service = None

@app.post('/admin/sync/start')
def start_sync():
    global live_service
    try:
        if live_service is None:
            live_service = LiveSyncService()
        if not live_service.running:
            live_service.start()
            return jsonify({'success': True, 'message': 'Live sync service started'})
        else:
            return jsonify({'success': False, 'message': 'Live sync service already running'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.post('/admin/sync/stop')
def stop_sync():
    global live_service
    try:
        if live_service and live_service.running:
            live_service.stop()
            return jsonify({'success': True, 'message': 'Live sync service stopped'})
        else:
            return jsonify({'success': False, 'message': 'Live sync service not running'})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

@app.get('/admin/sync/status')
def sync_status():
    global live_service
    try:
        status = {
            'running': live_service.running if live_service else False,
            'adaptive': True,
            'scheduler_available': True
        }
        # Check if scheduler module is available
        try:
            from scheduler import adaptive_stream
            status['scheduler_available'] = True
        except ImportError:
            status['scheduler_available'] = False
            status['adaptive'] = False
        
        return jsonify({'success': True, 'data': status})
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '5005'))
    logger.info(f"Starting NBA Service on port {port}")
    
    # Auto-start live sync service
    live_service = LiveSyncService()
    live_service.start()
    logger.info("Live sync service auto-started")
    
    app.run(host='0.0.0.0', port=port, debug=False)
    app.run(host='0.0.0.0', port=port)