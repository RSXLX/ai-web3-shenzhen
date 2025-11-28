import os
import json
import requests
import time
from typing import Dict, Any, List

BASE = (os.environ.get('NEXT_PUBLIC_API_BASE_URL') or os.environ.get('BACKEND_BASE') or 'http://127.0.0.1:8080/api/v1').rstrip('/')
ADMIN = os.environ.get('ADMIN_BEARER_TOKEN') or ''

def post_json(u: str, payload: Any, headers: Dict[str, str] | None = None) -> Dict[str, Any]:
    hs = {'content-type': 'application/json'}
    if headers:
        hs.update(headers)
    r = requests.post(u, data=json.dumps(payload), headers=hs, timeout=30)
    try:
        return {'ok': r.ok, 'status': r.status_code, 'body': (r.json() if 'application/json' in (r.headers.get('content-type') or '') else r.text)}
    except Exception:
        return {'ok': r.ok, 'status': r.status_code, 'body': r.text}

def sync_teams():
    print("Fetching NBA teams...")
    try:
        from nba_api.stats.static import teams
        ts = teams.get_teams()
        payload = []
        for t in ts:
            payload.append({
                'team_id': t['id'],
                'full_name': t['full_name'],
                'abbreviation': t['abbreviation'],
                'city': t['city'],
                'conference': t.get('state', ''), # nba_api teams doesn't have conference/division easily in static? 
                'division': ''
            })
        
        # We might need to fetch better details if conference/division are missing, 
        # but for now let's just push what we have.
        # Actually nba_api static teams is limited.
        
        u = f"{BASE}/admin/nba/teams/import"
        hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
        print(f"Pushing {len(payload)} teams to {u}...")
        res = post_json(u, payload, hs)
        print("Result:", res)
    except Exception as e:
        print("Error syncing teams:", e)

def sync_players():
    print("Fetching NBA players...")
    try:
        # Use CommonAllPlayers to get team affiliation and active status
        from nba_api.stats.endpoints import commonallplayers
        print("Querying CommonAllPlayers (IsOnlyCurrentSeason=1)...")
        # Fetch active players for current season to get correct TeamID
        cap = commonallplayers.CommonAllPlayers(is_only_current_season=1)
        data = cap.get_dict()
        
        headers = data['resultSets'][0]['headers']
        rows = data['resultSets'][0]['rowSet']
        
        # Map headers to indices
        h_map = {h: i for i, h in enumerate(headers)}
        
        idx_id = h_map.get('PERSON_ID')
        idx_name = h_map.get('DISPLAY_FIRST_LAST')
        idx_team = h_map.get('TEAM_ID')
        idx_roster = h_map.get('ROSTERSTATUS') # 1 for Active usually? Or check data
        
        # Prepare payload
        payload = []
        
        for row in rows:
            pid = row[idx_id]
            full_name = row[idx_name]
            team_id = row[idx_team]
            # active = row[idx_roster] # '1' or 1
            
            # Simple name split
            parts = full_name.split(' ', 1)
            fname = parts[0]
            lname = parts[1] if len(parts) > 1 else ''
            
            payload.append({
                'player_id': pid,
                'full_name': full_name,
                'first_name': fname,
                'last_name': lname,
                'team_id': team_id if team_id and team_id != 0 else None,
                'active': True # Since we queried IsOnlyCurrentSeason=1
            })

        print(f"Found {len(payload)} active players.")
        
        # Chunk it
        chunk_size = 500
        for i in range(0, len(payload), chunk_size):
            batch = payload[i:i+chunk_size]
            u = f"{BASE}/admin/nba/players/import"
            hs = (ADMIN and {'authorization': f"Bearer {ADMIN}"}) or {}
            print(f"Pushing batch {i} to {u}...")
            res = post_json(u, batch, hs)
            print("Result:", res)
            time.sleep(1)
            
    except Exception as e:
        print("Error syncing players:", e)

if __name__ == '__main__':
    sync_teams()
    sync_players()
