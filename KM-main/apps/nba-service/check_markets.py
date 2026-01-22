import requests

r = requests.get('http://localhost:8080/api/v1/markets?status=active')
data = r.json()

if data.get('success'):
    markets = data.get('data', [])
    print(f'找到 {len(markets)} 个市场:')
    for m in markets[:5]:
        print(f"  id={m.get('id')}, market_id={m.get('market_id')}, fixture_id={m.get('fixture_id')}, game_id={m.get('game_id')}")
else:
    print(f"Error: {data}")
