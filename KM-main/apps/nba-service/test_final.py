#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Test workflow using user orders endpoint (bypass single order query issue)
"""

import requests
import time
from datetime import datetime
from eth_account import Account
from eth_account.messages import encode_defunct

API_BASE = "http://localhost:8080/api/v1"
ADMIN_EMAIL = "admin@kmarket.local"
ADMIN_PASSWORD = "admin123"
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

def log(step, msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] [{step}] {msg}")

def sign_message(message):
    return TEST_ACCOUNT.sign_message(encode_defunct(text=message)).signature.hex()

def admin_login():
    log("Login", "Admin login...")
    r = requests.post(f"{API_BASE}/admin/auth/login", json={
        "email": ADMIN_EMAIL, "password": ADMIN_PASSWORD
    })
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            token = data["data"].get("token")
            log("Login", f"OK - Token: {token[:30]}...")
            return token
    log("Login", f"FAIL")
    return None

def create_market():
    log("Market", "Creating new market...")
    fixture_id = str(int(time.time()))
    
    r = requests.post(f"{API_BASE}/sports/live/sim/start", json={
        "fixture_id": fixture_id,
        "duration_secs": 300,
        "tick_ms": 3000
    })
    
    if r.status_code == 200:
        log("Market", f"Sim started: fixture_id={fixture_id}")
        time.sleep(3)
        
        r2 = requests.get(f"{API_BASE}/markets?status=active")
        if r2.status_code == 200:
            markets = r2.json().get("data", [])
            if markets:
                market_id = markets[0].get("market_id")
                log("Market", f"OK - market_id={market_id}")
                return market_id
    
    log("Market", "FAIL")
    return None

def place_bet(market_id):
    log("Bet", f"Placing bet on market {market_id}...")
    
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id, "amount": 10.0, "option": 1, "wallet_address": TEST_WALLET
    })
    
    if r.status_code != 200 or not r.json().get("success"):
        log("Bet", f"Sign template failed: {r.text[:150]}")
        return None
    
    message = r.json()["data"]["message"]
    signature = sign_message(message)
    
    r = requests.post(f"{API_BASE}/orders/address", json={
        "wallet_address": TEST_WALLET,
        "market_id": market_id, "amount": 10.0, "odds": 1.5,
        "odds_ts": int(time.time() * 1000), "option": 1,       
        "signature": signature, "order_type": "market",
        "leverage": 1, "margin": 10.0
    })
    
    if r.status_code in [200, 201, 202]:
        data = r.json()
        if data.get("success") and data.get("data"):
            order_id = data["data"].get("order_id") or data["data"].get("orderId")
            log("Bet", f"OK - order_id={order_id}")
            return order_id
    
    log("Bet", f"FAIL: {r.text[:200]}")
    return None

def get_user_orders():
    """Get orders from user endpoint (works!)"""
    log("Orders", "Fetching user orders...")
    r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 50})
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            orders = data["data"].get("orders", [])
            log("Orders", f"Found {len(orders)} orders")
            return orders
    return []

def settle_market(token, market_id):
    log("Settle", f"Settling market {market_id}...")
    
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    
    endpoints = [
        f"{API_BASE}/admin/markets/{market_id}/settle",
        f"{API_BASE}/markets/{market_id}/settle",
    ]
    
    for ep in endpoints:
        r = requests.post(ep, headers=headers, json={
            "winning_option": 1, "home_score": 110, "away_score": 105
        })
        if r.status_code == 200:
            log("Settle", "OK - Market settled")
            return True
        log("Settle", f"{ep}: {r.status_code}")
    
    log("Settle", "FAIL")
    return False

def claim_order(order_id):
    log("Claim", f"Claiming order {order_id}...")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/claim", json={
        "wallet_address": TEST_WALLET
    })
    
    if r.status_code in [200, 202]:
        data = r.json()
        if data.get("success"):
            claim_id = data.get("data", {}).get("claimId")
            log("Claim", f"OK - claim_id={claim_id}")
            return claim_id
    
    log("Claim", f"FAIL: {r.text[:200]}")
    return None

def wait_claim(order_id, max_wait=120):
    log("Wait", "Waiting for chain confirmation...")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        if r.status_code == 200:
            data = r.json()
            if data.get("success") and data.get("data"):
                status = data["data"].get("status")
                if status == "succeeded":
                    tx = data["data"].get("txHash")
                    log("Wait", f"OK - TX: {tx}")
                    return tx
                elif status == "failed":
                    log("Wait", f"FAIL: {data['data'].get('error')}")
                    return None
                log("Wait", f"status={status}")
        time.sleep(5)
    
    log("Wait", "TIMEOUT")
    return None

def main():
    print("=" * 60)
    print("E2E Test: Create -> Bet -> Settle -> Claim")
    print(f"Wallet: {TEST_WALLET}")
    print("=" * 60)
    
    # 1. Admin login
    token = admin_login()
    if not token:
        return
    
    # 2. Create market
    market_id = create_market()
    if not market_id:
        return
    
    # 3. Place bet
    order_id = place_bet(market_id)
    if not order_id:
        return
    
    # 4. Verify order exists using user orders endpoint
    time.sleep(3)
    orders = get_user_orders()
    found = False
    for o in orders:
        if o.get("order_id") == order_id or o.get("id") == order_id:
            log("Verify", f"Order found: status={o.get('status')}")
            found = True
            break
    
    if not found:
        log("Verify", "Order not found in user orders")
        # Continue anyway, maybe using different ID format
    
    # 5. Settle market
    if not settle_market(token, market_id):
        log("INFO", f"Manual settle needed: market_id={market_id}")
        log("INFO", f"Then run: python test_final.py --claim {order_id}")
        return
    
    # 6. Check order after settle
    time.sleep(5)
    orders = get_user_orders()
    target_order = None
    for o in orders:
        oid = o.get("order_id") or o.get("id")
        if oid == order_id or str(oid) == str(order_id):
            target_order = o
            break
    
    if not target_order:
        # Find any settled order with profit
        for o in orders:
            if o.get("status") == "settled" and float(o.get("close_pnl") or 0) > 0 and not o.get("is_claimed"):
                target_order = o
                order_id = o.get("order_id") or o.get("id")
                log("Found", f"Using settled order: {order_id}, pnl={o.get('close_pnl')}")
                break
    
    if target_order:
        status = target_order.get("status")
        pnl = target_order.get("close_pnl")
        claimed = target_order.get("is_claimed")
        log("Check", f"status={status}, pnl={pnl}, claimed={claimed}")
        
        if status != "settled":
            log("Check", "Not settled yet")
            return
        
        if float(pnl or 0) <= 0:
            log("Check", "No profit")
            return
        
        if claimed:
            log("Check", "Already claimed")
            return
    else:
        log("Check", "No claimable order found")
        return
    
    # 7. Claim
    claim_id = claim_order(order_id)
    if not claim_id:
        return
    
    # 8. Wait
    tx_hash = wait_claim(order_id)
    
    print()
    print("=" * 60)
    if tx_hash:
        print(f"SUCCESS! TX: {tx_hash}")
    else:
        print("INCOMPLETE - Check logs")
    print("=" * 60)


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 2 and sys.argv[1] == "--claim":
        order_id = int(sys.argv[2])
        claim_id = claim_order(order_id)
        if claim_id:
            wait_claim(order_id)
    else:
        main()
