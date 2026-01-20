import os
import time
import json
from typing import Any, Dict, List, Tuple

import requests
from scheduler import adaptive_stream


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


def fetch_scoreboard(source: str | None = None, date: str | None = None) -> Dict[str, Any]:
    target = source or "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"
    try:
        r = requests.get(target, timeout=10)
        if r.ok:
            return r.json()
    except Exception:
        pass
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
        if 'PT' in s:
            import re
            m = re.search(r"PT(\d+)M(\d+(?:\.\d+)?)S", s)
            if m:
                mins = int(m.group(1))
                secs = float(m.group(2))
                return int(mins * 60 + secs)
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
BASE = (read_env('NEXT_PUBLIC_API_BASE_URL') or read_env('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')
ADMIN = read_env('ADMIN_BEARER_TOKEN') or ''
SVC_TOKEN = read_env('CONTRACT_ADDRESS')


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
    # Fallback to public detail (may not include market_address)
    u2 = f"{BASE}/markets/{requests.utils.quote(str(market_id), safe='')}"
    j2 = get_json(u2)
    d2 = j2.get('data') if isinstance(j2, dict) else None
    return d2 or {}


def update_market_status_public(internal_id: int, expected_version: int, status: str, end_time_iso: str | None = None, extra: Dict[str, Any] | None = None) -> Dict[str, Any]:
    u = f"{BASE}/markets/{internal_id}"
    body: Dict[str, Any] = {'expected_version': int(expected_version), 'status': status}
    if end_time_iso:
        body['end_time'] = end_time_iso
    if isinstance(extra, dict):
        for k, v in extra.items():
            body[k] = v
    try:
        r = requests.put(u, data=json.dumps(body), headers={'content-type':'application/json'}, timeout=8)
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


def update_status_retry(mid_str: str, internal_id: int, status: str, extra: Dict[str, Any] | None = None) -> None:
    info = get_market_info(mid_str)
    ver = int(info.get('version') or 0)
    res = update_market_status_public(internal_id, ver, status, None, extra)
    if not bool(res.get('ok')):
        info2 = get_market_info(mid_str)
        ver2 = int(info2.get('version') or 0)
        _ = update_market_status_public(internal_id, ver2, status, None, extra)


def create_market_public(payload: Dict[str, Any]) -> Dict[str, Any]:
    u = f"{BASE}/markets"
    return post_json(u, payload)


def push_scores(market_id: str, home: int, away: int) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/scores"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': int(home), 'away': int(away)}
    return post_json(u, body)


def post_odds(market_id: str, home_odd: float, away_odd: float, period: int | None, clock_seconds: int | None, meta: Dict[str, Any] | None) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/odds"
    body: Dict[str, Any] = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': float(home_odd), 'away': float(away_odd), 'draw': 0.0}
    if period is not None:
        body['period'] = int(period)
    if clock_seconds is not None:
        body['clock_seconds'] = int(clock_seconds)
    if meta is not None:
        body['meta'] = meta
    return post_json(u, body)


def push_finish(market_id: str, home: int, away: int) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/finish"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': int(home), 'away': int(away)}
    return post_json(u, body)


def fetch_live_odds() -> Dict[str, Any]:
    u = "https://cdn.nba.com/static/json/liveData/odds/odds_todaysGames.json"
    return get_json(u)


def extract_odds(payload: Dict[str, Any]) -> Dict[str, Dict[str, float]]:
    out = {}
    games = payload.get('games') or []
    for g in games:
        gid = str(g.get('gameId') or '')
        if not gid:
            continue
        best_home = 0.0
        best_away = 0.0
        markets = g.get('markets') or []
        for m in markets:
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
                    except:
                        pass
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


def run_once(source: str | None, date: str | None) -> None:
    print(f"[config] BASE={BASE} onchain_enabled={(read_env('ONCHAIN_ETH_ENABLED','false')=='true')} contract_set={bool(SVC_TOKEN)}")
    raw = fetch_scoreboard(source, date)
    games = extract_games(raw)
    odds_map = {}
    try:
        raw_odds = fetch_live_odds()
        odds_map = extract_odds(raw_odds)
    except Exception:
        odds_map = {}
    for g in games:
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
            'home_code': g.get('homeId'),
            'away_code': g.get('awayId'),
            'league': 'NBA',
            'home_score': home_score,
            'away_score': away_score,
            'api_match_id': gid,
        }
        internal_id = get_market_internal_id(mid_str)
        if internal_id == 0:
            _ = create_market_public(create_payload)
            internal_id = get_market_internal_id(mid_str)
            if internal_id > 0:
                update_status_retry(mid_str, internal_id, status)
        else:
            update_status_retry(mid_str, internal_id, status)
        try:
            info = get_market_info(mid_str)
            addr = str((info.get('market_address') or info.get('contract_address') or '')).strip()
            enabled = (read_env('ONCHAIN_ETH_ENABLED','false') == 'true')
            token_set = bool(SVC_TOKEN)
            print(f"[onchain.sync.conditions] internal_id={internal_id} market_id={mid_str} addr_set={bool(addr)} enabled={enabled} token_set={token_set}")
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
                print(f"[onchain.create] start url={u} token={masked} title='{body['title']}' st={st} et={et}")
                hs = {'content-type': 'application/json', 'X-Service-Token': SVC_TOKEN}
                rc = requests.post(u, data=json.dumps(body), headers=hs, timeout=25)
                body_c = (rc.json() if 'application/json' in (rc.headers.get('content-type') or '') else rc.text)
                print(f"[onchain.create] status={rc.status_code} ok={rc.ok} body={body_c}")
                txh = None
                try:
                    if isinstance(body_c, dict):
                        data = body_c.get('data') or {}
                        txh = data.get('txHash') or data.get('tx_hash')
                except Exception:
                    txh = None
                if txh and internal_id > 0:
                    ub = BASE.replace('/api/v1', '') + f"/api/v1/onchain/public/markets/{internal_id}/bind"
                    print(f"[onchain.bind] start url={ub} internal_id={internal_id} txHash={txh}")
                    hs_b = {'content-type': 'application/json', 'X-Service-Token': SVC_TOKEN}
                    rb = requests.post(ub, data=json.dumps({'contract_address': txh}), headers=hs_b, timeout=8)
                    body_b = (rb.json() if 'application/json' in (rb.headers.get('content-type') or '') else rb.text)
                    print(f"[onchain.bind] status={rb.status_code} ok={rb.ok} body={body_b}")
                elif not txh:
                    print("[onchain.bind] skip: txHash missing in create response")
            elif not addr:
                reason = []
                if not enabled: reason.append('ONCHAIN_ETH_ENABLED=false')
                if not token_set: reason.append('CONTRACT_ADDRESS missing')
                print(f"[onchain.create.skip] reason={' & '.join(reason)}")
        except Exception as e:
            print(f"[onchain.sync] error={e}")
        if status == 'active':
            push_scores(mid_str, home_score, away_score)
            real_odds = odds_map.get(gid)
            if real_odds:
                post_odds(mid_str, float(real_odds['home']), float(real_odds['away']), period, clock, None)
        elif status == 'settled':
            push_finish(mid_str, home_score, away_score)
    try:
        print(f"[env.used] {sorted(list(ENV_USED))}")
    except Exception:
        pass


def run_stream(interval: int = 10):
    while True:
        try:
            run_once(None, None)
        except Exception:
            pass
        time.sleep(interval)


if __name__ == '__main__':
    adaptive_stream(lambda: run_once(None, None))
