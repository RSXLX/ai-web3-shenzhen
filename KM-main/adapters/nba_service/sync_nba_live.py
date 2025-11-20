import os
import time
import json
from typing import Any, Dict, List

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
    if source:
        r = requests.get(source, timeout=10)
        if 'application/json' in (r.headers.get('content-type') or ''):
            return r.json()
        try:
            return json.loads(r.text)
        except Exception:
            return {}
    try:
        from nba_api.live.nba.endpoints import scoreboard
        sb = scoreboard.ScoreBoard() if not date else scoreboard.ScoreBoard(gameDate=date)
        return sb.get_dict()
    except Exception:
        return {}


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
            out.append({
                'gameId': gid,
                'homeName': str(ht.get('teamName') or 'Home'),
                'awayName': str(at.get('teamName') or 'Away'),
                'homeScore': int(ht.get('score') or 0),
                'awayScore': int(at.get('score') or 0),
                'start': str(g.get('gameTimeUTC') or ''),
                'status': str(g.get('gameStatusText') or g.get('gameStatus') or ''),
            })
        except Exception:
            continue
    return out


BASE = (os.environ.get('NEXT_PUBLIC_API_BASE_URL') or os.environ.get('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')
ADMIN = os.environ.get('ADMIN_BEARER_TOKEN') or ''


def get_json(u: str) -> Dict[str, Any]:
    r = requests.get(u, timeout=8)
    try:
        return r.json()
    except Exception:
        return {}


def post_json(u: str, payload: Dict[str, Any], headers: Dict[str, str] | None = None) -> Dict[str, Any]:
    hs = {'content-type': 'application/json'}
    if headers:
        hs.update(headers)
    r = requests.post(u, data=json.dumps(payload), headers=hs, timeout=8)
    try:
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception:
        return {'ok': r.ok, 'status': r.status_code, 'body': r.text}


def put_json(u: str, payload: Dict[str, Any], headers: Dict[str, str] | None = None) -> Dict[str, Any]:
    hs = {'content-type': 'application/json'}
    if headers:
        hs.update(headers)
    r = requests.put(u, data=json.dumps(payload), headers=hs, timeout=8)
    try:
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception:
        return {'ok': r.ok, 'status': r.status_code, 'body': r.text}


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
    u = f"{BASE}/sports/live/scores"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'home': int(home_inc), 'away': int(away_inc)}
    return post_json(u, body)


def push_finish(market_id: str, home: int, away: int) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/finish"
    body = {'market_id': market_id, 'home': int(home), 'away': int(away)}
    return post_json(u, body)


def push_event(market_id: str, type_str: str) -> Dict[str, Any]:
    u = f"{BASE}/sports/live/events"
    body = {'market_id': market_id, 'ts': int(time.time() * 1000), 'type': type_str}
    return post_json(u, body)


def parse_clock_seconds(clock: str | None) -> int:
    s = str(clock or '').strip()
    if not s:
        return 0
    try:
        if s.startswith('PT'):
            import re
            m = re.search(r"PT(\d+)M(\d+(?:\.\d+)?)S", s)
            if m:
                mins = int(m.group(1))
                secs = int(float(m.group(2)))
                return max(0, mins * 60 + secs)
            # Fallback generic extraction
            try:
                mins = int(float(s.split('PT')[1].split('M')[0]))
            except Exception:
                mins = 0
            try:
                secs = int(float(s.split('M')[-1].split('S')[0])) if 'M' in s else int(float(s.split('PT')[1].split('S')[0]))
            except Exception:
                secs = 0
            return max(0, mins * 60 + secs)
        parts = s.split(':')
        if len(parts) == 2:
            m = int(parts[0])
            sec = int(parts[1])
            return max(0, m * 60 + sec)
        return int(float(s))
    except Exception:
        return 0


def run_once(source: str | None, date: str | None, dry: bool = False) -> None:
    raw = fetch_scoreboard(source, date)
    games = extract_games(raw)
    for g in games:
        gid = str(g['gameId'])
        home = str(g['homeName'])
        away = str(g['awayName'])
        start = to_iso(g.get('start'))
        end = to_iso(g.get('start'))
        status = map_status(g.get('status'))
        mid_num = int(''.join([c for c in gid if c.isdigit()]) or '0') or int(time.time())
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
        }
        if dry:
            print('DRY create', gid, create_payload)
        else:
            internal_id = get_market_internal_id(gid)
            if internal_id > 0:
                update_payload = {
                    'title': create_payload['title'],
                    'description': create_payload['description'],
                    'start_time': create_payload['start_time'],
                    'end_time': create_payload['end_time'],
                    'status': create_payload['status'],
                    'home_name': home,
                    'away_name': away,
                }
                res = update_market(internal_id, update_payload)
                print('update', gid, res.get('status'), res.get('body'))
            else:
                res = create_market(create_payload)
                print('create', gid, res.get('status'), res.get('body'))


def run_stream(source: str | None, date: str | None, interval_secs: int = 20, dry: bool = False) -> None:
    last: Dict[str, Dict[str, Any]] = {}
    while True:
        raw = fetch_scoreboard(source, date)
        games = extract_games(raw)
        for g in games:
            gid = str(g['gameId'])
            h = int(g.get('homeScore') or 0)
            a = int(g.get('awayScore') or 0)
            st = map_status(g.get('status'))
            # period and clock from raw payload when available
            raw_game = next((x for x in (raw.get('scoreboard', {}).get('games') or raw.get('games') or []) if str(x.get('gameId') or '') == gid), None)
            period = 0
            clock_str = ''
            if isinstance(raw_game, dict):
                try:
                    period = int(raw_game.get('period') or 0)
                except Exception:
                    period = 0
                clock_str = str(raw_game.get('gameClock') or '')
            clock_secs = parse_clock_seconds(clock_str)

            prev = last.get(gid) or {'h': 0, 'a': 0, 'p': 0, 'c': 0}
            dh = max(0, h - prev['h'])
            da = max(0, a - prev['a'])
            if dry:
                print('DRY tick', gid, {'h': h, 'a': a, 'dh': dh, 'da': da, 'status': st, 'period': period, 'clock': clock_str, 'clock_secs': clock_secs})
            else:
                if st == 'active' and (dh > 0 or da > 0):
                    r = push_scores_delta(gid, dh, da)
                    print('scores', gid, r.get('status'))
                # emit period/clock events
                if st != 'settled':
                    if period > 0 and period != int(prev.get('p') or 0):
                        r_evt = push_event(gid, f"period:{period}")
                        print('event:period', gid, period, r_evt.get('status'))
                    if clock_secs > 0 and clock_secs != int(prev.get('c') or 0):
                        r_evt2 = push_event(gid, f"clock:{clock_str}")
                        print('event:clock', gid, clock_str, r_evt2.get('status'))
                if st == 'settled' and (h > 0 or a > 0):
                    r2 = push_finish(gid, h, a)
                    print('finish', gid, r2.get('status'))
            last[gid] = {'h': h, 'a': a, 'p': period, 'c': clock_secs}
        time.sleep(max(5, int(interval_secs)))


if __name__ == '__main__':
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument('--source', default=os.environ.get('NBA_SCOREBOARD_REMOTE') or os.environ.get('NBA_SCOREBOARD_URL') or '')
    p.add_argument('--date')
    p.add_argument('--interval', type=int, default=int(os.environ.get('NBA_POLL_INTERVAL', '20')))
    p.add_argument('--dry-run', action='store_true')
    p.add_argument('--once', action='store_true')
    args = p.parse_args()
    if args.once:
        run_once(args.source or None, args.date or None, args.dry_run)
    else:
        run_stream(args.source or None, args.date or None, args.interval, args.dry_run)