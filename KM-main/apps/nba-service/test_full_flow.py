#!/usr/bin/env python3
"""
完整流程测试脚本：下注 → 结算 → 领取
测试 KMARK 代币的链上扣费和发放功能

使用方法：
1. 确保后端服务已启动
2. 运行: python test_full_flow.py
"""

import requests
import time
import json
from datetime import datetime
from eth_account import Account
from eth_account.messages import encode_defunct

# 配置
API_BASE = "http://localhost:8080/api/v1"
ADMIN_API_BASE = "http://localhost:8080/api/v1/admin"

# 测试私钥和钱包地址
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

print(f"测试钱包地址: {TEST_WALLET}")


def log(message: str):
    """带时间戳的日志"""
    timestamp = datetime.now().strftime("%H:%M:%S")
    print(f"[{timestamp}] {message}")


def sign_message(message: str) -> str:
    """使用私钥签名消息"""
    message_encoded = encode_defunct(text=message)
    signed = TEST_ACCOUNT.sign_message(message_encoded)
    return signed.signature.hex()


def get_sign_template(market_id: int, amount: float, option: int):
    """获取签名消息模板"""
    log(f"📝 获取签名模板: market_id={market_id}, amount={amount}, option={option}")
    
    response = requests.get(
        f"{API_BASE}/orders/sign-message",
        params={
            "market_id": market_id,
            "amount": amount,
            "option": option,
            "wallet_address": TEST_WALLET
        }
    )
    
    if response.status_code == 200:
        data = response.json()
        if data.get("success") and data.get("data"):
            message = data["data"].get("message")
            log(f"✅ 获取签名模板成功")
            return message
    
    log(f"❌ 获取签名模板失败: {response.text}")
    return None


def create_test_market():
    """创建测试市场"""
    log("� 创建测试市场...")
    
    fixture_id = str(int(time.time()))
    
    response = requests.post(
        f"{API_BASE}/sports/live/sim/start",
        json={
            "fixture_id": fixture_id,
            "duration_secs": 120,
            "tick_ms": 2000,
            "step_min": 3,
            "step_max": 5,
            "jitter": 1.0
        }
    )
    
    if response.status_code == 200:
        log(f"✅ 市场创建成功: fixture_id={fixture_id}")
        return fixture_id
    else:
        log(f"❌ 市场创建失败: {response.text}")
        return None


def get_market_id(fixture_id: str = None):
    """获取市场的 market_id（业务ID，非数据库ID）"""
    log("🔍 查询可用市场...")
    
    # 获取活跃市场列表
    response = requests.get(f"{API_BASE}/markets?status=active")
    
    if response.status_code == 200:
        data = response.json()
        if data.get("success") and data.get("data"):
            markets = data["data"]
            if markets:
                market = markets[0]
                # 注意：后端使用 market_id 而非 id 进行查询！
                market_id = market.get("market_id")  # 业务ID
                db_id = market.get("id")  # 数据库ID
                log(f"✅ 找到市场: market_id={market_id} (db_id={db_id})")
                return market_id
    
    log(f"❌ 未找到可用市场")
    return None


def place_bet(market_id: int, amount: float = 10.0, option: int = 1):
    """下注"""
    log(f"💰 准备下注: market_id={market_id}, amount={amount} KMARK, option={option}")
    
    # 1. 获取签名模板
    message = get_sign_template(market_id, amount, option)
    if not message:
        log("❌ 无法获取签名模板")
        return None
    
    # 2. 签名
    log("🔐 签名交易...")
    signature = sign_message(message)
    log(f"✅ 签名完成: {signature[:20]}...")
    
    # 3. 提交订单
    log("📤 提交下注订单...")
    response = requests.post(
        f"{API_BASE}/orders/address",  # 使用 /orders/address 接口
        json={
            "wallet_address": TEST_WALLET,
            "market_id": market_id,
            "amount": amount,
            "odds": 1.5,
            "odds_ts": int(time.time() * 1000),
            "option": option,
            "signature": signature,
            "order_type": "market",
            "leverage": 1,
            "margin": amount
        }
    )
    
    log(f"📥 响应状态: {response.status_code}")
    
    if response.status_code in [200, 201, 202]:
        data = response.json()
        
        if data.get("success") and data.get("data"):
            order_data = data["data"]
            order_id = order_data.get("order_id") or order_data.get("orderId")
            status = order_data.get("status", "")
            log(f"✅ 下注成功: order_id={order_id}, status={status}")
            return order_id
        else:
            error_msg = data.get("error", {}).get("message", "未知错误")
            log(f"❌ 下注失败: {error_msg}")
            return None
    else:
        log(f"❌ 下注失败: {response.status_code} - {response.text[:200]}")
        return None


def settle_market(market_id: int, winning_option: int = 0):
    """结算市场"""
    log(f"⚖️ 结算市场: market_id={market_id}, winning_option={winning_option}")
    
    # 方法1: 通过 admin API
    response = requests.post(
        f"{ADMIN_API_BASE}/markets/{market_id}/settle",
        json={
            "winning_option": winning_option,
            "home_score": 110,
            "away_score": 105
        }
    )
    
    if response.status_code == 200:
        log(f"✅ 市场结算成功 (admin API)")
        return True
    
    log(f"⚠️ Admin API 结算失败: {response.text}")
    
    # 方法2: 直接更新市场状态
    log("尝试直接更新市场状态...")
    response = requests.post(
        f"{API_BASE}/markets/{market_id}/result",
        json={
            "result": winning_option,
            "home_score": 110,
            "away_score": 105
        }
    )
    
    if response.status_code == 200:
        log(f"✅ 市场结算成功 (result API)")
        return True
    
    log(f"❌ 市场结算失败")
    return False


def check_order_status(order_id: int):
    """检查订单状态"""
    log(f"🔍 检查订单状态: order_id={order_id}")
    
    response = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if response.status_code == 200:
        data = response.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            status = order.get("status", "unknown")
            close_pnl = order.get("close_pnl", 0)
            is_claimed = order.get("is_claimed", False)
            
            log(f"📋 订单状态: status={status}, close_pnl={close_pnl}, is_claimed={is_claimed}")
            return order
    
    log(f"❌ 查询订单失败: {response.text}")
    return None


def claim_reward(order_id: int):
    """领取奖励"""
    log(f"🎁 领取奖励: order_id={order_id}")
    
    response = requests.post(
        f"{API_BASE}/orders/{order_id}/claim",
        json={
            "wallet_address": TEST_WALLET
        }
    )
    
    log(f"📥 领取响应: {response.status_code}")
    
    if response.status_code in [200, 202]:
        data = response.json()
        log(f"📋 响应数据: {json.dumps(data, indent=2, ensure_ascii=False)}")
        
        if data.get("success") and data.get("data"):
            claim_id = data["data"].get("claimId")
            status = data["data"].get("status")
            message = data["data"].get("message", "")
            log(f"✅ 领取请求: claim_id={claim_id}, status={status}, message={message}")
            return claim_id
    
    log(f"❌ 领取失败: {response.text}")
    return None


def check_claim_status(order_id: int):
    """检查领取状态"""
    log(f"🔍 检查领取状态: order_id={order_id}")
    
    response = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
    
    if response.status_code == 200:
        data = response.json()
        if data.get("success") and data.get("data"):
            claim = data["data"]
            status = claim.get("status", "unknown")
            tx_hash = claim.get("txHash")
            error = claim.get("error")
            
            log(f"📋 领取状态: status={status}, txHash={tx_hash}, error={error}")
            return claim
    
    return None


def wait_for_claim(order_id: int, max_wait: int = 120):
    """等待领取完成"""
    log(f"⏳ 等待领取处理 (最多 {max_wait} 秒)...")
    
    start = time.time()
    while time.time() - start < max_wait:
        claim = check_claim_status(order_id)
        
        if claim:
            status = claim.get("status", "")
            if status == "succeeded":
                log(f"🎉 领取成功！交易: {claim.get('txHash')}")
                return True
            elif status == "failed":
                log(f"❌ 领取失败: {claim.get('error')}")
                return False
        
        time.sleep(5)
    
    log(f"⏰ 等待超时")
    return False


def run_full_test():
    """运行完整测试"""
    print("=" * 60)
    print("🧪 KMARK 完整流程测试：下注 → 结算 → 领取")
    print(f"📱 测试钱包: {TEST_WALLET}")
    print("=" * 60)
    print()
    
    # 1. 获取市场
    log("📋 步骤 1: 获取市场")
    market_id = get_market_id()
    
    if not market_id:
        fixture_id = create_test_market()
        if fixture_id:
            time.sleep(3)
            market_id = get_market_id()
    
    if not market_id:
        log("❌ 无法获取市场")
        return False
    
    print()
    
    # 2. 下注
    log("📋 步骤 2: 下注")
    order_id = place_bet(market_id, amount=10.0, option=1)
    
    if not order_id:
        log("❌ 下注失败")
        return False
    
    print()
    
    # 3. 检查订单
    log("📋 步骤 3: 检查订单")
    order = check_order_status(order_id)
    
    print()
    
    # 4. 等待结算
    log("📋 步骤 4: 等待结算")
    log("⚠️ 市场需要手动结算或等待比赛结束")
    log(f"⚠️ 可以通过 admin 后台结算市场 {market_id}")
    
    # 尝试自动结算（可能需要 admin 权限）
    if not settle_market(market_id, winning_option=1):
        log("⚠️ 自动结算失败，请手动操作")
        log(f"⚠️ 订单 ID: {order_id}")
        return False
    
    time.sleep(3)
    
    # 5. 检查订单是否已结算
    order = check_order_status(order_id)
    if not order or order.get("status") != "settled":
        log(f"⚠️ 订单未结算: {order.get('status') if order else 'unknown'}")
        return False
    
    print()
    
    # 6. 领取奖励
    log("📋 步骤 5: 领取奖励")
    
    close_pnl = order.get("close_pnl", 0)
    if close_pnl <= 0:
        log(f"⚠️ 无收益可领取 (close_pnl={close_pnl})")
        return True
    
    claim_id = claim_reward(order_id)
    if not claim_id:
        log("❌ 领取请求失败")
        return False
    
    print()
    
    # 7. 等待链上确认
    log("📋 步骤 6: 等待链上确认")
    success = wait_for_claim(order_id)
    
    print()
    print("=" * 60)
    if success:
        print("🎉 完整流程测试成功！")
    else:
        print("⚠️ 测试完成，请检查日志")
    print("=" * 60)
    
    return success


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1:
        # 测试单个订单领取
        order_id = int(sys.argv[1])
        order = check_order_status(order_id)
        if order and order.get("status") == "settled" and not order.get("is_claimed"):
            if order.get("close_pnl", 0) > 0:
                claim_reward(order_id)
                wait_for_claim(order_id)
    else:
        run_full_test()
