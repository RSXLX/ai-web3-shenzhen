import requests

# 查询最新创建的市场
r = requests.get('http://localhost:8080/api/v1/markets?page=1&limit=1')
market = r.json()['data'][0]

print("=== Latest Market ===")
print(f"id: {market.get('id')}")
print(f"market_id: {market.get('market_id')}")
print(f"onchain_market_id: {market.get('onchain_market_id')}")
print(f"market_address: {market.get('market_address')}")
print(f"tx_hash: {market.get('tx_hash')}")
print(f"status: {market.get('status')}")
