import requests
import time

# 测试 sim_start 是否输出链上创建日志
print("=== Testing sim_start with on-chain market creation (detailed) ===")

# 使用唯一的 fixture_id
fixture_id = str(int(time.time() * 1000))
print(f"fixture_id: {fixture_id}")

print("\n请查看后端日志，看是否有以下内容之一：")
print('  - "[sim_start] Creating market on-chain"')
print('  - "[sim_start] Skipping on-chain market creation"')
print('  - "[sim_start] Failed to create on-chain market"')
print('  - "[sim_start] Failed to init EthSettlementService"')

print("\n正在调用 sim_start...")
start = time.time()
r = requests.post('http://localhost:8080/api/v1/sports/live/sim/start', json={
    "fixture_id": fixture_id,
    "duration_secs": 120
})
elapsed = time.time() - start
print(f"sim_start 响应时间: {elapsed:.2f}s")
print(f"响应: {r.json()}")

print("\n等待 10 秒让链上交易完成...")
time.sleep(10)

# 查询数据库中的 onchain_market_id
r2 = requests.get('http://localhost:8080/api/v1/markets?page=1&limit=1')
latest = r2.json()['data'][0]
print(f"\n数据库市场信息:")
print(f"  id: {latest.get('id')}")
print(f"  market_id: {latest.get('market_id')}")
print(f"  onchain_market_id: {latest.get('onchain_market_id')}")
print(f"  tx_hash: {latest.get('tx_hash')}")

if latest.get('onchain_market_id'):
    print("\n✅ 链上市场创建成功！")
else:
    print("\n❌ 链上市场创建失败，请检查后端日志")
