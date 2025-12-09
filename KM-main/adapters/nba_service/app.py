import os
from flask import Flask, jsonify, request

app = Flask(__name__)

def normalize_games(payload: dict):
    games = []
    raw_games = (
        payload.get('games')
        or payload.get('game')
        or payload.get('scoreboard')
        or []
    )
    for g in raw_games:
        try:
            gid = str(g.get('gameId') or g.get('game_id') or g.get('GAME_ID') or '')
            home_name = (
                g.get('homeTeam', {}) or g.get('home_team', {})
            ).get('teamName') or g.get('HOME_TEAM_NAME') or 'Home'
            away_name = (
                g.get('awayTeam', {}) or g.get('away_team', {})
            ).get('teamName') or g.get('AWAY_TEAM_NAME') or 'Away'
            start = g.get('gameTimeUTC') or g.get('GAME_TIME_UTC') or g.get('start_time') or None
            status = g.get('gameStatusText') or g.get('status') or g.get('GAME_STATUS') or ''
            games.append({
                'gameId': gid,
                'homeTeam': { 'teamName': home_name },
                'awayTeam': { 'teamName': away_name },
                'gameTimeUTC': start,
                'status': status,
            })
        except Exception:
            continue
    return games

def try_scoreboard(date: str | None):
    # Prefer remote source if configured (to avoid heavy deps)
    src = os.environ.get('NBA_SCOREBOARD_REMOTE')
    if src:
        try:
            import requests
            r = requests.get(src, timeout=10)
            j = r.json() if 'application/json' in (r.headers.get('content-type') or '') else {}
            return normalize_games(j)
        except Exception:
            pass
    # Fallback to nba_api when available
    try:
        from nba_api.live.nba.endpoints import scoreboard
        sb = scoreboard.ScoreBoard() if not date else scoreboard.ScoreBoard(gameDate=date)
        data = sb.get_dict()
        return normalize_games(data)
    except Exception:
        return []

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
    except Exception:
        return jsonify({ 'teams': [] })

@app.get('/nba/sample')
def nba_sample():
    sample = {
        'games': [
            {
                'gameId': '2025011501',
                'homeTeam': { 'teamName': 'Lakers' },
                'awayTeam': { 'teamName': 'Celtics' },
                'gameTimeUTC': '2025-11-15T13:00:00Z',
                'status': 'Scheduled',
            },
            {
                'gameId': '2025011502',
                'homeTeam': { 'teamName': 'Warriors' },
                'awayTeam': { 'teamName': 'Suns' },
                'gameTimeUTC': '2025-11-15T15:30:00Z',
                'status': 'In Progress',
            },
            {
                'gameId': '2025011503',
                'homeTeam': { 'teamName': 'Heat' },
                'awayTeam': { 'teamName': 'Bulls' },
                'gameTimeUTC': '2025-11-15T10:00:00Z',
                'status': 'Final',
            },
        ]
    }
    return jsonify(sample)

@app.get('/nba/teams/full')
def nba_teams_full():
    try:
        from nba_api.stats.static import teams as static_teams
        src = static_teams.get_teams()
        items = []
        for t in src:
            items.append({
                'team_id': t.get('id'),
                'full_name': t.get('full_name'),
                'abbreviation': t.get('abbreviation'),
                'city': t.get('city'),
                'conference': t.get('conference'),
                'division': t.get('division'),
            })
        return jsonify({ 'items': items, 'count': len(items) })
    except Exception:
        return jsonify({ 'items': [], 'count': 0 })

@app.get('/nba/players/full')
def nba_players_full():
    try:
        from nba_api.stats.static import players as static_players
        src = static_players.get_players()
        items = []
        for p in src:
            items.append({
                'player_id': p.get('id'),
                'full_name': p.get('full_name'),
                'first_name': p.get('first_name'),
                'last_name': p.get('last_name'),
                'team_id': None,
                'position': None,
                'birthdate': None,
                'height': None,
                'weight': None,
                'active': p.get('is_active'),
            })
        return jsonify({ 'items': items, 'count': len(items) })
    except Exception:
        return jsonify({ 'items': [], 'count': 0 })

@app.get('/nba/game/<game_id>/boxscore')
def nba_game_boxscore(game_id):
    try:
        from nba_api.live.nba.endpoints import boxscore
        box = boxscore.BoxScore(game_id)
        return jsonify(box.get_dict())
    except Exception as e:
        return jsonify({ 'error': str(e) }), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '5005'))
    app.run(host='0.0.0.0', port=port)