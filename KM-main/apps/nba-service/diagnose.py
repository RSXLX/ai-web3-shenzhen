import psycopg2
import requests

print("=" * 60)
print("E2E 流程诊断报告")
print("=" * 60)

# 1. 检查数据库订单
conn = psycopg2.connect('postgresql://postgres:postgres@localhost:5432/kmarket')
cur = conn.cursor()

print("\n📋 最新3个订单:")
cur.execute("""
    SELECT order_id, status, onchain_status, tx_hash, error_msg, relayer_address
    FROM orders ORDER BY id DESC LIMIT 3
""")
for row in cur.fetchall():
    print(f"  order_id: {row[0]}")
    print(f"  status: {row[1]}, onchain_status: {row[2]}")
    print(f"  tx_hash: {row[3]}")
    print(f"  error_msg: {row[4]}")
    print(f"  relayer: {row[5]}")
    print("  ---")

# 2. 检查最新市场
print("\n🏪 最新3个市场:")
cur.execute("""
    SELECT id, market_id, onchain_market_id, tx_hash, status
    FROM markets ORDER BY id DESC LIMIT 3
""")
for row in cur.fetchall():
    print(f"  id: {row[0]}, market_id: {row[1]}")
    print(f"  onchain_market_id: {row[2]}")
    print(f"  tx_hash: {row[3]}")
    print(f"  status: {row[4]}")
    print("  ---")

conn.close()

# 3. 如果有 tx_hash，提示检查 BSC Testnet
print("\n🔗 链上验证:")
print("  请在 BSC Testnet 查看最新交易:")
print("  https://testnet.bscscan.com/")
