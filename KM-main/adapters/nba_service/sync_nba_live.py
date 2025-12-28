import os
import time
import json
import math
import logging
from typing import Any, Dict, List, Optional, Tuple

import requests
from scheduler import adaptive_stream

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('nba_sync.log'),
        logging.StreamHandler()  # Also log to console
    ]
)
logger = logging.getLogger(__name__)
def admin_bind_onchain(internal_id: int, onchain_market_id: int, contract_address: str | None = None) -> Dict[str, Any]:
    u = f"{BASE}/admin/markets/{internal_id}/bind_onchain"
    body = {'onchain_market_id': int(onchain_market_id), 'contract_address': str(contract_address or (SVC_TOKEN or ''))}
    hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
    return post_json(u, body, hs)


def to_iso(v: str | None) -> str:
    try:
        return (v and str(v)) and (lambda x: __import__('datetime').datetime.fromisoformat(x.replace('Z', '+00:00')).isoformat())(v) or __import__('datetime').datetime.utcnow().isoformat()
    except Exception:
        return __import__('datetime').datetime.utcnow().isoformat()


def add_hours_iso(v: str | None, hours: int) -> str:
    try:
        import datetime as dt
        if not v:
            now = dt.datetime.utcnow().replace(tzinfo=dt.timezone.utc)
            return (now + dt.timedelta(hours=hours)).isoformat()
        base = dt.datetime.fromisoformat(str(v).replace('Z', '+00:00'))
        return (base + dt.timedelta(hours=hours)).isoformat()
    except Exception:
        return to_iso(v)


def map_status(s: str | None) -> str:
    vraw = str(s or '').strip()
    v = vraw.lower()
    if vraw.isdigit():
        try:
            n = int(vraw)
            if n == 2:
                return 'active'
            if n == 3:
                return 'settled'
            return 'pending'
        except Exception:
            pass
    if ('final' in v) or ('ended' in v):
        return 'settled'
    if ('in progress' in v) or ('live' in v) or ('in' in v):
        return 'active'
    return 'pending'


def try_scoreboard_enhanced(date: Optional[str] = None) -> List[Dict]:
    """
    增强版比分获取 - 支持多数据源
    优先级: TheRundown > 配置源 > AWS S3 > NBA CDN > nba_api
    """
    # 1. Try TheRundown API (RapidAPI)
    if THERUNDOWN_ENABLED:
        try:
            logger.info("Trying TheRundown API (RapidAPI)...")
            from therundown_client import TheRundownClient, normalize_therundown_events
            
            client = TheRundownClient()
            events = client.get_events(date)
            
            if events:
                games = normalize_therundown_events(events)
                logger.info(f"✅ TheRundown: {len(games)} games")
                return games
            else:
                logger.warning("TheRundown returned no events")
        except Exception as e:
            logger.warning(f"TheRundown failed: {e}")

    # 2. Fallback to configured source (if any)
    configured_source = read_env('NBA_SCOREBOARD_SOURCE')
    if configured_source:
        try:
            logger.info(f"Trying configured source: {configured_source[:80]}...")
            r = requests.get(configured_source, timeout=10)
            if r.ok:
                logger.info("✅ Fetched from configured source")
                return r.json().get('scoreboard', {}).get('games', [])
        except Exception as e:
            logger.warning(f"Configured source failed: {e}")

    # 3. Fallback to AWS S3 (NBA CDN)
    nba_cdn_url = "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"
    try:
        logger.info("Trying NBA CDN (AWS S3)...")
        r = requests.get(nba_cdn_url, timeout=10)
        if r.ok:
            logger.info("✅ Fetched from NBA CDN")
            return r.json().get('scoreboard', {}).get('games', [])
    except Exception as e:
        logger.warning(f"NBA CDN failed: {e}")

    # 4. Fallback to nba_api
    try:
        from nba_api.live.nba.endpoints import scoreboard
        logger.info("Trying nba_api...")
        sb = scoreboard.ScoreBoard() if not date else scoreboard.ScoreBoard(gameDate=date)
        data = sb.get_dict()
        if data:
            logger.info("✅ Fetched from nba_api")
            return data.get('scoreboard', {}).get('games', [])
    except Exception as e:
        logger.warning(f"nba_api failed: {e}")

    logger.error("❌ Failed to fetch scoreboard from all sources")
    return []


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


def fetch_live_odds_nba_api() -> Dict[str, Any]:
    # Use nba_api Odds endpoint directly
    try:
        from nba_api.live.nba.endpoints import Odds
        odds = Odds()
        return odds.get_dict()
    except Exception as e:
        print(f"Error fetching odds via nba_api: {e}")
        return {}


def extract_odds_nba_api(payload: Dict[str, Any]) -> Dict[str, Dict[str, float]]:
    out = {}
    games = payload.get('games') or []
    for g in games:
        gid = str(g.get('gameId') or '')
        if not gid: continue
        
        best_home = 0.0
        best_away = 0.0
        
        markets = g.get('markets') or []
        for m in markets:
            # We look for Moneyline / 2way (odds_type_id usually 1 or name '2way')
            if str(m.get('name') or '') == '2way':
                books = m.get('books') or []
                # Prefer FanDuel, otherwise use the first book
                sel = next((b for b in books if str(b.get('name') or '') == 'FanDuel'), None) or (books[0] if books else None)
                if sel:
                    outcomes = sel.get('outcomes') or []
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
            elif m.get('odds_type_id') == 1:  # Fallback to original logic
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
                'homeId': int(ht.get('teamId') or 0),
                'awayId': int(at.get('teamId') or 0),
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


# ---- Environment helpers and boot log ----
ENV_USED: set[str] = set()
def _mask(v: Any) -> Any:
    try:
        s = str(v)
        if not s:
            return None
        if len(s) <= 6:
            return '***'
        return s[:4] + '...' + s[-4:]
    except Exception:
        return None
def read_env(name: str, default: Any = None) -> Any:
    ENV_USED.add(name)
    return os.environ.get(name, default)
def load_local_env() -> None:
    p = os.path.join(os.path.dirname(__file__), '.env')
    try:
        if os.path.exists(p):
            with open(p, 'r', encoding='utf-8') as f:
                for line in f:
                    s = line.strip()
                    if not s or s.startswith('#'):
                        continue
                    if '=' in s:
                        k, v = s.split('=', 1)
                        k = k.strip()
                        v = v.strip().strip('"').strip("'")
                        if k and os.environ.get(k) is None:
                            os.environ[k] = v
    except Exception:
        pass
def log_env_start() -> None:
    keys = ['NEXT_PUBLIC_API_BASE_URL','BACKEND_BASE','ADMIN_BEARER_TOKEN','CONTRACT_ADDRESS','ONCHAIN_ETH_ENABLED','RPC_URL','CHAIN_ID','SERVER_ADDR']
    info: Dict[str, Any] = {}
    for k in keys:
        info[k] = _mask(os.environ.get(k))
    print(f"[env] {info}")
load_local_env()
log_env_start()


BASE = os.environ.get('BACKEND_BASE', 'http://127.0.0.1:8080/api/v1')
ADMIN = os.environ.get('ADMIN_BEARER_TOKEN', '')
SVC_TOKEN = os.environ.get('SERVICE_TOKEN', '')

# TheRundown API配置
THERUNDOWN_ENABLED = os.environ.get('THERUNDOWN_ENABLED', 'true').lower() == 'true'
THERUNDOWN_API_KEY = os.environ.get('THERUNDOWN_API_KEY')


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


def get_market_info(market_id: str) -> Dict[str, Any]:
    # Prefer raw row to include fields like market_address
    try:
        u = f"{BASE}/markets/raw/by-market-id?market_id={requests.utils.quote(str(market_id), safe='')}&latest=true&limit=1"
        j = get_json(u)
        arr = j.get('data') if isinstance(j, dict) else None
        if isinstance(arr, list) and arr:
            row = arr[0]
            if isinstance(row, dict):
                return row
    except Exception:
        pass
    # Fallback
    u2 = f"{BASE}/markets/{requests.utils.quote(str(market_id), safe='')}"
    j2 = get_json(u2)
    d2 = j2.get('data') if isinstance(j2, dict) else None
    return d2 or {}


def update_market_status_public(internal_id: int, expected_version: int, status: str, end_time_iso: str | None = None) -> Dict[str, Any]:
    u = f"{BASE}/markets/{internal_id}"
    body: Dict[str, Any] = {'expected_version': int(expected_version), 'status': status}
    if end_time_iso:
        body['end_time'] = end_time_iso
    try:
        r = requests.put(u, data=json.dumps(body), headers={'content-type':'application/json'}, timeout=8)
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


def update_status_retry(mid_str: str, internal_id: int, status: str, end_time_iso: str | None = None) -> None:
    info = get_market_info(mid_str)
    ver = int(info.get('version') or 0)
    res = update_market_status_public(internal_id, ver, status, end_time_iso)
    if not bool(res.get('ok')):
        info2 = get_market_info(mid_str)
        ver2 = int(info2.get('version') or 0)
        _ = update_market_status_public(internal_id, ver2, status, end_time_iso)


def create_market(payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/admin/markets"
    hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
    return post_json(u, payload, hs)


def update_market(internal_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/admin/markets/{internal_id}"
    hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
    return put_json(u, payload, hs)


def create_market_public(payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/markets"
    return post_json(u, payload)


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


def push_finish(market_id: str, home: int, away: int) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/finish"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': int(home), 'away': int(away)}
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


# Old CDN-based functions kept for fallback compatibility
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
    logger.info(f"[config] BASE={BASE} onchain_enabled={(read_env('ONCHAIN_ETH_ENABLED','false')=='true')} contract_set={bool(SVC_TOKEN)}")
    logger.info(f"Fetching scoreboard... source={source} date={date}")
    raw = fetch_scoreboard(source, date)
    games = extract_games(raw)
    logger.info(f"Found {len(games)} games.")
    
    # Fetch real odds using nba_api Odds endpoint as primary source
    odds_map = {}
    try:
        logger.info("Fetching live odds via nba_api Odds endpoint...")
        raw_odds_nba_api = fetch_live_odds_nba_api()
        odds_map = extract_odds_nba_api(raw_odds_nba_api)
        logger.info(f"Found odds for {len(odds_map)} games via nba_api.")
    except Exception as e:
        logger.warning(f"Failed to fetch odds via nba_api: {e}, falling back to CDN...")
        # Fallback to CDN
        try:
            logger.info("Fetching live odds via CDN...")
            raw_odds = fetch_live_odds()
            odds_map = extract_odds(raw_odds)
            logger.info(f"Found odds for {len(odds_map)} games via CDN.")
        except Exception as e2:
            logger.error(f"Failed to fetch odds via CDN: {e2}")
            odds_map = {}
    
    logger.info(f"Processing {len(games)} games...")
    for idx, g in enumerate(games, 1):
        gid = str(g['gameId'])
        home = str(g['homeName'])
        away = str(g['awayName'])
        start = to_iso(g.get('start'))
        end = add_hours_iso(g.get('start'), 3)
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
             
        logger.debug(f"Processing game {idx}/{len(games)}: {home} vs {away} (ID: {gid}, Status: {status})")
             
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
            'home_code': g.get('homeId'),
            'away_code': g.get('awayId'),
            'league': 'NBA',
            'home_score': home_score,
            'away_score': away_score,
        }
        
        # Determine odds
        real_odds = odds_map.get(gid)
        home_odd = None
        away_odd = None
        if real_odds:
            home_odd = real_odds['home']
            away_odd = real_odds['away']
            logger.debug(f"Found odds for {gid}: H {home_odd} A {away_odd}")
        else:
            logger.debug(f"No odds found for {gid}")
            
        if not dry:
            logger.debug(f"Odds for {gid}: Home={home_odd}, Away={away_odd}")
        else:
            logger.info(f'DRY create/update {gid} - {home} vs {away}')
            logger.info(f"DRY odds: Home {home_odd} Away {away_odd}")
            
        # Update the market in the database
        try:
            internal_id = get_market_internal_id(mid_str)
            if internal_id == 0:
                logger.info(f"Creating new market for {home} vs {away} (ID: {mid_str})")
                result = create_market_public(create_payload)
                logger.debug(f"Market creation result: {result}")
                internal_id = get_market_internal_id(mid_str)
                if internal_id > 0:
                    update_status_retry(mid_str, internal_id, status)
                    logger.info(f"Created market {mid_str} with internal ID {internal_id}")
                else:
                    logger.warning(f"Failed to create market {mid_str}, internal_id still 0")
            else:
                logger.debug(f"Market {mid_str} already exists with internal ID {internal_id}, updating status to {status}")
                update_status_retry(mid_str, internal_id, status)
                
            # On-chain create & bind if not bound
            try:
                info = get_market_info(mid_str)
                addr = str((info.get('market_address') or info.get('contract_address') or '')).strip()
                enabled = (read_env('ONCHAIN_ETH_ENABLED','false') == 'true')
                token_set = bool(SVC_TOKEN)
                logger.debug(f"[onchain.sync.conditions] internal_id={internal_id} market_id={mid_str} addr_set={bool(addr)} enabled={enabled} token_set={token_set}")
                if (not addr) and enabled and token_set:
                    st = int(__import__('datetime').datetime.utcnow().timestamp())
                    et = st + 3 * 3600
                    u = BASE.replace('/api/v1', '') + '/api/v1/onchain/public/markets/create'
                    body = {
                        'title': f"{home} vs {away}",
                        'description': f"{home} vs {away}",
                        'option_a': home,
                        'option_b': away,
                        'start_time': st,
                        'end_time': et
                    }
                    masked = (SVC_TOKEN[:6] + '...' + SVC_TOKEN[-4:]) if isinstance(SVC_TOKEN, str) and len(SVC_TOKEN) >= 10 else 'set'
                    logger.info(f"[onchain.create] start url={u} token={masked} title='{body['title']}' st={st} et={et}")
                    hs = {'content-type': 'application/json', 'X-Service-Token': SVC_TOKEN}
                    rc = requests.post(u, data=json.dumps(body), headers=hs, timeout=25)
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
                        ua = BASE.replace('/api/v1', '') + '/api/v1/admin/onchain/markets/create'
                        hsa = {'content-type': 'application/json'}
                        if ADMIN: hsa['authorization'] = f"Bearer {ADMIN}"
                        rca = requests.post(ua, data=json.dumps(body), headers=hsa, timeout=25)
                        body_a = (rca.json() if 'application/json' in (rca.headers.get('content-type') or '') else rca.text)
                        logger.info(f"[onchain.create.admin] status={rca.status_code} ok={rca.ok} body={body_a}")
                        if isinstance(body_a, dict):
                            da = body_a.get('data') or body_a
                            on_id = da.get('marketId') or da.get('market_id')
                    if on_id and internal_id > 0:
                        logger.info(f"[onchain.bind.admin] internal_id={internal_id} onchain_market_id={on_id}")
                        rb = admin_bind_onchain(int(internal_id), int(on_id), SVC_TOKEN)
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
                
            # Process live game updates
            if status == 'active':
                logger.info(f"Live game {mid_str}: {home} {home_score} vs {away_score} {away} - Period {period}, Clock {clock}s")
                score_result = push_scores_delta(mid_str, home_score, away_score)
                logger.debug(f"Score push result for {mid_str}: {score_result}")
                
                if home_odd is not None and away_odd is not None:
                    logger.info(f"Pushing odds for {mid_str}: Home {home_odd} Away {away_odd}")
                    odds_result = post_odds(mid_str, home_odd, away_odd)
                    logger.debug(f"Odds push result for {mid_str}: {odds_result}")
                else:
                    logger.info(f"No valid odds for {mid_str}, skipping odds push (home_odd={home_odd}, away_odd={away_odd})")
            elif status == 'settled':
                logger.info(f"Final game {mid_str}: {home_score}-{away_score}, pushing finish and settlement")
                finish_result = push_finish(mid_str, home_score, away_score)
                logger.debug(f"Finish push result for {mid_str}: {finish_result}")
                try:
                    import datetime as dt
                    end_iso = dt.datetime.now(dt.timezone.utc).isoformat()
                    update_status_retry(mid_str, internal_id, 'settled', end_iso)
                    logger.info(f"Settled game {mid_str} in database")
                except Exception as e:
                    logger.error(f"End time update failed for {mid_str}: {e}")
            else:
                logger.debug(f"Game {mid_str} status {status} - no special processing needed")
                
        except Exception as e:
            logger.error(f"Error processing game {gid} ({home} vs {away}): {e}")
            
    logger.info(f"Completed processing {len(games)} games in this cycle")
    try:
        logger.info(f"[env.used] {sorted(list(ENV_USED))}")
    except Exception:
        logger.warning("Could not log environment variables usage")
        


def run_stream(interval: int = 10, source: str | None = None, date: str | None = None, adaptive: bool = True, dry: bool = False):
    if adaptive:
        logger.info("Starting NBA live sync stream with adaptive scheduling...")
        adaptive_stream(lambda: run_once(source, date, dry), source, date)
        return
    logger.info(f"Starting NBA live sync stream (interval={interval}s)...")
    while True:
        try:
            logger.debug("Starting run_once cycle...")
            run_once(source, date, dry)
            logger.debug("Completed run_once cycle, sleeping...")
        except Exception as e:
            logger.error(f"Error in run_once: {e}")
        logger.debug(f"Sleeping for {interval} seconds before next cycle...")
        time.sleep(interval)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', help='URL source for scoreboard json')
    parser.add_argument('--date', help='Date YYYY-MM-DD')
    parser.add_argument('--dry', action='store_true')
    parser.add_argument('--loop', action='store_true', help='Run in loop')
    parser.add_argument('--interval', type=int, default=10)
    parser.add_argument('--adaptive', dest='adaptive', action='store_true')
    parser.add_argument('--no-adaptive', dest='adaptive', action='store_false')
    parser.set_defaults(adaptive=True)
    
    args = parser.parse_args()
    
    if args.loop:
        run_stream(args.interval, args.source, args.date, args.adaptive, args.dry)
    else:
        run_once(args.source, args.date, args.dry)
