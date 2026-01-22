"""
验证 TheRundown mascot 字段是否正确提取
"""
from therundown_client import TheRundownClient, normalize_therundown_events
from app import get_nba_fetch_dates

client = TheRundownClient()
dates = get_nba_fetch_dates()
print('Fetching dates:', dates)

events = []
for d in dates:
    evs = client.get_events(d) or []
    events.extend(evs)

games = normalize_therundown_events(events)
print(f'\nTheRundown 比赛列表 ({len(games)} 场):')
for g in games:
    print(f"  {g['homeName']} ({g.get('homeMascot','')}) vs {g['awayName']} ({g.get('awayMascot','')})")
    print(f"    Odds: H={g['odds']['home']:.2f} A={g['odds']['away']:.2f}")
