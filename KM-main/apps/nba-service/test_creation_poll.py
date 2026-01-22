import requests
import time
import sys

# 配置
BASE_URL = "http://localhost:8080/api/v1"
FIXTURE_ID = str(int(time.time() * 1000))
DURATION_SECS = 120

print(f"=== 测试链上市场创建 (Fixture ID: {FIXTURE_ID}) ===")

# 1. 调用 sim_start
print(f"[1] 调用 sim_start...")
try:
    resp = requests.post(f"{BASE_URL}/sports/live/sim/start", json={
        "fixture_id": FIXTURE_ID,
        "duration_secs": DURATION_SECS
    })
    print(f"    Response: {resp.status_code} {resp.json()}")
except Exception as e:
    print(f"    Error calling sim_start: {e}")
    sys.exit(1)

# 2. 轮询等待 onchain_market_id
print(f"[2] 轮询等待 onchain_market_id (超时: 120s)...")
start_time = time.time()
found = False

while time.time() - start_time < 120:
    try:
        # 查询市场信息 (通过 fixture_id 查询实际只返回 view 信息，最好查 DB)
        # 使用 /api/v1/markets 接口按倒序查最新
        resp = requests.get(f"{BASE_URL}/markets?page=1&limit=5")
        data = resp.json().get('data', [])
        
        target_market = None
        for m in data:
            if str(m.get('market_id')) == FIXTURE_ID:
                target_market = m
                break
        
        if target_market:
            onchain_id = target_market.get('onchain_market_id')
            tx_hash = target_market.get('tx_hash')
            db_id = target_market.get('id')
            
            sys.stdout.write(f"\r    [{int(time.time()-start_time)}s] DB_ID: {db_id}, OnchainID: {onchain_id}, Tx: {tx_hash}   ")
            sys.stdout.flush()
            
            if onchain_id is not None:
                print(f"\n\n✅ 成功! 链上市场已创建!")
                print(f"    Onchain Market ID: {onchain_id}")
                print(f"    Tx Hash: {tx_hash}")
                found = True
                break
        else:
             sys.stdout.write(f"\r    [{int(time.time()-start_time)}s] 等待市场记录写入数据库...   ")
             sys.stdout.flush()

    except Exception as e:
        print(f"\n    Poll error: {e}")
    
    time.sleep(2)

if not found:
    print(f"\n\n❌ 失败! 120秒内未发现 onchain_market_id。")
    print("    请检查后端日志中的 [sim_start] 相关错误。")
