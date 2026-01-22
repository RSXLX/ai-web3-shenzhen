#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
E2E Test: Settle and Claim Flow
Based on test plan implementation_plan.md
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

# =============================================================================
# Helpers
# =============================================================================
def log(step, msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] [{step}] {msg}")

def sign_message(message):
    return TEST_ACCOUNT.sign_message(encode_defunct(text=message)).signature.hex()

# =============================================================================
# Step 1: Environment Check
# =============================================================================
def step1_env_check():
    log("Step1", "=== Environment Check ===")
    
    # 1.1 Backend health
    log("Step1", "Checking backend...")
    try:
        r = requests.get(f"{API_BASE.replace('/api/v1', '')}/health", timeout=5)
        if r.status_code == 200:
            log("Step1", "OK - Backend is running")
        else:
            log("Step1", f"WARN - Health returned {r.status_code}")
    except Exception as e:
        log("Step1", f"FAIL - Backend not reachable: {e}")
        return None, None
    
    # 1.2 Admin login
    log("Step1", f"Admin login: {ADMIN_EMAIL}")
    r = requests.post(f"{API_BASE}/admin/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            token = data["data"].get("token")
            log("Step1", f"OK - Admin token: {token[:20]}...")
        else:
            log("Step1", f"FAIL - Login response: {r.text[:200]}")
            return None, None
    else:
        log("Step1", f"FAIL - Login failed: {r.status_code} - {r.text[:200]}")
        return None, None
    
    # 1.3 Get active markets
    log("Step1", "Getting active markets...")
    r = requests.get(f"{API_BASE}/markets?status=active")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            markets = data["data"]
            if markets:
                market = markets[0]
                market_id = market.get("market_id")
                db_id = market.get("id")
                log("Step1", f"OK - Found market: market_id={market_id} (db_id={db_id})")
                return token, market_id
            else:
                log("Step1", "WARN - No active markets, creating one...")
                # Create a test market
                r2 = requests.post(f"{API_BASE}/sports/live/sim/start", json={
                    "fixture_id": str(int(time.time())),
                    "duration_secs": 300,
                    "tick_ms": 5000
                })
                if r2.status_code == 200:
                    time.sleep(2)
                    r3 = requests.get(f"{API_BASE}/markets?status=active")
                    if r3.status_code == 200:
                        data3 = r3.json()
                        if data3.get("success") and data3.get("data"):
                            market = data3["data"][0]
                            market_id = market.get("market_id")
                            log("Step1", f"OK - Created market: market_id={market_id}")
                            return token, market_id
    
    log("Step1", "FAIL - Could not get/create market")
    return None, None

# =============================================================================
# Step 2: Create Order
# =============================================================================
def step2_create_order(market_id):
    log("Step2", "=== Create Order ===")
    log("Step2", f"Wallet: {TEST_WALLET}")
    log("Step2", f"Market: {market_id}")
    
    # 2.1 Get sign template
    log("Step2", "Getting sign template...")
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id,
        "amount": 10.0,
        "option": 1,
        "wallet_address": TEST_WALLET
    })
    
    if r.status_code != 200:
        log("Step2", f"FAIL - Sign template: {r.text[:200]}")
        return None
    
    data = r.json()
    if not data.get("success"):
        log("Step2", f"FAIL - {data.get('error', {}).get('message')}")
        return None
    
    message = data["data"]["message"]
    log("Step2", "OK - Got sign template")
    
    # 2.2 Sign
    log("Step2", "Signing...")
    signature = sign_message(message)
    log("Step2", f"OK - Signature: {signature[:30]}...")
    
    # 2.3 Submit order
    log("Step2", "Submitting order...")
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
    
    log("Step2", f"Response: {r.status_code}")
    
    if r.status_code in [200, 201, 202]:
        data = r.json()
        if data.get("success") and data.get("data"):
            order_id = data["data"].get("order_id") or data["data"].get("orderId")
            status = data["data"].get("status", "")
            log("Step2", f"OK - Order created: id={order_id}, status={status}")
            return order_id
    
    log("Step2", f"FAIL - {r.text[:300]}")
    return None

# =============================================================================
# Step 3: Check Order Status
# =============================================================================
def step3_check_order(order_id):
    log("Step3", "=== Check Order ===")
    log("Step3", f"Waiting 3s for order processing...")
    time.sleep(3)
    
    r = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            status = order.get("status")
            log("Step3", f"OK - Order status: {status}")
            return order
    
    log("Step3", f"FAIL - {r.text[:200]}")
    return None

# =============================================================================
# Step 4: Settle Market
# =============================================================================
def step4_settle_market(token, market_id, winning_option=1):
    log("Step4", "=== Settle Market ===")
    log("Step4", f"Market: {market_id}, Winning: {winning_option}")
    
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    
    settle_payload = {
        "winning_option": winning_option,
        "home_score": 110,
        "away_score": 105
    }
    
    # Try multiple endpoints
    endpoints = [
        f"{API_BASE}/admin/markets/{market_id}/settle",
        f"{API_BASE}/markets/{market_id}/settle",
    ]
    
    for endpoint in endpoints:
        log("Step4", f"Trying: {endpoint}")
        r = requests.post(endpoint, headers=headers, json=settle_payload)
        log("Step4", f"Response: {r.status_code}")
        
        if r.status_code == 200:
            log("Step4", "OK - Market settled!")
            return True
        elif r.status_code == 404:
            log("Step4", "WARN - Endpoint not found, trying next...")
            continue
        else:
            log("Step4", f"WARN - {r.text[:200]}")
    
    log("Step4", "FAIL - All endpoints failed")
    log("Step4", "ACTION REQUIRED: Please settle market manually via web-admin")
    return False

# =============================================================================
# Step 5: Check Settled Order
# =============================================================================
def step5_check_settled(order_id):
    log("Step5", "=== Check Settled Order ===")
    log("Step5", "Waiting 3s for settlement processing...")
    time.sleep(3)
    
    r = requests.get(f"{API_BASE}/orders/{order_id}")
    
    if r.status_code == 200:
        data = r.json()
        if data.get("success") and data.get("data"):
            order = data["data"]
            status = order.get("status")
            close_pnl = order.get("close_pnl", 0)
            is_claimed = order.get("is_claimed", False)
            
            log("Step5", f"Status: {status}, PnL: {close_pnl}, Claimed: {is_claimed}")
            
            if status != "settled":
                log("Step5", f"WARN - Not settled yet. Current: {status}")
                return None
            
            if is_claimed:
                log("Step5", "WARN - Already claimed")
                return None
            
            if close_pnl <= 0:
                log("Step5", "WARN - No profit (PnL <= 0)")
                return None
            
            log("Step5", f"OK - Ready to claim {close_pnl}")
            return order
    
    log("Step5", f"FAIL - {r.text[:200]}")
    return None

# =============================================================================
# Step 6: Claim Reward
# =============================================================================
def step6_claim(order_id):
    log("Step6", "=== Claim Reward ===")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/claim", json={
        "wallet_address": TEST_WALLET
    })
    
    log("Step6", f"Response: {r.status_code}")
    
    if r.status_code in [200, 202]:
        data = r.json()
        if data.get("success") and data.get("data"):
            claim_id = data["data"].get("claimId")
            status = data["data"].get("status")
            log("Step6", f"OK - Claim submitted: id={claim_id}, status={status}")
            return claim_id
    
    log("Step6", f"FAIL - {r.text[:200]}")
    return None

# =============================================================================
# Step 7: Wait for Chain Confirmation
# =============================================================================
def step7_wait_confirmation(order_id, max_wait=120):
    log("Step7", "=== Wait for Chain Confirmation ===")
    log("Step7", f"Max wait: {max_wait}s")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        
        if r.status_code == 200:
            data = r.json()
            if data.get("success") and data.get("data"):
                claim = data["data"]
                status = claim.get("status")
                tx_hash = claim.get("txHash")
                error = claim.get("error")
                
                log("Step7", f"Status: {status}")
                
                if status == "succeeded":
                    log("Step7", f"OK - Claim succeeded! TX: {tx_hash}")
                    return tx_hash
                elif status == "failed":
                    log("Step7", f"FAIL - {error}")
                    return None
        
        elapsed = int(time.time() - start)
        log("Step7", f"Waiting... ({elapsed}s)")
        time.sleep(5)
    
    log("Step7", "TIMEOUT")
    return None

# =============================================================================
# Main
# =============================================================================
def main():
    print("=" * 60)
    print("E2E Test: Settle and Claim Flow")
    print(f"Wallet: {TEST_WALLET}")
    print("=" * 60)
    
    results = {
        "market_id": None,
        "order_id": None,
        "claim_id": None,
        "tx_hash": None,
    }
    
    # Step 1
    token, market_id = step1_env_check()
    if not token or not market_id:
        print("\n[ABORT] Step 1 failed")
        return results
    results["market_id"] = market_id
    print()
    
    # Step 2
    order_id = step2_create_order(market_id)
    if not order_id:
        print("\n[ABORT] Step 2 failed")
        return results
    results["order_id"] = order_id
    print()
    
    # Step 3
    order = step3_check_order(order_id)
    if not order:
        print("\n[ABORT] Step 3 failed")
        return results
    print()
    
    # Step 4
    if not step4_settle_market(token, market_id, winning_option=1):
        print("\n[WARN] Step 4 failed - need manual settlement")
        print(f"Market ID: {market_id}")
        print(f"Order ID: {order_id}")
        print("Please settle via web-admin and run: python test_e2e_settle_claim.py --continue <order_id>")
        return results
    print()
    
    # Step 5
    order = step5_check_settled(order_id)
    if not order:
        print("\n[ABORT] Step 5 failed")
        return results
    print()
    
    # Step 6
    claim_id = step6_claim(order_id)
    if not claim_id:
        print("\n[ABORT] Step 6 failed")
        return results
    results["claim_id"] = claim_id
    print()
    
    # Step 7
    tx_hash = step7_wait_confirmation(order_id)
    if tx_hash:
        results["tx_hash"] = tx_hash
    print()
    
    # Summary
    print("=" * 60)
    print("TEST RESULTS")
    print("=" * 60)
    for k, v in results.items():
        status = "OK" if v else "FAIL"
        print(f"{k}: {v or '-'} [{status}]")
    
    all_pass = all(results.values())
    print()
    print("OVERALL:", "PASSED" if all_pass else "PARTIAL/FAILED")
    print("=" * 60)
    
    return results


def continue_from_claim(order_id):
    """Continue test from claim step (after manual settlement)"""
    print(f"Continuing from claim for order: {order_id}")
    
    # Step 5
    order = step5_check_settled(order_id)
    if not order:
        print("[ABORT] Order not settled or no profit")
        return
    
    # Step 6
    claim_id = step6_claim(order_id)
    if not claim_id:
        print("[ABORT] Claim failed")
        return
    
    # Step 7
    tx_hash = step7_wait_confirmation(order_id)
    
    print(f"\nResult: tx_hash = {tx_hash}")


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "--continue":
        order_id = int(sys.argv[2])
        continue_from_claim(order_id)
    else:
        main()
