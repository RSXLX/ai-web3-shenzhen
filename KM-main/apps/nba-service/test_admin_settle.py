#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
使用 Admin 账号登录并完成结算测试
"""

import requests
import time
import json
from datetime import datetime

API_BASE = "http://localhost:8080/api/v1"

# Admin 凭据
ADMIN_EMAIL = "admin@kmarket.local"
ADMIN_PASSWORD = "admin123"

# 测试数据
ORDER_ID = 1768978736005  # 上一次测试创建的订单
MARKET_ID = 1768978193    # 市场 ID


def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")


def admin_login():
    """Admin 登录获取 token"""
    log(f"[Login] Admin: {ADMIN_EMAIL}")
    
    r = requests.post(f"{API_BASE}/admin/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    
    log(f"[Response] {r.status_code}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            token = data["data"].get("token")
            log(f"[OK] Token: {token[:20]}...")
            return token
    
    log(f"[FAIL] {r.text[:200]}")
    return None


def settle_market(token, market_id, winning_option=1):
    """使用 admin 权限结算市场"""
    log(f"[Settle] market_id={market_id}, winning={winning_option}")
    
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    
    # 尝试不同的结算端点
    endpoints = [
        f"{API_BASE}/admin/markets/{market_id}/settle",
        f"{API_BASE}/markets/{market_id}/settle",
    ]
    
    for endpoint in endpoints:
        log(f"[Try] {endpoint}")
        r = requests.post(endpoint, headers=headers, json={
            "winning_option": winning_option,
            "home_score": 110,
            "away_score": 105
        })
        
        log(f"[Response] {r.status_code}")
        
        if r.status_code == 200:
            log(f"[OK] Market settled!")
            return True
        elif r.status_code == 404:
            log(f"[WARN] Endpoint not found, trying next...")
            continue
        else:
            log(f"[WARN] {r.text[:200]}")
    
    return False


def check_order(order_id):
    """检查订单状态"""
    log(f"[Check] order_id={order_id}")
    
    r = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            log(f"[Order] status={order.get('status')}, pnl={order.get('close_pnl')}, claimed={order.get('is_claimed')}")
            return order
    
    log(f"[FAIL] {r.text[:200]}")
    return None


def claim_reward(order_id, wallet):
    """领取奖励"""
    log(f"[Claim] order_id={order_id}")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/claim", json={
        "wallet_address": wallet
    })
    
    log(f"[Response] {r.status_code}")
    
    if r.status_code in [200, 202]:
        data = r.json()
        if data.get("success"):
            log(f"[OK] Claim submitted")
            return True
    
    log(f"[FAIL] {r.text[:200]}")
    return False


def wait_for_claim(order_id, max_wait=120):
    """等待领取处理完成"""
    log(f"[Wait] max={max_wait}s...")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        
        if r.status_code == 200:
            data = r.json()
            if data.get("success") and data.get("data"):
                claim = data["data"]
                status = claim.get("status")
                log(f"[Status] {status}")
                
                if status == "succeeded":
                    log(f"[OK] Claim succeeded! tx={claim.get('txHash')}")
                    return True
                elif status == "failed":
                    log(f"[FAIL] {claim.get('error')}")
                    return False
        
        time.sleep(5)
    
    log("[Timeout]")
    return False


def main():
    print("=" * 60)
    print("Admin Settle and Claim Test")
    print("=" * 60)
    
    # 1. Admin 登录
    token = admin_login()
    if not token:
        return
    
    print()
    
    # 2. 结算市场
    success = settle_market(token, MARKET_ID, winning_option=1)
    if not success:
        log("[WARN] Settle failed, checking order anyway...")
    
    time.sleep(3)
    print()
    
    # 3. 检查订单
    order = check_order(ORDER_ID)
    if not order:
        return
    
    if order.get("status") != "settled":
        log(f"[WARN] Not settled: {order.get('status')}")
        return
    
    if order.get("is_claimed"):
        log("[WARN] Already claimed")
        return
    
    if order.get("close_pnl", 0) <= 0:
        log("[WARN] No profit to claim")
        return
    
    print()
    
    # 4. 领取奖励
    wallet = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772"
    if not claim_reward(ORDER_ID, wallet):
        return
    
    print()
    
    # 5. 等待处理
    success = wait_for_claim(ORDER_ID)
    
    print()
    print("=" * 60)
    if success:
        print("TEST PASSED!")
    else:
        print("TEST COMPLETED - Check logs")
    print("=" * 60)


if __name__ == "__main__":
    main()
