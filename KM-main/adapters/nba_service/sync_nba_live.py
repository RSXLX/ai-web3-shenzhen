import os
import time
import json
import math
from typing import Any, Dict, List, Tuple

import requests


def to_iso(v: str | None) -> str:
    try:
        return (v and str(v)) and (lambda x: __import__('datetime').datetime.fromisoformat(x.replace('Z', '+00:00')).isoformat())(v) or __import__('datetime').datetime.utcnow().isoformat()
    except Exception:
        return __import__('datetime').datetime.utcnow().isoformat()


def map_status(s: str | None) -> str:
    v = str(s or '').lower()
    if ('final' in v) or ('ended' in v):
        return 'settled'
    if ('live' in v) or ('in' in v):
        return 'active'
    return 'pending'


def fetch_scoreboard(source: str | None = None, date: str | None = None) -> Dict[str, Any]:
    # Default to NBA CDN if no source provided
    target = source or "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"
    
    # Try direct HTTP request first
    try:
        r = requests.get(target, timeout=10)
        if r.ok:
            return r.json()
    except Exception:
        pass

    # Fallback to nba_api if installed
    try:
        from nba_api.live.nba.endpoints import scoreboard
        sb = scoreboard.ScoreBoard() if not date else scoreboard.ScoreBoard(gameDate=date)
        return sb.get_dict()
    except Exception:
        return {}


def parse_clock_seconds(clock: str | None) -> int:
    s = str(clock or '').strip()
    if not s:
        return 0
    try:
        # ISO8601 duration format PT12M00.00S
        if 'PT' in s:
            import re
            m = re.search(r"PT(\d+)M(\d+(?:\.\d+)?)S", s)
            if m:
                mins = int(m.group(1))
                secs = float(m.group(2))
                return int(mins * 60 + secs)
        # MM:SS format
        if ':' in s:
            parts = s.split(':')
            if len(parts) == 2:
                return int(parts[0]) * 60 + int(float(parts[1]))
        return int(float(s))
    except Exception:
        return 0


def extract_games(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = payload or {}
    games = (
        (raw.get('scoreboard') or {}).get('games')
        or raw.get('games')
        or raw.get('data')
        or []
    )
    out: List[Dict[str, Any]] = []
    for g in games:
        try:
            gid = str(g.get('gameId') or '')
            ht = g.get('homeTeam') or {}
            at = g.get('awayTeam') or {}
            period = int(g.get('period') or 0)
            clock_str = str(g.get('gameClock') or g.get('clock') or '')
            clock_sec = parse_clock_seconds(clock_str)
            
            out.append({
                'gameId': gid,
                'homeName': str(ht.get('teamName') or 'Home'),
                'awayName': str(at.get('teamName') or 'Away'),
                'homeScore': int(ht.get('score') or 0),
                'awayScore': int(at.get('score') or 0),
                'start': str(g.get('gameTimeUTC') or ''),
                'status': str(g.get('gameStatusText') or g.get('gameStatus') or ''),
                'period': period,
                'clock_seconds': clock_sec,
            })
        except Exception:
            continue
    return out


BASE = (os.environ.get('NEXT_PUBLIC_API_BASE_URL') or os.environ.get('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')
ADMIN = os.environ.get('ADMIN_BEARER_TOKEN') or ''


def get_json(u: str) -> Dict[str, Any]:
    try:
        r = requests.get(u, timeout=8)
        return r.json()
    except Exception:
        return {}


def post_json(u: str, payload: Dict[str, Any], headers: Dict[str, str] | None = None) -> Dict[str, Any]:
    hs = {'content-type': 'application/json'}
    if headers:
        hs.update(headers)
    try:
        r = requests.post(u, data=json.dumps(payload), headers=hs, timeout=8)
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


def put_json(u: str, payload: Dict[str, Any], headers: Dict[str, str] | None = None) -> Dict[str, Any]:
    hs = {'content-type': 'application/json'}
    if headers:
        hs.update(headers)
    try:
        r = requests.put(u, data=json.dumps(payload), headers=hs, timeout=8)
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


def get_market_internal_id(market_id: str) -> int:
    u = f"{BASE}/markets/{requests.utils.quote(market_id, safe='')}"
    j = get_json(u)
    d = j.get('data') if isinstance(j, dict) else None
    return int((d or {}).get('id') or 0)


def create_market(payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/admin/markets"
    hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
    return post_json(u, payload, hs)


def update_market(internal_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/admin/markets/{internal_id}"
    hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
    return put_json(u, payload, hs)


def push_scores_delta(market_id: str, home_inc: int, away_inc: int) -> Dict[str, Any]:
    # Note: Backend expects absolute scores for live updates usually
    u = f"{BASE}/sports/live/scores"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': int(home_inc), 'away': int(away_inc)}
    return post_json(u, body)


def post_odds(market_id: str, home_prob: float, away_prob: float) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/odds"
    body = {
        'market_id': market_id,
        'ts': int(time.time() * 1000),
        'home': float(home_prob),
        'away': float(away_prob),
        'draw': 0.0
    }
    return post_json(u, body)


def calculate_odds(home_score: int, away_score: int, period: int, clock_seconds: int) -> Tuple[float, float]:
    # Simple logistic model
    # period: 1-4, >4 is OT
    if period > 4:
        # Overtime
        time_left = max(0.1, float(clock_seconds) / 60.0)
    else:
        quarters_left = 4 - period
        time_left = max(0.1, quarters_left * 12.0 + float(clock_seconds) / 60.0)
    
    diff = home_score - away_score
    
    # Sigmoid-like function
    # k increases as time decreases
    k = 0.15 * (48.0 / (time_left + 5.0))
    
    try:
        prob_home = 1.0 / (1.0 + math.exp(-k * diff))
    except OverflowError:
        prob_home = 1.0 if diff > 0 else 0.0
        
    prob_home = max(0.01, min(0.99, prob_home))
    prob_away = 1.0 - prob_home
    
    # Convert to Decimal Odds for consistency with API
    h = 1.0 / prob_home
    a = 1.0 / prob_away
    
    return round(h, 2), round(a, 2)


def fetch_live_odds() -> Dict[str, Any]:
    u = "https://cdn.nba.com/static/json/liveData/odds/odds_todaysGames.json"
    return get_json(u)


def extract_odds(payload: Dict[str, Any]) -> Dict[str, Dict[str, float]]:
    out = {}
    games = payload.get('games') or []
    for g in games:
        gid = str(g.get('gameId') or '')
        if not gid: continue
        
        best_home = 0.0
        best_away = 0.0
        
        markets = g.get('markets') or []
        for m in markets:
            # We look for Moneyline / 2way (odds_type_id usually 1)
            if m.get('odds_type_id') != 1:
                continue
                
            books = m.get('books') or []
            for b in books:
                outcomes = b.get('outcomes') or []
                h_odd = 0.0
                a_odd = 0.0
                for o in outcomes:
                    val = 0.0
                    try:
                        val = float(o.get('odds') or 0)
                    except: pass
                    
                    if o.get('type') == 'home':
                        h_odd = val
                    elif o.get('type') == 'away':
                        a_odd = val
                
                if h_odd > 1.0 and a_odd > 1.0:
                    best_home = h_odd
                    best_away = a_odd
                    break
            if best_home > 0:
                break
        
        if best_home > 0 and best_away > 0:
            out[gid] = {'home': best_home, 'away': best_away}
            
    return out


def run_once(source: str | None, date: str | None, dry: bool = False) -> None:
    print(f"Fetching scoreboard... source={source} date={date}")
    raw = fetch_scoreboard(source, date)
    games = extract_games(raw)
    print(f"Found {len(games)} games.")
    
    # Fetch real odds
    odds_map = {}
    try:
        print("Fetching live odds...")
        raw_odds = fetch_live_odds()
        odds_map = extract_odds(raw_odds)
        print(f"Found odds for {len(odds_map)} games.")
    except Exception as e:
        print(f"Failed to fetch odds: {e}")
    
    for g in games:
        gid = str(g['gameId'])
        home = str(g['homeName'])
        away = str(g['awayName'])
        start = to_iso(g.get('start'))
        end = to_iso(g.get('start')) # Approximation
        status = map_status(g.get('status'))
        mid_num = int(''.join([c for c in gid if c.isdigit()]) or '0') or int(time.time())
        mid_str = str(mid_num)
        
        home_score = g['homeScore']
        away_score = g['awayScore']
        period = g['period']
        clock = g['clock_seconds']
        
        # Refine status based on game state if not explicitly settled
        if status == 'pending' and period >= 1 and (home_score > 0 or away_score > 0):
             status = 'active'
             
        create_payload = {
            'market_id': mid_num,
            'title': f"{home} vs {away}",
            'description': f"{home} vs {away}",
            'option_a': home,
            'option_b': away,
            'start_time': start,
            'end_time': end,
            'status': status,
            'home_name': home,
            'away_name': away,
            'home_score': home_score,
            'away_score': away_score,
        }
        
        # Determine odds
        real_odds = odds_map.get(gid)
        if real_odds:
            home_odd = real_odds['home']
            away_odd = real_odds['away']
            if not dry:
                print(f"Using REAL odds for {gid}: H {home_odd} A {away_odd}")
        else:
            home_odd, away_odd = calculate_odds(home_score, away_score, period, clock)
            if status == 'active' and not dry:
                print(f"Using CALC odds for {gid}: H {home_odd} A {away_odd}")
        
        if dry:
            print('DRY create/update', gid, create_payload)
            print(f"DRY odds: Home {home_odd} Away {away_odd}")
        else:
            internal_id = get_market_internal_id(mid_str)
            if internal_id > 0:
                print(f"Updating market {mid_str} (internal {internal_id})...")
                update_market(internal_id, {
                    'status': status,
                    'home_score': home_score,
                    'away_score': away_score
                })
            else:
                print(f"Creating market {mid_str}...")
                create_market(create_payload)
            
            # If live, push odds and scores
            if status == 'active':
                print(f"Live game {mid_str}: {home_score}-{away_score}, Period {period}, Clock {clock}s")
                push_scores_delta(mid_str, home_score, away_score)
                
                print(f"Pushing odds: Home {home_odd} Away {away_odd}")
                post_odds(mid_str, home_odd, away_odd)


def run_stream(interval: int = 10):
    print(f"Starting NBA live sync stream (interval={interval}s)...")
    while True:
        try:
            run_once(None, None)
        except Exception as e:
            print(f"Error in run_once: {e}")
        time.sleep(interval)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', help='URL source for scoreboard json')
    parser.add_argument('--date', help='Date YYYY-MM-DD')
    parser.add_argument('--dry', action='store_true')
    parser.add_argument('--loop', action='store_true', help='Run in loop')
    parser.add_argument('--interval', type=int, default=10)
    
    args = parser.parse_args()
    
    if args.loop:
        run_stream(args.interval)
    else:
        run_once(args.source, args.date, args.dry)
