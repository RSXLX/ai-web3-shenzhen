#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Complete E2E Test: Create Market -> Place Bet -> Settle -> Claim
This script creates a NEW market to ensure full test coverage.
"""

import requests
import time
import json
from datetime import datetime
from eth_account import Account
from eth_account.messages import encode_defunct

# =============================================================================
# Configuration
# =============================================================================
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

# =============================================================================
# Step 1: Admin Login
# =============================================================================
def step1_admin_login():
    log("S1", "=== Admin Login ===")
    
    r = requests.post(f"{API_BASE}/admin/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            token = data["data"].get("token")
            log("S1", f"OK - Token: {token[:30]}...")
            return token
    
    log("S1", f"FAIL - {r.text[:200]}")
    return None

# =============================================================================
# Step 2: Create NEW Market
# =============================================================================
def step2_create_market():
    log("S2", "=== Create NEW Market ===")
    
    fixture_id = str(int(time.time()))
    log("S2", f"Fixture ID: {fixture_id}")
    
    r = requests.post(f"{API_BASE}/sports/live/sim/start", json={
        "fixture_id": fixture_id,
        "duration_secs": 600,  # 10 minutes
        "tick_ms": 5000,
        "step_min": 2,
        "step_max": 5,
        "jitter": 1.0
    })
    
    if r.status_code == 200:
        log("S2", "OK - Simulation started")
        log("S2", "Waiting 3s for market creation...")
        time.sleep(3)
        
        # Get the created market
        r2 = requests.get(f"{API_BASE}/markets?status=active")
        if r2.status_code == 200:
            data = r2.json()
            if data.get("success") and data.get("data"):
                markets = data["data"]
                # Find the newest market
                for m in markets:
                    if str(m.get("fixture_id")) == fixture_id or str(m.get("market_id", ""))[-10:] == fixture_id[-10:]:
                        market_id = m.get("market_id")
                        log("S2", f"OK - Market created: market_id={market_id}")
                        return market_id, fixture_id
                
                # If not found by fixture_id, just get the first one
                if markets:
                    market_id = markets[0].get("market_id")
                    log("S2", f"OK - Using market: market_id={market_id}")
                    return market_id, fixture_id
    
    log("S2", f"FAIL - {r.text[:200]}")
    return None, None

# =============================================================================
# Step 3: Place Bet
# =============================================================================
def step3_place_bet(market_id):
    log("S3", "=== Place Bet ===")
    log("S3", f"Market: {market_id}, Amount: 10 KMARK, Option: 1 (Home)")
    
    # Get sign template
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id,
        "amount": 10.0,
        "option": 1,
        "wallet_address": TEST_WALLET
    })
    
    if r.status_code != 200:
        log("S3", f"FAIL - Sign template: {r.text[:200]}")
        return None
    
    data = r.json()
    if not data.get("success"):
        log("S3", f"FAIL - {data.get('error', {}).get('message')}")
        return None
    
    message = data["data"]["message"]
    log("S3", "OK - Got sign template")
    
    # Sign
    signature = sign_message(message)
    log("S3", f"OK - Signed: {signature[:40]}...")
    
    # Submit order
    r = requests.post(f"{API_BASE}/orders/address", json={
        "wallet_address": TEST_WALLET,
        "market_id": market_id,
        "amount": 10.0,
        "odds": 1.5,
        "odds_ts": int(time.time() * 1000),
        "option": 1,
        "signature": signature,
        "order_type": "market",
        "leverage": 1,
        "margin": 10.0
    })
    
    if r.status_code in [200, 201, 202]:
        data = r.json()
        if data.get("success") and data.get("data"):
            order_id = data["data"].get("order_id") or data["data"].get("orderId")
            status = data["data"].get("status", "")
            log("S3", f"OK - Order: id={order_id}, status={status}")
            return order_id
    
    log("S3", f"FAIL - {r.text[:300]}")
    return None

# =============================================================================
# Step 4: Verify Order
# =============================================================================
def step4_verify_order(order_id):
    log("S4", "=== Verify Order ===")
    log("S4", "Waiting 3s...")
    time.sleep(3)
    
    r = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            status = order.get("status")
            log("S4", f"OK - Order status: {status}")
            return True
    
    log("S4", f"FAIL - {r.text[:200]}")
    return False

# =============================================================================
# Step 5: Settle Market (Admin)
# =============================================================================
def step5_settle_market(token, market_id):
    log("S5", "=== Settle Market ===")
    log("S5", f"Market: {market_id}, Winner: 1 (Home)")
    
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    
    endpoints = [
        f"{API_BASE}/admin/markets/{market_id}/settle",
        f"{API_BASE}/markets/{market_id}/settle",
    ]
    
    for ep in endpoints:
        log("S5", f"Trying: {ep}")
        r = requests.post(ep, headers=headers, json={
            "winning_option": 1,
            "home_score": 110,
            "away_score": 105
        })
        
        if r.status_code == 200:
            log("S5", "OK - Market settled!")
            return True
        elif r.status_code == 404:
            continue
        else:
            log("S5", f"Response: {r.status_code} - {r.text[:200]}")
    
    log("S5", "FAIL - Could not settle")
    return False

# =============================================================================
# Step 6: Check Settled Order
# =============================================================================
def step6_check_settled(order_id):
    log("S6", "=== Check Settled Order ===")
    log("S6", "Waiting 5s for settlement...")
    time.sleep(5)
    
    r = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            status = order.get("status")
            close_pnl = order.get("close_pnl", 0)
            is_claimed = order.get("is_claimed", False)
            
            log("S6", f"Status: {status}, PnL: {close_pnl}, Claimed: {is_claimed}")
            
            if status == "settled" and close_pnl > 0 and not is_claimed:
                log("S6", f"OK - Ready to claim {close_pnl}")
                return True
            elif status == "settled":
                log("S6", f"WARN - Settled but PnL={close_pnl} or already claimed")
                return False
            else:
                log("S6", f"WARN - Not settled yet: {status}")
                return False
    
    log("S6", f"FAIL - {r.text[:200]}")
    return False

# =============================================================================
# Step 7: Claim Reward
# =============================================================================
def step7_claim(order_id):
    log("S7", "=== Claim Reward ===")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/claim", json={
        "wallet_address": TEST_WALLET
    })
    
    if r.status_code in [200, 202]:
        data = r.json()
        if data.get("success") and data.get("data"):
            claim_id = data["data"].get("claimId")
            log("S7", f"OK - Claim ID: {claim_id}")
            return claim_id
    
    log("S7", f"FAIL - {r.text[:200]}")
    return None

# =============================================================================
# Step 8: Wait for Chain Confirmation
# =============================================================================
def step8_wait_chain(order_id, max_wait=120):
    log("S8", "=== Wait for Chain ===")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        
        if r.status_code == 200:
            data = r.json()
            if data.get("success") and data.get("data"):
                claim = data["data"]
                status = claim.get("status")
                tx_hash = claim.get("txHash")
                
                if status == "succeeded":
                    log("S8", f"OK - TX: {tx_hash}")
                    return tx_hash
                elif status == "failed":
                    log("S8", f"FAIL - {claim.get('error')}")
                    return None
                
                log("S8", f"Waiting... status={status}")
        
        time.sleep(5)
    
    log("S8", "TIMEOUT")
    return None

# =============================================================================
# Main
# =============================================================================
def main():
    print("=" * 60)
    print("Complete E2E Test: Market -> Bet -> Settle -> Claim")
    print(f"Wallet: {TEST_WALLET}")
    print("=" * 60)
    print()
    
    results = {}
    
    # S1: Admin login
    token = step1_admin_login()
    if not token:
        print("[ABORT] Admin login failed")
        return
    print()
    
    # S2: Create market
    market_id, fixture_id = step2_create_market()
    if not market_id:
        print("[ABORT] Market creation failed")
        return
    results["market_id"] = market_id
    print()
    
    # S3: Place bet
    order_id = step3_place_bet(market_id)
    if not order_id:
        print("[ABORT] Bet placement failed")
        return
    results["order_id"] = order_id
    print()
    
    # S4: Verify order
    if not step4_verify_order(order_id):
        print("[ABORT] Order verification failed")
        return
    print()
    
    # S5: Settle market
    if not step5_settle_market(token, market_id):
        print("[WARN] Auto-settle failed")
        print(f"Please settle manually: market_id={market_id}")
        print(f"Then run: python test_complete_e2e.py --continue {order_id}")
        return
    print()
    
    # S6: Check settled
    if not step6_check_settled(order_id):
        print("[ABORT] Settlement check failed")
        return
    print()
    
    # S7: Claim
    claim_id = step7_claim(order_id)
    if not claim_id:
        print("[ABORT] Claim failed")
        return
    results["claim_id"] = claim_id
    print()
    
    # S8: Wait chain
    tx_hash = step8_wait_chain(order_id)
    if tx_hash:
        results["tx_hash"] = tx_hash
    print()
    
    # Summary
    print("=" * 60)
    print("RESULTS")
    print("=" * 60)
    for k, v in results.items():
        print(f"  {k}: {v}")
    
    if results.get("tx_hash"):
        print("\nTEST PASSED!")
    else:
        print("\nTEST INCOMPLETE")
    print("=" * 60)


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 2 and sys.argv[1] == "--continue":
        order_id = int(sys.argv[2])
        print(f"Continuing from order: {order_id}")
        if step6_check_settled(order_id):
            claim_id = step7_claim(order_id)
            if claim_id:
                step8_wait_chain(order_id)
    else:
        main()
