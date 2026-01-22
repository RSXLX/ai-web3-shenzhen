#!/usr/bin/env python3
"""测试NBA API赔率数据结构"""
from nba_api.live.nba.endpoints import Odds
import json

data = Odds().get_dict()
games = data.get('games', [])
print(f'NBA API Odds: {len(games)} games')

if games:
    g = games[0]
    print(f'\nGame ID: {g.get("gameId")}')
    print(f'Home Team ID: {g.get("homeTeamId")}')
    print(f'Away Team ID: {g.get("awayTeamId")}')
    
    markets = g.get('markets', [])
    print(f'\nMarkets count: {len(markets)}')
    
    if markets:
        for m in markets[:2]:
            print(f'\nMarket type: {m.get("marketType")}')
            outcomes = m.get('outcomes', [])
            print(f'Outcomes: {len(outcomes)}')
            if outcomes:
                for o in outcomes[:2]:
                    print(f'  Team {o.get("teamId")}: odds={o.get("odds")}')
    else:
        print("No markets found, printing full game structure:")
        print(json.dumps(g, indent=2, default=str)[:2000])
