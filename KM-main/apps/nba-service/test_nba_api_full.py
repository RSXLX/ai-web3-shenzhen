#!/usr/bin/env python3
"""测试NBA API赔率数据完整结构"""
from nba_api.live.nba.endpoints import Odds
import json

data = Odds().get_dict()
games = data.get('games', [])
print(f'NBA API Odds: {len(games)} games')

if games:
    g = games[0]
    print(f'\n完整Game结构:')
    print(json.dumps(g, indent=2, default=str))
