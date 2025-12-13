import os
import time
import random
from typing import Any, Dict, List

import requests


def read_env(name: str, default: Any = None) -> Any:
    v = os.environ.get(name)
    return v if v is not None else default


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


def normalize_games(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = payload or {}
    games = (raw.get('scoreboard') or {}).get('games') or raw.get('games') or []
    out: List[Dict[str, Any]] = []
    for g in games:
        try:
            out.append({
                'gameId': str(g.get('gameId') or ''),
                'status': str(g.get('gameStatusText') or g.get('gameStatus') or ''),
                'start': str(g.get('gameTimeUTC') or ''),
            })
        except Exception:
            pass
    return out


def to_dt(s: str | None):
    try:
        import datetime as dt
        if not s:
            return None
        return dt.datetime.fromisoformat(str(s).replace('Z', '+00:00'))
    except Exception:
        return None


def compute_next_sleep(games: List[Dict[str, Any]]) -> int:
    import datetime as dt
    now = dt.datetime.utcnow().replace(tzinfo=dt.timezone.utc)
    soon_min = int(read_env('NBA_SOON_WINDOW_MINUTES', '120'))
    active_sec = int(read_env('NBA_POLL_INTERVAL_ACTIVE_SECONDS', '10'))
    soon_sec = int(read_env('NBA_POLL_INTERVAL_SOON_SECONDS', '60'))
    idle_min = int(read_env('NBA_IDLE_SYNC_MIN_SECONDS', '7200'))
    idle_max = int(read_env('NBA_IDLE_SYNC_MAX_SECONDS', '14400'))
    has_active = False
    next_start_delta_min = None
    for g in games:
        st = map_status(g.get('status'))
        if st == 'active':
            has_active = True
        if st == 'pending':
            dtv = to_dt(g.get('start'))
            if dtv:
                diff = (dtv - now).total_seconds() / 60.0
                if diff >= -60:
                    if next_start_delta_min is None or diff < next_start_delta_min:
                        next_start_delta_min = diff
    if has_active:
        return max(5, active_sec)
    if next_start_delta_min is not None and next_start_delta_min <= float(soon_min):
        return max(10, soon_sec)
    return int(random.randint(int(idle_min), int(idle_max)))


def adaptive_stream(run_once_fn, source: str | None = None, date: str | None = None):
    last_idle_run = 0
    while True:
        try:
            payload = fetch_scoreboard(source, date)
            games = normalize_games(payload)
        except Exception:
            games = []
        sleep_s = compute_next_sleep(games)
        idle_min = int(read_env('NBA_IDLE_SYNC_MIN_SECONDS', '7200'))
        do_run = True
        if sleep_s >= idle_min:
            now_ts = int(time.time())
            if last_idle_run and now_ts - last_idle_run < idle_min:
                do_run = False
            else:
                last_idle_run = now_ts
        print(f"[scheduler] games={len(games)} next_sleep={sleep_s}s adaptive_idle_min={idle_min}s")
        if do_run:
            try:
                run_once_fn()
            except Exception:
                pass
        time.sleep(max(10, int(sleep_s)))

