#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Complete E2E Test: Market Claiming Flow
========================================
This script tests the complete flow:
1. Create Market (simulation)
2. Check & Approve KMARK (if needed)
3. Place Bet
4. Admin Settle Market
5. User Claim Reward
6. Wait for Chain Confirmation

Usage:
  python test_e2e_complete.py              # Run full test
  python test_e2e_complete.py --approve    # Run approve first, then test
  python test_e2e_complete.py --claim ID   # Continue from claim step
"""

import requests
import time
from datetime import datetime
from web3 import Web3
from eth_account import Account
from eth_account.messages import encode_defunct

# =============================================================================
# Configuration
# =============================================================================
API_BASE = "http://localhost:8080/api/v1"
RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
CHAIN_ID = 97

# Contracts
KMARK_CONTRACT = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"
# IMPORTANT: The spender is the Admin wallet that calls transferFrom, NOT the platform contract!
# Admin wallet is derived from ADMIN_PRIVATE_KEY in backend/.env
ADMIN_WALLET = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

# Admin
ADMIN_EMAIL = "admin@kmarket.local"
ADMIN_PASSWORD = "admin123"

# Test Account
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

# ERC20 ABI
ERC20_ABI = [
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}], "name": "balanceOf", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}, {"name": "_spender", "type": "address"}], "name": "allowance", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
    {"constant": False, "inputs": [{"name": "_spender", "type": "address"}, {"name": "_value", "type": "uint256"}], "name": "approve", "outputs": [{"name": "", "type": "bool"}], "type": "function"},
]

# =============================================================================
# Helpers
# =============================================================================
def log(step, msg, level="INFO"):
    ts = datetime.now().strftime("%H:%M:%S")
    prefix = {"INFO": " ", "OK": "+", "FAIL": "!", "WARN": "?"}[level]
    print(f"[{ts}] [{prefix}] [{step}] {msg}")

def sign_message(message):
    return TEST_ACCOUNT.sign_message(encode_defunct(text=message)).signature.hex()

# =============================================================================
# Step 1: Admin Login
# =============================================================================
def step1_admin_login():
    log("S1-Login", "Admin authentication...")
    r = requests.post(f"{API_BASE}/admin/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    if r.status_code == 200 and r.json().get("success"):
        token = r.json()["data"]["token"]
        log("S1-Login", f"Token acquired", "OK")
        return token
    log("S1-Login", f"Failed: {r.text[:100]}", "FAIL")
    return None

# =============================================================================
# Step 2: Check & Approve KMARK
# =============================================================================
def step2_check_approve():
    log("S2-Approve", "Checking KMARK balance and allowance...")
    
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    contract = w3.eth.contract(address=Web3.to_checksum_address(KMARK_CONTRACT), abi=ERC20_ABI)
    wallet = Web3.to_checksum_address(TEST_WALLET)
    platform = Web3.to_checksum_address(ADMIN_WALLET)
    
    balance = contract.functions.balanceOf(wallet).call() / 1e18
    allowance = contract.functions.allowance(wallet, platform).call() / 1e18
    
    log("S2-Approve", f"Balance: {balance:.4f} KMARK, Allowance: {allowance:.4f}")
    
    if balance < 10:
        log("S2-Approve", f"Insufficient balance: {balance:.4f} < 10", "FAIL")
        return False
    
    if allowance < 10:
        log("S2-Approve", "Allowance insufficient, approving...", "WARN")
        return do_approve(w3, contract)
    
    log("S2-Approve", "Balance and allowance OK", "OK")
    return True

def do_approve(w3, contract):
    log("S2-Approve", "Sending approve transaction...")
    
    platform = Web3.to_checksum_address(ADMIN_WALLET)
    max_amount = 2**256 - 1
    
    nonce = w3.eth.get_transaction_count(TEST_WALLET)
    tx = contract.functions.approve(platform, max_amount).build_transaction({
        'chainId': CHAIN_ID,
        'gas': 100000,
        'gasPrice': w3.eth.gas_price,
        'nonce': nonce,
    })
    
    signed = w3.eth.account.sign_transaction(tx, TEST_PRIVATE_KEY)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    log("S2-Approve", f"TX: {tx_hash.hex()}")
    
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt.status == 1:
        log("S2-Approve", "Approval confirmed", "OK")
        return True
    log("S2-Approve", "Approval failed", "FAIL")
    return False

# =============================================================================
# Step 3: Create Market
# =============================================================================
def step3_create_market():
    log("S3-Market", "Creating simulation market...")
    
    fixture_id = str(int(time.time()))
    r = requests.post(f"{API_BASE}/sports/live/sim/start", json={
        "fixture_id": fixture_id,
        "duration_secs": 600,
        "tick_ms": 3000
    })
    
    if r.status_code == 200:
        log("S3-Market", f"Sim started: fixture_id={fixture_id}")
        time.sleep(3)
        
        r2 = requests.get(f"{API_BASE}/markets?status=active")
        if r2.status_code == 200 and r2.json().get("data"):
            markets = r2.json()["data"]
            if markets:
                market = markets[0]
                market_id = market.get("market_id")
                db_id = market.get("id")  # Database ID for settlement
                log("S3-Market", f"market_id={market_id}, db_id={db_id}", "OK")
                return market_id, db_id
    
    log("S3-Market", f"Failed: {r.text[:100]}", "FAIL")
    return None, None

# =============================================================================
# Step 4: Place Bet
# =============================================================================
def step4_place_bet(market_id):
    log("S4-Bet", f"Placing bet on market {market_id}...")
    
    # Get sign template
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id, "amount": 10.0, "option": 1, "wallet_address": TEST_WALLET
    })
    if r.status_code != 200 or not r.json().get("success"):
        log("S4-Bet", f"Sign template failed: {r.text[:100]}", "FAIL")
        return None
    
    message = r.json()["data"]["message"]
    signature = sign_message(message)
    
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
    
    if r.status_code in [200, 201, 202] and r.json().get("success"):
        order_id = r.json()["data"].get("order_id") or r.json()["data"].get("orderId")
        log("S4-Bet", f"order_id={order_id}", "OK")
        return order_id
    
    log("S4-Bet", f"Failed: {r.text[:150]}", "FAIL")
    return None

# =============================================================================
# Step 5: Verify Order Status
# =============================================================================
def step5_verify_order(order_id):
    log("S5-Verify", "Checking order status...")
    time.sleep(5)  # Wait for processing
    
    # Use user orders endpoint (more reliable)
    r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 50})
    if r.status_code == 200 and r.json().get("success"):
        orders = r.json()["data"].get("orders", [])
        for o in orders:
            oid = o.get("order_id") or o.get("id")
            if str(oid) == str(order_id):
                status = o.get("status")
                log("S5-Verify", f"Order status: {status}")
                if status == "Cancelled":
                    log("S5-Verify", "Order was cancelled (likely transferFrom failed)", "FAIL")
                    return None
                return o
    
    log("S5-Verify", "Order not found", "FAIL")
    return None

# =============================================================================
# Step 6: Settle Market
# =============================================================================
def step6_settle_market(token, db_id):
    log("S6-Settle", f"Settling market db_id={db_id} (winner=home)...")
    
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    
    # Admin settle endpoint uses database ID, not market_id
    r = requests.post(f"{API_BASE}/admin/markets/{db_id}/settle", headers=headers, json={
        "winning_option": 0,  # 0=Home wins
        "home_score": 110,
        "away_score": 105
    })
    
    if r.status_code == 200:
        log("S6-Settle", "Market settled", "OK")
        return True
    
    log("S6-Settle", f"Failed: {r.text[:150]}", "FAIL")
    return False

# =============================================================================
# Step 7: Check Settled Order
# =============================================================================
def step7_check_settled(order_id, max_retries=5):
    log("S7-Check", "Checking order after settlement...")
    
    for attempt in range(max_retries):
        time.sleep(3)  # Wait between retries
        
        r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 50})
        if r.status_code == 200 and r.json().get("success"):
            orders = r.json()["data"].get("orders", [])
            for o in orders:
                oid = o.get("order_id") or o.get("id")
                if str(oid) == str(order_id):
                    status = (o.get("status") or "").lower()  # Case-insensitive
                    pnl = o.get("close_pnl")
                    claimed = o.get("is_claimed")
                    log("S7-Check", f"[{attempt+1}/{max_retries}] status={status}, pnl={pnl}, claimed={claimed}")
                    
                    if status == "settled":
                        if claimed:
                            log("S7-Check", "Already claimed", "WARN")
                            return None
                        if not pnl or float(pnl) <= 0:
                            log("S7-Check", "No profit to claim (loss or draw)", "WARN")
                            return o  # Return for verification
                        log("S7-Check", f"Ready to claim {pnl}", "OK")
                        return o
                    elif status in ["placed", "pending"]:
                        log("S7-Check", f"Not settled yet, retrying...", "WARN")
                        break  # Continue retry
    
    log("S7-Check", "Max retries reached", "FAIL")
    return None


# =============================================================================
# Step 8: Claim Reward
# =============================================================================
def step8_claim_reward(order_id):
    log("S8-Claim", f"Claiming order {order_id}...")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/claim", json={"wallet_address": TEST_WALLET})
    
    if r.status_code in [200, 202] and r.json().get("success"):
        claim_id = r.json()["data"].get("claimId")
        log("S8-Claim", f"claim_id={claim_id}", "OK")
        return claim_id
    
    log("S8-Claim", f"Failed: {r.text[:100]}", "FAIL")
    return None

# =============================================================================
# Step 9: Wait for Chain Confirmation
# =============================================================================
def step9_wait_chain(order_id, max_wait=120):
    log("S9-Chain", f"Waiting for chain confirmation (max {max_wait}s)...")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        if r.status_code == 200 and r.json().get("success"):
            data = r.json()["data"]
            status = data.get("status")
            
            if status == "succeeded":
                tx_hash = data.get("txHash")
                log("S9-Chain", f"TX: {tx_hash}", "OK")
                return tx_hash
            elif status == "failed":
                log("S9-Chain", f"Failed: {data.get('error')}", "FAIL")
                return None
            
            log("S9-Chain", f"status={status}, waiting...")
        time.sleep(5)
    
    log("S9-Chain", "Timeout", "FAIL")
    return None

# =============================================================================
# Main
# =============================================================================
def run_full_test():
    print("=" * 70)
    print("  E2E Test: Create Market -> Bet -> Settle -> Claim")
    print(f"  Wallet: {TEST_WALLET}")
    print("=" * 70)
    print()
    
    results = {}
    
    # S1: Admin login
    token = step1_admin_login()
    if not token: return results
    print()
    
    # S2: Check & Approve
    if not step2_check_approve(): return results
    print()
    
    # S3: Create market
    market_id, db_id = step3_create_market()
    if not market_id: return results
    results["market_id"] = market_id
    results["db_id"] = db_id
    print()
    
    # S4: Place bet
    order_id = step4_place_bet(market_id)
    if not order_id: return results
    results["order_id"] = order_id
    print()
    
    # S5: Verify order
    order = step5_verify_order(order_id)
    if not order: return results
    print()
    
    # S6: Settle market (use db_id, not market_id)
    if not step6_settle_market(token, db_id): return results
    print()
    
    # S7: Check settled
    order = step7_check_settled(order_id)
    if not order: return results
    
    # Extract db_id from order for claim (API expects database ID, not snowflake)
    order_db_id = order.get("id")  # Database ID
    if not order_db_id:
        log("Main", "Could not find order database ID", "FAIL")
        return results
    results["order_db_id"] = order_db_id
    print()
    
    # S8: Claim (use db_id)
    claim_id = step8_claim_reward(order_db_id)
    if not claim_id: return results
    results["claim_id"] = claim_id
    print()
    
    # S9: Wait chain
    tx_hash = step9_wait_chain(order_id)
    if tx_hash:
        results["tx_hash"] = tx_hash
    print()
    
    # Summary
    print("=" * 70)
    print("  RESULTS")
    print("=" * 70)
    for k, v in results.items():
        print(f"  {k}: {v}")
    print()
    if results.get("tx_hash"):
        print("  >>> TEST PASSED! <<<")
    else:
        print("  >>> TEST INCOMPLETE <<<")
    print("=" * 70)
    
    return results


if __name__ == "__main__":
    import sys
    
    if "--approve" in sys.argv:
        step2_check_approve()
    elif "--claim" in sys.argv and len(sys.argv) > 2:
        order_id = int(sys.argv[sys.argv.index("--claim") + 1])
        order = step7_check_settled(order_id)
        if order:
            claim_id = step8_claim_reward(order_id)
            if claim_id:
                step9_wait_chain(order_id)
    else:
        run_full_test()
