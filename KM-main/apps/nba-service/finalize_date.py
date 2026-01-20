import os
import json
import time
from datetime import datetime, timezone
from typing import Dict, Any
import requests

BASE = (os.environ.get('NEXT_PUBLIC_API_BASE_URL') or os.environ.get('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')

def to_utc_now():
    return datetime.utcnow().replace(tzinfo=timezone.utc).isoformat()

def digits(s: str) -> str:
    return ''.join([c for c in s if c.isdigit()])

def push_finish(market_id_str: str, home: int, away: int) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/finish"
    body = {'market_id': market_id_str, 'home': int(home), 'away': int(away)}
    r = requests.post(u, data=json.dumps(body), headers={'content-type': 'application/json'}, timeout=8)
    return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}

def push_odds(market_id_str: str, home_bps: int | None, away_bps: int | None) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/odds"
    body = {'market_id': market_id_str, 'ts': int(time.time()*1000), 'home': home_bps, 'away': away_bps}
    r = requests.post(u, data=json.dumps(body), headers={'content-type': 'application/json'}, timeout=8)
    return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}

def compat_settle(fid_num: int, result: int) -> Dict[str, Any]:
    u = f"{BASE}/compat/markets/resolve"
    body = {'fixture_id': fid_num, 'result': int(result), 'resolved_at': to_utc_now()}
    r = requests.post(u, data=json.dumps(body), headers={'content-type': 'application/json'}, timeout=10)
    return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}

def dec_to_bps(v: str | float | None) -> int | None:
    try:
        if v is None:
            return None
        f = float(v)
        return int(round(f * 10000))
    except Exception:
        return None

def main(date_str: str):
    from nba_api.live.nba.endpoints import scoreboard
    from nba_api.live.nba.endpoints import Odds
    sb = scoreboard.ScoreBoard()
    games = sb.games.get_dict()
    odds = Odds()
    odds_games = odds.get_games().get_dict()
    odds_map: Dict[str, Dict[str, Any]] = {str(og.get('gameId') or ''): og for og in odds_games}
    report = []
    for g in games:
        status = str(g.get('gameStatusText') or g.get('gameStatus') or '').lower()
        if ('final' not in status) and ('ended' not in status):
            continue
        gid = str(g.get('gameId') or '')
        fid = int(digits(gid) or '0')
        ht = g.get('homeTeam') or {}
        at = g.get('awayTeam') or {}
        h_score = int(ht.get('score') or 0)
        a_score = int(at.get('score') or 0)
        winning_option = 0 if h_score > a_score else 1
        # push a final odds snapshot if available (2way, prefer FanDuel)
        og = odds_map.get(gid) or {}
        home_bps = None
        away_bps = None
        try:
            markets = og.get('markets') or []
            two_way = next((m for m in markets if str(m.get('name') or '') == '2way'), None)
            if two_way:
                books = two_way.get('books') or []
                sel = next((b for b in books if str(b.get('name') or '') == 'FanDuel'), None) or (books[0] if books else None)
                outs = (sel or {}).get('outcomes') or []
                for o in outs:
                    t = str(o.get('type') or '')
                    if t == 'home':
                        home_bps = dec_to_bps(o.get('odds'))
                    elif t == 'away':
                        away_bps = dec_to_bps(o.get('odds'))
        except Exception:
            pass
        r_odds = push_odds(gid, home_bps, away_bps)
        r_finish = push_finish(gid, h_score, a_score)
        r_settle = compat_settle(fid, winning_option)
        report.append({'gameId': gid, 'finish': r_finish, 'odds': r_odds, 'settle': r_settle})
    print(json.dumps({'finalized': report}))

if __name__ == '__main__':
    import sys
    date_arg = sys.argv[1] if len(sys.argv) > 1 else ''
    main(date_arg)