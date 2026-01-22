import os
import time
import json
import logging
import threading
import requests
import random
import psycopg2
from urllib.parse import quote
from typing import Any, Dict, List, Tuple, Optional
from datetime import datetime, timezone, timedelta
try:
    import zoneinfo
except ImportError:
    from backports import zoneinfo # Fallback for older python
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# ==========================================
# Configuration & Setup
# ==========================================

# Configure logging
# Configure logging
logging.basicConfig(
    level=logging.DEBUG,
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
    """
    获取 NBA 比分数据 (向后兼容)
    调用增强版函数
    """
    return try_scoreboard_enhanced(date)

def parse_utils_result_set(result_set):
    if not result_set: return []
    headers = result_set['headers']
    rows = result_set['rowSet']
    return [dict(zip(headers, row)) for row in rows]

# ==========================================
# Enhanced NBA Scoreboard Functions
# ==========================================

# NBA 官方 API Headers
NBA_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Origin': 'https://www.nba.com',
    'Referer': 'https://www.nba.com/',
    'Connection': 'keep-alive',
    'Host': 'stats.nba.com',
    'x-nba-stats-origin': 'stats',
    'x-nba-stats-token': 'true'
}

# AWS S3 静态数据源 (最稳定)
NBA_LIVE_SCOREBOARD_URL = "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"
NBA_CDN_SCOREBOARD_URL = "https://cdn.nba.com/static/json/liveData/scoreboard/todaysScoreboard_00.json"

def get_today_date_est() -> str:
    """获取美东时间今天的日期 (NBA 使用 EST/EDT)"""
    est = timezone(timedelta(hours=-5))
    return datetime.now(est).strftime('%Y-%m-%d')

def get_today_date_formatted() -> str:
    """获取今天日期，格式为 YYYYMMDD"""
    est = timezone(timedelta(hours=-5))
    return datetime.now(est).strftime('%Y%m%d')

def fetch_from_aws_s3() -> Optional[Dict[str, Any]]:
    """从 AWS S3 获取实时比分 (最稳定)"""
    try:
        response = requests.get(NBA_LIVE_SCOREBOARD_URL, timeout=10)
        if response.ok:
            data = response.json()
            return data.get('scoreboard', {})
        logger.warning(f"AWS S3 fetch failed: {response.status_code}")
    except Exception as e:
        logger.warning(f"AWS S3 fetch error: {e}")
    return None

def fetch_from_cdn() -> Optional[Dict[str, Any]]:
    """从 NBA CDN 获取数据"""
    try:
        response = requests.get(NBA_CDN_SCOREBOARD_URL, timeout=10)
        if response.ok:
            data = response.json()
            return data.get('scoreboard', {})
        logger.warning(f"CDN fetch failed: {response.status_code}")
    except Exception as e:
        logger.warning(f"CDN fetch error: {e}")
    return None

def fetch_from_stats_api(game_date: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """从 stats.nba.com API 获取数据 (支持历史日期)"""
    if game_date is None:
        game_date = get_today_date_est()
    
    # 格式化日期
    if len(game_date) == 8 and game_date.isdigit():
        formatted_date = f"{game_date[:4]}-{game_date[4:6]}-{game_date[6:8]}"
    else:
        formatted_date = game_date
    
    url = "https://stats.nba.com/stats/scoreboardv2"
    params = {
        'DayOffset': 0,
        'GameDate': formatted_date,
        'LeagueID': '00'
    }
    
    try:
        response = requests.get(url, headers=NBA_HEADERS, params=params, timeout=15)
        if response.ok:
            return response.json()
        logger.warning(f"Stats API fetch failed: {response.status_code}")
    except Exception as e:
        logger.warning(f"Stats API fetch error: {e}")
    return None

def fetch_from_espn(sport: str = 'basketball', league: str = 'nba', 
                    date: Optional[str] = None) -> Optional[List[Dict]]:
    """从 ESPN API 获取数据 (备用方案)"""
    if date is None:
        date = get_today_date_formatted()
    
    url = f"https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard"
    params = {'dates': date}
    
    try:
        response = requests.get(url, params=params, timeout=10)
        if response.ok:
            data = response.json()
            return normalize_espn_games(data.get('events', []))
        logger.warning(f"ESPN API fetch failed: {response.status_code}")
    except Exception as e:
        logger.warning(f"ESPN API fetch error: {e}")
    return None

def normalize_espn_games(events: List[Dict]) -> List[Dict]:
    """将 ESPN 数据格式转换为统一格式"""
    games = []
    for event in events:
        try:
            competition = event.get('competitions', [{}])[0]
            competitors = competition.get('competitors', [])
            
            home_team = next((c for c in competitors if c.get('homeAway') == 'home'), {})
            away_team = next((c for c in competitors if c.get('homeAway') == 'away'), {})
            
            game = {
                'gameId': event.get('id'),
                'gameDate': event.get('date'),
                'gameStatus': event.get('status', {}).get('type', {}).get('shortDetail', ''),
                'gameStatusId': event.get('status', {}).get('type', {}).get('id', 0),
                'homeTeam': {
                    'teamId': home_team.get('team', {}).get('id'),
                    'teamName': home_team.get('team', {}).get('shortDisplayName'),
                    'teamAbbreviation': home_team.get('team', {}).get('abbreviation'),
                    'score': int(home_team.get('score', 0) or 0),
                },
                'awayTeam': {
                    'teamId': away_team.get('team', {}).get('id'),
                    'teamName': away_team.get('team', {}).get('shortDisplayName'),
                    'teamAbbreviation': away_team.get('team', {}).get('abbreviation'),
                    'score': int(away_team.get('score', 0) or 0),
                }
            }
            games.append(game)
        except Exception as e:
            logger.error(f"Error normalizing ESPN game: {e}")
            continue
    return games

def normalize_live_games(scoreboard: Dict) -> List[Dict]:
    """将 NBA Live API 数据格式转换为统一格式"""
    games = []
    raw_games = scoreboard.get('games', [])
    
    for game in raw_games:
        try:
            home = game.get('homeTeam', {})
            away = game.get('awayTeam', {})
            
            normalized = {
                'gameId': game.get('gameId'),
                'gameDate': game.get('gameTimeUTC'),
                'gameStatus': game.get('gameStatusText'),
                'gameStatusId': game.get('gameStatus'),
                'period': game.get('period', 0),
                'gameClock': game.get('gameClock', ''),
                'homeTeam': {
                    'teamId': home.get('teamId'),
                    'teamName': home.get('teamName'),
                    'teamCity': home.get('teamCity'),
                    'teamAbbreviation': home.get('teamTricode'),
                    'score': int(home.get('score', 0)),
                    'wins': home.get('wins', 0),
                    'losses': home.get('losses', 0),
                },
                'awayTeam': {
                    'teamId': away.get('teamId'),
                    'teamName': away.get('teamName'),
                    'teamCity': away.get('teamCity'),
                    'teamAbbreviation': away.get('teamTricode'),
                    'score': int(away.get('score', 0)),
                    'wins': away.get('wins', 0),
                    'losses': away.get('losses', 0),
                }
            }
            games.append(normalized)
        except Exception as e:
            logger.error(f"Error normalizing live game: {e}")
            continue
    
    return games

def try_scoreboard_enhanced(date: Optional[str] = None) -> List[Dict]:
    """
    增强版比分获取函数 - 多数据源容错
    按优先级尝试不同数据源
    """
    
    # 0. 优先检查环境变量配置的远程源
    src = NBA_SOURCE_URL
    if src:
        try:
            r = requests.get(src, timeout=10)
            j = r.json() if 'application/json' in (r.headers.get('content-type') or '') else {}
            if 'games' in j:
                logger.info("Fetched from configured remote source")
                return j['games']
            else:
                scoreboard_data = extract_scoreboard_data(j)
                return normalize_games(scoreboard_data)
        except Exception as e:
            logger.warning(f"Remote source error: {e}")
    
    # 1. 如果是查询当天数据，优先使用 AWS S3 (最稳定)
    if date is None or date == get_today_date_formatted():
        scoreboard = fetch_from_aws_s3()
        if scoreboard:
            logger.info("Fetched from AWS S3")
            return normalize_live_games(scoreboard)
        
        # 2. 尝试 CDN
        scoreboard = fetch_from_cdn()
        if scoreboard:
            logger.info("Fetched from NBA CDN")
            return normalize_live_games(scoreboard)
    
    # 3. 尝试直接调用 stats.nba.com API
    data = fetch_from_stats_api(date)
    if data:
        logger.info("Fetched from stats.nba.com API")
        scoreboard_data = extract_scoreboard_data(data)
        return normalize_games(scoreboard_data)
    
    # 4. 尝试 nba_api 库
    try:
        from nba_api.stats.endpoints import scoreboardv2
        if date and len(date) == 8 and date.isdigit():
            formatted_date = f"{date[:4]}-{date[4:6]}-{date[6:8]}"
        else:
            formatted_date = date or get_today_date_est()
        
        sb = scoreboardv2.ScoreboardV2(game_date=formatted_date)
        data = sb.get_dict()
        scoreboard_data = extract_scoreboard_data(data)
        logger.info("Fetched from nba_api library")
        return normalize_games(scoreboard_data)
    except Exception as e:
        logger.warning(f"nba_api library error: {e}")
    
    # 5. 最后备用: ESPN API
    games = fetch_from_espn(date=date)
    if games:
        logger.info("Fetched from ESPN API (fallback)")
        return games
    
    # 6. 如果都失败了，尝试 mock data
    try:
        from mock_data import create_mock_scoreboard_data
        mock_data = create_mock_scoreboard_data()
        logger.warning("Using mock data (all sources failed)")
        return mock_data.get('games', [])
    except Exception as e:
        logger.error(f"All data sources failed, mock data unavailable: {e}")
        return []

# ==========================================
# 缓存与定时刷新
# ==========================================

# 简单的内存缓存
_games_cache = {
    'data': [],
    'timestamp': 0,
    'ttl': 30  # 缓存30秒
}
_cache_lock = threading.Lock()

def get_cached_games() -> List[Dict]:
    """获取缓存的比赛数据"""
    current_time = time.time()
    
    with _cache_lock:
        if current_time - _games_cache['timestamp'] < _games_cache['ttl']:
            return _games_cache['data']
        
        # 缓存过期，重新获取
        games = try_scoreboard_enhanced()
        _games_cache['data'] = games
        _games_cache['timestamp'] = current_time
        return games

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

def get_nba_fetch_dates() -> List[str]:
    """
    Calculate fetch dates based on US/Eastern time zone (NBA time).
    Identifies system time zone and targets US/Eastern.
    Returns: [today_str, tomorrow_str] in YYYY-MM-DD
    """
    try:
        # Target Zone: US/Eastern (NBA Standard)
        target_tz = zoneinfo.ZoneInfo("US/Eastern")
        
        # Current System Time
        now_system = datetime.now().astimezone()
        
        # Convert to Target Zone
        now_target = now_system.astimezone(target_tz)
        
        logger.info(f"Time Zone ID: System={now_system.tzinfo} -> Target={target_tz}")
        logger.debug(f"Time Check: System={now_system} -> Target={now_target}")
        
        # Calculate dates
        dates = []
        dates.append(now_target.strftime('%Y-%m-%d'))
        dates.append((now_target + timedelta(days=1)).strftime('%Y-%m-%d'))
        
        return dates
    except Exception as e:
        logger.error(f"Time zone calculation failed: {e}")
        # Fallback to simple UTC-5 if zoneinfo fails
        est = timezone(timedelta(hours=-5))
        now = datetime.now(est)
        return [now.strftime('%Y-%m-%d'), (now + timedelta(days=1)).strftime('%Y-%m-%d')]

# ==========================================
# 硬编码的 30 支 NBA 球队映射表 (城市名/队名 -> Team ID)
# 作为数据库映射失败时的兜底方案
# ==========================================
NBA_TEAM_MAPPING = {
    # Eastern Conference - Atlantic Division
    'boston': '1610612738', 'celtics': '1610612738', 'bos': '1610612738',
    'brooklyn': '1610612751', 'nets': '1610612751', 'bkn': '1610612751',
    'new york': '1610612752', 'knicks': '1610612752', 'nyk': '1610612752',
    'philadelphia': '1610612755', '76ers': '1610612755', 'phi': '1610612755', 'sixers': '1610612755',
    'toronto': '1610612761', 'raptors': '1610612761', 'tor': '1610612761',
    
    # Eastern Conference - Central Division
    'chicago': '1610612741', 'bulls': '1610612741', 'chi': '1610612741',
    'cleveland': '1610612739', 'cavaliers': '1610612739', 'cle': '1610612739', 'cavs': '1610612739',
    'detroit': '1610612765', 'pistons': '1610612765', 'det': '1610612765',
    'indiana': '1610612754', 'pacers': '1610612754', 'ind': '1610612754',
    'milwaukee': '1610612749', 'bucks': '1610612749', 'mil': '1610612749',
    
    # Eastern Conference - Southeast Division
    'atlanta': '1610612737', 'hawks': '1610612737', 'atl': '1610612737',
    'charlotte': '1610612766', 'hornets': '1610612766', 'cha': '1610612766',
    'miami': '1610612748', 'heat': '1610612748', 'mia': '1610612748',
    'orlando': '1610612753', 'magic': '1610612753', 'orl': '1610612753',
    'washington': '1610612764', 'wizards': '1610612764', 'was': '1610612764',
    
    # Western Conference - Northwest Division
    'denver': '1610612743', 'nuggets': '1610612743', 'den': '1610612743',
    'minnesota': '1610612750', 'timberwolves': '1610612750', 'min': '1610612750', 'wolves': '1610612750',
    'oklahoma city': '1610612760', 'thunder': '1610612760', 'okc': '1610612760',
    'portland': '1610612757', 'trail blazers': '1610612757', 'por': '1610612757', 'blazers': '1610612757',
    'utah': '1610612762', 'jazz': '1610612762', 'uta': '1610612762',
    
    # Western Conference - Pacific Division
    'golden state': '1610612744', 'warriors': '1610612744', 'gsw': '1610612744',
    'los angeles clippers': '1610612746', 'clippers': '1610612746', 'lac': '1610612746', 'la clippers': '1610612746',
    'los angeles lakers': '1610612747', 'lakers': '1610612747', 'lal': '1610612747', 'la lakers': '1610612747',
    'phoenix': '1610612756', 'suns': '1610612756', 'phx': '1610612756',
    'sacramento': '1610612758', 'kings': '1610612758', 'sac': '1610612758',
    
    # Western Conference - Southwest Division
    'dallas': '1610612742', 'mavericks': '1610612742', 'dal': '1610612742', 'mavs': '1610612742',
    'houston': '1610612745', 'rockets': '1610612745', 'hou': '1610612745',
    'memphis': '1610612763', 'grizzlies': '1610612763', 'mem': '1610612763',
    'new orleans': '1610612740', 'pelicans': '1610612740', 'nop': '1610612740',
    'san antonio': '1610612759', 'spurs': '1610612759', 'sas': '1610612759',
}

class LiveSyncService:

    def __init__(self): 
        self.running = False
        self.thread = None
        self.team_name_map = {}
        self._load_team_mapping()

    def _load_team_mapping(self):
        """Load team mapping - 硬编码优先，数据库补充"""
        # 先加载硬编码的映射作为基础（兜底）
        self.team_name_map = NBA_TEAM_MAPPING.copy()
        logger.info(f"Loaded hardcoded NBA team mapping ({len(self.team_name_map)} keys)")
        
        # 再尝试从数据库加载以覆盖/补充
        try:
            db_url = os.environ.get('DATABASE_URL')
            if not db_url:
                logger.warning("DATABASE_URL not set, using hardcoded mapping only")
                return

            conn = psycopg2.connect(db_url)
            cur = conn.cursor()
            cur.execute("SELECT team_id, full_name, abbreviation, city FROM nba_teams")
            rows = cur.fetchall()
            
            count = 0
            for r in rows:
                tid = str(r[0])
                full = (r[1] or '').lower().strip()
                abbr = (r[2] or '').lower().strip()
                city = (r[3] or '').lower().strip()
                
                if full: self.team_name_map[full] = tid
                if abbr: self.team_name_map[abbr] = tid
                if city: self.team_name_map[city] = tid
                if full and city and full.startswith(city):
                    name_only = full[len(city):].strip()
                    if name_only: self.team_name_map[name_only] = tid
                count += 1
            
            logger.info(f"Extended with DB data: {count} teams ({len(self.team_name_map)} total keys)")
            conn.close()
        except Exception as e:
            logger.error(f"Failed to load team mapping from DB: {e}, using hardcoded mapping")

    def _resolve_team_id(self, tr_name, mascot_hint=None):
        """解析球队名称到 Team ID
        
        Args:
            tr_name: 球队名称（城市名或队名）
            mascot_hint: 可选的吉祥物名称，用于区分同城球队
        
        Returns:
            Team ID 字符串，或 None
        """
        if not tr_name: return None
        tr_name = tr_name.lower().strip()
        
        # 1. 精确匹配
        if tr_name in self.team_name_map: 
            return self.team_name_map[tr_name]
        
        # 2. 特殊处理 'LA' - 需要根据吉祥物判断是 Lakers 还是 Clippers
        if tr_name == 'la':
            if mascot_hint:
                mascot = mascot_hint.lower().strip()
                if 'laker' in mascot:
                    logger.debug(f"Resolved 'LA' to Lakers via mascot hint")
                    return self.team_name_map.get('lakers', '1610612747')
                elif 'clipper' in mascot:
                    logger.debug(f"Resolved 'LA' to Clippers via mascot hint")
                    return self.team_name_map.get('clippers', '1610612746')
            # 无法区分时默认返回 Lakers（更常见）
            logger.debug(f"Ambiguous 'LA' - defaulting to Lakers")
            return self.team_name_map.get('lakers', '1610612747')
        
        # 3. 模糊匹配 - 只对长度 >= 5 的词进行，避免短词误匹配
        if len(tr_name) >= 5:
            for key, tid in self.team_name_map.items():
                if len(key) >= 5 and (tr_name in key or key in tr_name):
                    logger.debug(f"Fuzzy resolved '{tr_name}' to '{key}' ({tid})")
                    return tid
        
        return None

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
        """
        获取当前比赛列表用于同步
        使用 try_scoreboard_enhanced 以支持多种数据源（S3, CDN, API, ESPN等）
        """
        try:
            games = try_scoreboard_enhanced()
            logger.debug(f"LiveSyncService fetched {len(games)} games via enhanced method")
            return games
        except Exception as e:
            logger.error(f"LiveSyncService fetch failed: {e}")
            return []
    def _validate_odds(self, home_odds: float, away_odds: float) -> bool:
        """验证赔率合理性"""
        # 规则1: 赔率 >= 1.01
        if home_odds < 1.01 or away_odds < 1.01:
            return False
        
        # 规则2: 隐含概率和不超过115% (含博彩公司利润)
        implied_sum = (1/home_odds) + (1/away_odds)
        if implied_sum > 1.15 or implied_sum < 0.85:
            logger.debug(f"赔率验证失败: 隐含概率和={implied_sum:.2%}")
            return False
        
        # 规则3: NBA赔率一般不超过20
        if home_odds > 20 or away_odds > 20:
            logger.debug(f"赔率验证失败: 赔率超出合理范围 H={home_odds} A={away_odds}")
            return False
        
        return True
    
    def _fetch_odds(self):
        """获取赔率数据 - 多源聚合策略"""
        odds_data = {}
        
        # 1. 优先尝试 TheRundown
        therundown_odds = self._fetch_therundown_odds()
        if therundown_odds:
            logger.info(f"✓ TheRundown 赔率: {len(therundown_odds)} 场")
            odds_data.update(therundown_odds)
        
        # 2. 尝试 Polymarket (预测市场)
        if not odds_data:
            polymarket_odds = self._fetch_polymarket_odds()
            if polymarket_odds:
                logger.info(f"✓ Polymarket 赔率: {len(polymarket_odds)} 场")
                odds_data.update(polymarket_odds)
        
        # 3. 回退到 NBA API (官方)
        if not odds_data:
            try:
                from nba_api.live.nba.endpoints import Odds
                raw_odds = Odds().get_dict().get('games', [])
                
                # 解析 NBA API 格式 (markets 结构)
                for g in raw_odds:
                    game_id = g.get('gameId')
                    if not game_id:
                        continue
                    
                    # NBA API 的 markets 包含赔率信息
                    markets = g.get('markets', [])
                    for market in markets:
                        if market.get('marketType') == 'MONEYLINE':
                            outcomes = market.get('outcomes', [])
                            if len(outcomes) >= 2:
                                home_outcome = next((o for o in outcomes if o.get('teamId') == g.get('homeTeamId')), None)
                                away_outcome = next((o for o in outcomes if o.get('teamId') == g.get('awayTeamId')), None)
                                
                                if home_outcome and away_outcome:
                                    # NBA API 返回美式赔率，需要转换
                                    home_american = home_outcome.get('odds', 0)
                                    away_american = away_outcome.get('odds', 0)
                                    
                                    # 转换为欧洲盘
                                    from therundown_client import american_to_european_odds
                                    home_odds = american_to_european_odds(float(home_american)) if home_american else 0
                                    away_odds = american_to_european_odds(float(away_american)) if away_american else 0
                                    
                                    if self._validate_odds(home_odds, away_odds):
                                        odds_data[game_id] = {
                                            'home': home_odds,
                                            'away': away_odds,
                                            'source': 'nba_api',
                                            'homeName': '',
                                            'awayName': '',
                                            'homeTeamId': g.get('homeTeamId'),
                                            'awayTeamId': g.get('awayTeamId'),
                                        }
                                        break
                
                if odds_data:
                    logger.info(f"✓ NBA API 赔率: {len(odds_data)} 场")
            except Exception as e:
                logger.debug(f"NBA API 赔率获取失败: {e}")
        
        # 4. 最后回退: 使用历史赔率/默认赔率
        if not odds_data:
            logger.warning("所有赔率来源均不可用，使用默认赔率")
            odds_data = self._get_fallback_odds()
        
        return odds_data
    
    def _fetch_polymarket_odds(self) -> Dict[str, Dict[str, float]]:
        """从 Polymarket 获取预测市场赔率"""
        try:
            from polymarket_client import PolymarketClient
            client = PolymarketClient()
            events = client.get_nba_events(limit=30)
            
            odds_map = {}
            for event in events:
                title = event.get('title', '')
                markets = event.get('markets', [])
                
                for market in markets:
                    outcomes = market.get('outcomes', '')
                    prices = market.get('outcomePrices', '')
                    
                    # 解析 outcomes 和 prices
                    if isinstance(outcomes, str):
                        import json
                        try:
                            outcomes = json.loads(outcomes)
                        except:
                            outcomes = outcomes.split(',')
                    if isinstance(prices, str):
                        prices = [float(p.strip('" ')) for p in prices.split(',') if p.strip()]
                    
                    if len(outcomes) >= 2 and len(prices) >= 2:
                        home_price, away_price = prices[0], prices[1]
                        
                        # 跳过已结束的市场
                        if home_price in [0, 1] or away_price in [0, 1]:
                            continue
                        
                        # 价格转赔率
                        home_odds = round(1/home_price, 2) if home_price > 0.01 else 0
                        away_odds = round(1/away_price, 2) if away_price > 0.01 else 0
                        
                        if self._validate_odds(home_odds, away_odds):
                            # 使用事件ID作为临时key
                            event_id = event.get('id', title)
                            home_name = outcomes[0].strip('"') if isinstance(outcomes[0], str) else str(outcomes[0])
                            away_name = outcomes[1].strip('"') if isinstance(outcomes[1], str) else str(outcomes[1])
                            
                            odds_map[event_id] = {
                                'home': home_odds,
                                'away': away_odds,
                                'source': 'polymarket',
                                'homeName': home_name,
                                'awayName': away_name,
                                'homeMascot': home_name,
                                'awayMascot': away_name,
                            }
            
            return odds_map
        except Exception as e:
            logger.debug(f"Polymarket 赔率获取失败: {e}")
            return {}
    
    def _get_fallback_odds(self) -> Dict[str, Dict[str, float]]:
        """获取回退赔率 - 基于历史数据库或默认均衡赔率"""
        try:
            db_url = os.environ.get('DATABASE_URL')
            if db_url:
                import psycopg2
                conn = psycopg2.connect(db_url)
                cur = conn.cursor()
                # 获取最近的有效赔率作为参考
                cur.execute("""
                    SELECT DISTINCT ON (match_id) match_id, home_odds, away_odds 
                    FROM odds_ticks 
                    WHERE home_odds > 1.01 AND away_odds > 1.01 
                    AND source IN ('therundown', 'sse', 'polymarket')
                    ORDER BY match_id, ts DESC
                    LIMIT 50
                """)
                rows = cur.fetchall()
                conn.close()
                
                return {
                    str(row[0]): {
                        'home': float(row[1]),
                        'away': float(row[2]),
                        'source': 'fallback_db'
                    } for row in rows
                }
        except Exception as e:
            logger.debug(f"数据库回退赔率获取失败: {e}")
        
        return {}
    
    def _fetch_therundown_odds(self) -> Dict[str, Dict[str, float]]:
        """从 TheRundown API 获取赔率数据（已转换为欧洲赔率）"""
        try:
            # 检查是否启用 TheRundown
            therundown_enabled = os.environ.get('THERUNDOWN_ENABLED', 'true').lower() == 'true'
            if not therundown_enabled:
                logger.debug("TheRundown 未启用")
                return {}
            
            from therundown_client import TheRundownClient, normalize_therundown_events
            
            client = TheRundownClient()
            
            # Use robust timezone-aware date calculation
            target_dates = get_nba_fetch_dates()
            logger.info(f"Fetching odds for dates: {target_dates}")
            
            events = []
            for d_str in target_dates:
                 evs = client.get_events(date=d_str) or []
                 events.extend(evs)
            
            logger.info(f"TheRundown total fetched: {len(events)} events")
            
            if not events:
                logger.debug("TheRundown 没有返回比赛数据")
                return {}
            
            # 规范化数据（包含美式赔率转欧洲赔率）
            games = normalize_therundown_events(events)
            
            # 构建赔率映射表 (gameId -> {home, away})
            odds_map = {}
            for game in games:
                odds = game.get('odds', {})
                home_odds = odds.get('home', 0)
                away_odds = odds.get('away', 0)
                
                if home_odds > 1.0 and away_odds > 1.0:
                    # 使用 TheRundown 的 event_id 需要映射到 NBA gameId
                    # TheRundown 返回的 homeId/awayId 是球队 ID
                    game_id = game.get('gameId', '')
                    odds_map[game_id] = {
                        'home': home_odds,
                        'away': away_odds,
                        'source': 'therundown',
                        'affiliate': game.get('therundown_data', {}).get('affiliate_name', 'unknown'),
                        'homeName': game.get('homeName'),
                        'awayName': game.get('awayName'),
                        # 添加 mascot 用于精确匹配同城球队
                        'homeMascot': game.get('homeMascot', ''),
                        'awayMascot': game.get('awayMascot', '')
                    }
                    logger.debug(f"TheRundown 赔率: {game.get('homeName')} vs {game.get('awayName')} - H:{home_odds} A:{away_odds}")
            
            return odds_map
        
        except ImportError:
            logger.warning("therundown_client 模块未找到")
            return {}
        except Exception as e:
            logger.error(f"TheRundown 赔率获取失败: {e}")
            return {}
    def _parse_clock(self, clock_str):
        try:
            if not clock_str or ':' not in clock_str: return 0
            parts = clock_str.strip().split(':')
            return int(parts[0]) * 60 + int(parts[1])
        except: return 0

    def _process_game(self, game, odds_map):
        try:
            gid = game['gameId']
            # Normalized games use 'gameStatus', not 'gameStatusText'
            status_text = (game.get('gameStatus') or '').strip()
            
            status = 'pending'
            if 'Final' in status_text: status = 'settled'
            elif 'Game' in status_text or 'Q' in status_text or ':' in status_text: status = 'active'
            
            period = int(game.get('livePeriod', 0) or game.get('period', 0))
            clock_str = game.get('livePCTime', '')
            clock_seconds = self._parse_clock(clock_str)
            
            self._sync_market(game, status, int(game['homeTeam']['score']), int(game['awayTeam']['score']), gid, period, clock_seconds, odds_map)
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
        
        # Handle normalized field differences: 'gameTimeUTC' vs 'gameDate'
        raw_start = game.get('gameTimeUTC') or game.get('gameDate')
        start = raw_start
        
        # Calculate end time (3 hours after start)
        try:
             start_dt = datetime.fromisoformat(raw_start.replace('Z','+00:00'))
             end = (start_dt + timedelta(hours=3)).isoformat()
        except:
             end = None
        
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
            
        # Post Odds - For both active and pending games
        if odds_data and (status == 'active' or status == 'pending'):
            try:
                # 尝试匹配赔率数据 - 可能来自 TheRundown (event_id) 或 NBA API (gameId)
                game_odds = odds_data.get(gid)
                
                # 如果用 NBA gameId 找不到，尝试遍历找到匹配的球队名称
                if not game_odds:
                    home_name = game['homeTeam']['teamName'].lower()
                    away_name = game['awayTeam']['teamName'].lower()
                    home_city = (game['homeTeam'].get('teamCity') or '').lower()
                    away_city = (game['awayTeam'].get('teamCity') or '').lower()
                    nba_home_id = str(game['homeTeam']['teamId'])
                    nba_away_id = str(game['awayTeam']['teamId'])
                    
                    logger.debug(f"Looking for odds for {home_city} {home_name} vs {away_city} {away_name} (ID: {gid})")

                    for oid, odds_info in odds_data.items():
                        if isinstance(odds_info, dict) and odds_info.get('source') == 'therundown':
                            # Get names and mascots from TheRundown
                            tr_home = odds_info.get('homeName', '').lower().strip()
                            tr_away = odds_info.get('awayName', '').lower().strip()
                            tr_home_mascot = odds_info.get('homeMascot', '')
                            tr_away_mascot = odds_info.get('awayMascot', '')
                            
                            # 策略1: 使用 mascot 精确匹配（最可靠，如 "Pacers" vs "Heat"）
                            if tr_home_mascot and tr_away_mascot:
                                if home_name == tr_home_mascot.lower() and away_name == tr_away_mascot.lower():
                                    game_odds = odds_info
                                    logger.info(f"Matched odds by mascot: {tr_home_mascot} vs {tr_away_mascot}")
                                    break
                            
                            # 策略2: Resolve to Team IDs using DB map (传递 mascot 作为提示)
                            tr_home_id = self._resolve_team_id(tr_home, mascot_hint=tr_home_mascot)
                            tr_away_id = self._resolve_team_id(tr_away, mascot_hint=tr_away_mascot)
                            
                            # ID 匹配
                            if tr_home_id and tr_away_id:
                                if tr_home_id == nba_home_id and tr_away_id == nba_away_id:
                                    game_odds = odds_info
                                    logger.info(f"Matched odds by DB ID: {tr_home}({tr_home_id}) vs {tr_away}({tr_away_id})")
                                    break
                            
                            # 策略3: Fallback to string fuzzy matching (排除短词)
                            if len(tr_home) >= 5 and len(tr_away) >= 5:
                                home_match = (home_name in tr_home) or (tr_home in home_name) or \
                                             (home_city and ((home_city in tr_home) or (tr_home in home_city)))
                                away_match = (away_name in tr_away) or (tr_away in away_name) or \
                                             (away_city and ((away_city in tr_away) or (tr_away in away_city)))
                                
                                if home_match and away_match:
                                    game_odds = odds_info
                                    logger.info(f"Matched odds by string fuzzy: {tr_home} vs {tr_away}")
                                    break


                if game_odds:
                    home_odds = game_odds.get('home', 0.0)
                    away_odds = game_odds.get('away', 0.0)
                    source = game_odds.get('source', 'nba_api')
                    affiliate = game_odds.get('affiliate', '')
                    
                    # 验证赔率合理性
                    if self._validate_odds(home_odds, away_odds):
                        meta = {'source': source}
                        if affiliate:
                            meta['affiliate'] = affiliate
                        
                        # 添加隐含概率信息用于调试
                        implied_sum = (1/home_odds) + (1/away_odds)
                        meta['implied_probability_sum'] = round(implied_sum, 4)
                        
                        payload = {
                            'market_id': str(mid),
                            'ts': ts,
                            'home': float(home_odds),
                            'away': float(away_odds),
                            'draw': 0.0,
                            'period': period,
                            'clock_seconds': clock_seconds,
                            'meta': meta
                        }
                        resp = requests.post(f"{BASE_URL}/sports/live/odds", json=payload, timeout=5)
                        
                        if resp.ok:
                            logger.info(f"Posted odds SUCCESS for {mid}: H {home_odds:.2f} A {away_odds:.2f} (source: {source}, implied: {implied_sum:.2%})")
                        else:
                            logger.error(f"Posted odds FAILED for {mid}: Status={resp.status_code} Body={resp.text}")
                    else:
                        logger.warning(f"Skipped invalid odds for {mid}: H={home_odds:.2f} A={away_odds:.2f} (source: {source})")
            except Exception as e:
                logger.error(f"Error posting odds: {e}")

        if status == 'settled':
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

@app.get('/nba/today')
def nba_today():
    """获取今天的所有比赛"""
    games = try_scoreboard_enhanced()
    return jsonify({
        'success': True,
        'date': get_today_date_est(),
        'count': len(games),
        'games': games
    })

@app.get('/nba/schedule/<date>')
def nba_schedule_by_date(date: str):
    """
    获取指定日期的比赛
    日期格式: YYYYMMDD 或 YYYY-MM-DD
    """
    try:
        games = try_scoreboard_enhanced(date)
        return jsonify({
            'success': True,
            'date': date,
            'count': len(games),
            'games': games
        })
    except Exception as e:
        logger.error(f"Error fetching schedule for {date}: {e}")
        return jsonify({'success': False, 'message': str(e)}), 500

@app.get('/nba/live')
def nba_live_games():
    """只获取正在进行的比赛"""
    all_games = try_scoreboard_enhanced()
    live_games = [g for g in all_games if g.get('gameStatusId') == 2 or 
                  'Q' in str(g.get('gameStatus', '')) or
                  ':' in str(g.get('gameStatus', ''))]
    return jsonify({
        'success': True,
        'count': len(live_games),
        'games': live_games
    })

@app.get('/nba/upcoming')
def nba_upcoming_games():
    """获取今天即将开始的比赛"""
    all_games = try_scoreboard_enhanced()
    upcoming = [g for g in all_games if g.get('gameStatusId') == 1 or 
                'PM' in str(g.get('gameStatus', '')) or
                'ET' in str(g.get('gameStatus', ''))]
    return jsonify({
        'success': True,
        'count': len(upcoming),
        'games': upcoming
    })

@app.get('/nba/finished')
def nba_finished_games():
    """获取今天已结束的比赛"""
    all_games = try_scoreboard_enhanced()
    finished = [g for g in all_games if g.get('gameStatusId') == 3 or 
                'Final' in str(g.get('gameStatus', ''))]
    return jsonify({
        'success': True,
        'count': len(finished),
        'games': finished
    })

@app.get('/nba/scoreboard/cached')
def nba_scoreboard_cached():
    """获取缓存的比分数据（推荐用于频繁请求）"""
    games = get_cached_games()
    return jsonify({
        'success': True,
        'cached': True,
        'count': len(games),
        'games': games
    })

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
    """获取球队相关比赛（使用 ScoreboardV2 获取今日比赛信息）"""
    try:
        from nba_api.stats.endpoints import scoreboardv2
        from datetime import datetime, timedelta
        
        games = []
        # 获取最近7天的比赛
        for day_offset in range(0, -7, -1):
            try:
                target_date = (datetime.now() + timedelta(days=day_offset)).strftime('%Y-%m-%d')
                time.sleep(0.6)
                sb = scoreboardv2.ScoreboardV2(game_date=target_date, day_offset=0)
                data = sb.get_dict()
                
                # 解析 GameHeader 和 LineScore
                result_sets = {rs.get('name'): parse_utils_result_set(rs) for rs in data.get('resultSets', []) if rs.get('name')}
                game_headers = result_sets.get('GameHeader', [])
                line_scores = result_sets.get('LineScore', [])
                last_meetings = result_sets.get('LastMeeting', [])
                
                # 筛选包含指定球队的比赛
                for game in game_headers:
                    home_id = str(game.get('HOME_TEAM_ID', ''))
                    away_id = str(game.get('VISITOR_TEAM_ID', ''))
                    if str(team_id) in [home_id, away_id]:
                        game_id = game.get('GAME_ID')
                        
                        # 获取比分
                        home_score = 0
                        away_score = 0
                        for ls in line_scores:
                            if ls.get('GAME_ID') == game_id:
                                if str(ls.get('TEAM_ID')) == home_id:
                                    home_score = ls.get('PTS', 0)
                                elif str(ls.get('TEAM_ID')) == away_id:
                                    away_score = ls.get('PTS', 0)
                        
                        games.append({
                            'GAME_ID': game_id,
                            'GAME_DATE': game.get('GAME_DATE_EST'),
                            'GAME_STATUS': game.get('GAME_STATUS_TEXT'),
                            'HOME_TEAM_ID': home_id,
                            'VISITOR_TEAM_ID': away_id,
                            'HOME_SCORE': home_score,
                            'AWAY_SCORE': away_score,
                            'MATCHUP': f"{game.get('GAMECODE', '')}"
                        })
                        
                if len(games) >= 10:
                    break
            except Exception as e:
                logger.warning(f"ScoreboardV2 error for day {day_offset}: {e}")
                continue
        
        return jsonify({ 'success': True, 'data': games, 'count': len(games) })
    except Exception as e:
        logger.error(f"Error fetching team games: {e}")
        return jsonify({ 'success': False, 'message': str(e) }), 500

@app.get('/nba/scoreboard/full')
def nba_scoreboard_full():
    """获取完整的 ScoreboardV2 数据（包含 LastMeeting、TeamLeaders 等）"""
    try:
        from nba_api.stats.endpoints import scoreboardv2
        
        date = request.args.get('date')
        if not date:
            date = get_today_date_est()
        
        sb = scoreboardv2.ScoreboardV2(game_date=date, day_offset=0)
        data = sb.get_dict()
        
        # 解析所有数据集
        result = {}
        for rs in data.get('resultSets', []):
            name = rs.get('name')
            if name:
                result[name] = parse_utils_result_set(rs)
        
        return jsonify({
            'success': True,
            'date': date,
            'data': result
        })
    except Exception as e:
        logger.error(f"Error fetching full scoreboard: {e}")
        return jsonify({ 'success': False, 'message': str(e) }), 500

@app.get('/nba/game/<game_id>/details')
def nba_game_details(game_id):
    """获取单场比赛详情（通过 ScoreboardV2 获取）"""
    try:
        from nba_api.stats.endpoints import boxscoresummaryv2
        
        time.sleep(0.6)
        bs = boxscoresummaryv2.BoxScoreSummaryV2(game_id=game_id)
        data = bs.get_dict()
        
        # 解析所有数据集
        result = {}
        for rs in data.get('resultSets', []):
            name = rs.get('name')
            if name:
                result[name] = parse_utils_result_set(rs)
        
        # 提取关键信息
        game_summary = result.get('GameSummary', [{}])[0] if result.get('GameSummary') else {}
        line_score = result.get('LineScore', [])
        last_meeting = result.get('LastMeeting', [{}])[0] if result.get('LastMeeting') else {}
        
        return jsonify({
            'success': True,
            'data': {
                'summary': game_summary,
                'lineScore': line_score,
                'lastMeeting': last_meeting,
                'full': result
            }
        })
    except Exception as e:
        logger.error(f"Error fetching game details: {e}")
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

# ==========================================
# Polymarket API Endpoints
# ==========================================

@app.get('/api/polymarket/events')
def get_polymarket_events():
    """
    Fetch Polymarket sports events.
    Query params:
      - sport: sport tag slug (default "nba", can be "nfl", "mlb", etc.)
      - limit: max results (default 10)
    """
    try:
        from polymarket_client import PolymarketClient
        
        sport = request.args.get('sport', 'nba')
        limit = int(request.args.get('limit', 10))
        
        client = PolymarketClient()
        
        # Use tag_slug to get proper sports events
        events = client.get_sports_events(tag_slug=sport, limit=limit)
        
        # Format response for frontend
        result = []
        for event in events[:limit]:
            markets = event.get('markets', [])
            formatted_markets = []
            for m in markets:
                outcomes = m.get('outcomes', [])
                outcome_prices = m.get('outcomePrices', [])
                clob_token_ids = m.get('clobTokenIds', [])
                
                formatted_markets.append({
                    'id': m.get('id', ''),
                    'question': m.get('question', ''),
                    'outcomes': outcomes if isinstance(outcomes, list) else [],
                    'outcomePrices': outcome_prices if isinstance(outcome_prices, list) else [],
                    'clobTokenIds': clob_token_ids if isinstance(clob_token_ids, list) else []
                })
            
            result.append({
                'id': event.get('id', ''),
                'title': event.get('title', ''),
                'description': event.get('description', ''),
                'markets': formatted_markets
            })
        
        return jsonify({
            'success': True,
            'data': result,
            'source': 'polymarket_gamma_api'
        })
    except ImportError:
        logger.error("polymarket_client module not found")
        return jsonify({
            'success': False,
            'message': 'Polymarket client not available',
            'data': []
        }), 500
    except Exception as e:
        logger.error(f"Polymarket API error: {e}")
        return jsonify({
            'success': False,
            'message': str(e),
            'data': []
        }), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '5005'))
    logger.info(f"Starting NBA Service on port {port}")
    
    # Auto-start live sync service
    live_service = LiveSyncService()
    live_service.start()
    logger.info("Live sync service auto-started")
    
    app.run(host='0.0.0.0', port=port, debug=False)
    app.run(host='0.0.0.0', port=port)