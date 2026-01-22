#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Complete E2E Test: Market Claiming Flow (Fixed Version)
=========================================================
Tests the complete flow after error handling fixes:
1. Create Market (simulation)
2. Check & Approve KMARK (to Admin wallet, not platform contract!)
3. Place Bet
4. Verify Order Status (not Cancelled)
5. Admin Settle Market
6. User Claim Reward
7. Wait for Chain Confirmation

Usage:
  python test_e2e_fixed.py              # Run full test
  python test_e2e_fixed.py --check      # Just check balance/allowance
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

# IMPORTANT: The spender is the Admin wallet that calls transferFrom!
# This is derived from ADMIN_PRIVATE_KEY in backend/.env
ADMIN_WALLET = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

# Admin Credentials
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
        log("S1-Login", "Token acquired", "OK")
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
    admin = Web3.to_checksum_address(ADMIN_WALLET)
    
    balance = contract.functions.balanceOf(wallet).call() / 1e18
    allowance = contract.functions.allowance(wallet, admin).call() / 1e18
    
    log("S2-Approve", f"Balance: {balance:.4f} KMARK")
    log("S2-Approve", f"Allowance for Admin: {allowance:.4f}")
    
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
    
    admin = Web3.to_checksum_address(ADMIN_WALLET)
    max_amount = 2**256 - 1
    
    nonce = w3.eth.get_transaction_count(TEST_WALLET)
    tx = contract.functions.approve(admin, max_amount).build_transaction({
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
                # Find the market we just created (by title or just take the first active one)
                # Since we just created it, it should be the latest start_time, which list_markets sorts by DESC.
                target_market = markets[0]
                market_id = target_market.get("market_id")
                db_id = target_market.get("id")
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
    # option: 1 = 主队(Home), 2 = 客队(Away) - 后端 API 规范
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id, "amount": 10.0, "option": 1, "wallet_address": TEST_WALLET
    })
    if r.status_code != 200 or not r.json().get("success"):
        log("S4-Bet", f"Sign template failed: {r.text[:100]}", "FAIL")
        return None
    
    message = r.json()["data"]["message"]
    signature = sign_message(message)
    
    # Submit order
    # option: 1 = 主队(Home), 2 = 客队(Away) - 后端 API 规范
    r = requests.post(f"{API_BASE}/orders/address", json={
        "wallet_address": TEST_WALLET,
        "market_id": market_id,
        "amount": 10.0,
        "odds": 2.0,
        "odds_ts": int(time.time() * 1000),
        "option": 1,  # 1=主队(Home), 2=客队(Away)
        "signature": signature,
        "order_type": "market",
        "leverage": 1,
        "margin": 10.0
    })
    
    if r.status_code in [200, 201, 202]:
        data = r.json()
        if data.get("success"):
            # 返回 (db_id, order_id)
            # API 返回: {"data": {"order_id": ...}, ...}
            # 但实际上我们需要从创建时的响应或后续查询获取 DB ID
            # 暂时只能拿到 order_id，我们需要查询 DB ID 或者假设 API 返回了它
            # 检查响应数据：
            # Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
            #    "order_id": order.order_id,
            #    "status": "pending_submission", ...
            # }))))
            # 后端只返回了 order_id。我们需要通过 order_id 查询 DB ID。
            order_id = data["data"].get("orderId") or data["data"].get("order_id")
            log("S4-Bet", f"order_id={order_id}", "OK")
            return order_id
        else:
            log("S4-Bet", f"Error: {data.get('error', 'Unknown')}", "FAIL")
            return None
    
    log("S4-Bet", f"Failed: {r.status_code} {r.text[:100]}", "FAIL")
    return None

# =============================================================================
# Step 5: Cash Out (Optional Test)
# =============================================================================
def step5_cash_out(order_id):
    log("S5-CashOut", f"Testing Cash Out for order {order_id}...")
    
    # 1. Get Quote
    r = requests.get(f"{API_BASE}/orders/{order_id}/cash-out-quote", params={"wallet_address": TEST_WALLET})
    if r.status_code != 200 or not r.json().get("success"):
        log("S5-CashOut", f"Quote failed: {r.text[:100]}", "WARN")
        return False

    data = r.json()["data"]
    cash_out_value = data["cash_out_value"]
    log("S5-CashOut", f"Quote received: value={cash_out_value}, profit={data['profit']}")
    
    # NOTE: We don't execute cash out here to allow the main flow (Settle -> Claim) to proceed.
    # If we cash out now, the order status becomes 'settled' (cashed_out) and we can't test market settlement.
    # This step just verifies the quote API works.
    return True

# =============================================================================
# Step 6: Verify Order Status
# =============================================================================
def step6_verify_order(order_id, max_wait=60):
    log("S6-Verify", "Checking order status...")
    
    start = time.time()
    while time.time() - start < max_wait:
        time.sleep(5)
        
        r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 10})
        if r.status_code == 200 and r.json().get("success"):
            orders = r.json()["data"].get("orders", [])
            for o in orders:
                oid = o.get("order_id") or o.get("id")
                if str(oid) == str(order_id):
                    status = o.get("status")
                    onchain = o.get("onchain_status")
                    error = o.get("error_msg")
                    
                    log("S6-Verify", f"status={status}, onchain={onchain}")
                    
                    if status == "Cancelled":
                        log("S6-Verify", f"Order cancelled! Error: {error}", "FAIL")
                        return None
                    
                    if onchain == "CONFIRMED":
                        log("S6-Verify", "Order confirmed on-chain", "OK")
                        return o
                    
                    log("S6-Verify", "Waiting for confirmation...")
        
    log("S6-Verify", "Timeout waiting for order", "FAIL")
    return None

# =============================================================================
# Step 7: Settle Market
# =============================================================================
def step7_settle_market(token, market_id):
    log("S7-Settle", f"Settling market {market_id} (winner=home)...")
    
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    
    # winning_option: 0 = 主队赢, 1 = 客队赢
    # 用户下注 option=1（主队），所以设置 winning_option=0 让用户获胜
    r = requests.post(f"{API_BASE}/admin/markets/{market_id}/settle", headers=headers, json={
        "winning_option": 0, "home_score": 110, "away_score": 105
    })
    
    if r.status_code == 200:
        log("S7-Settle", "Market settled", "OK")
        return True
    
    log("S7-Settle", f"Failed: {r.text[:100]}", "FAIL")
    return False

# =============================================================================
# Step 8: Check Settled Order (Auto-Settle Verification)
# =============================================================================
def step8_check_settled(order_id, max_wait=30):
    log("S8-Check", "Verifying Auto-Settle (DB status update)...")
    
    start = time.time()
    while time.time() - start < max_wait:
        time.sleep(5)
        
        r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 10})
        if r.status_code == 200 and r.json().get("success"):
            orders = r.json()["data"].get("orders", [])
            for o in orders:
                oid = o.get("order_id") or o.get("id")
                if str(oid) == str(order_id):
                    status = o.get("status")
                    pnl = o.get("close_pnl")
                    claimed = o.get("is_claimed")
                    
                    log("S8-Check", f"status={status}, pnl={pnl}, claimed={claimed}")
                    
                    # Auto-Settle mechanism:
                    # Backend update_order_status via settle_orders_by_market sets status='settled'
                    # and calculates close_pnl.
                    # pnl > 0 表示盈利，pnl < 0 表示亏损（输了）
                    if status and status.lower() == "settled" and pnl is not None:
                        log("S8-Check", f"Auto-Settle verified: Order settled, pnl={pnl}", "OK")
                        return o
        
        log("S8-Check", "Waiting for settlement update...")
    
    log("S8-Check", "Timeout", "FAIL")
    return None

# =============================================================================
# Step 9: Claim Reward
# =============================================================================
def step9_claim_reward(db_id):
    log("S9-Claim", f"Claiming order (db_id={db_id})...")
    
    # URL 路径中的 ID 是数据库主键 ID
    r = requests.post(f"{API_BASE}/orders/{db_id}/claim", json={"wallet_address": TEST_WALLET})
    
    if r.status_code in [200, 202] and r.json().get("success"):
        claim_id = r.json()["data"].get("claimId")
        log("S9-Claim", f"claim_id={claim_id}", "OK")
        return claim_id
    
    log("S9-Claim", f"Failed: {r.text[:100]}", "FAIL")
    return None

# =============================================================================
# Step 10: Wait for Chain Confirmation
# =============================================================================
def step10_wait_chain(order_id, max_wait=120):
    log("S10-Chain", f"Waiting for chain confirmation (max {max_wait}s)...")
    
    start = time.time()
    while time.time() - start < max_wait:
        r = requests.get(f"{API_BASE}/orders/{order_id}/claim-status")
        if r.status_code == 200 and r.json().get("success"):
            data = r.json()["data"]
            status = data.get("status")
            
            if status == "succeeded":
                tx_hash = data.get("txHash")
                log("S10-Chain", f"TX: {tx_hash}", "OK")
                return tx_hash
            elif status == "failed":
                log("S10-Chain", f"Failed: {data.get('error')}", "FAIL")
                return None
            
            log("S10-Chain", f"status={status}, waiting...")
        time.sleep(5)
    
    log("S10-Chain", "Timeout", "FAIL")
    return None

# =============================================================================
# Main
# =============================================================================
def run_full_test():
    print("=" * 70)
    print("  E2E Test: Create -> Bet -> CashOut(Check) -> Settle -> Claim")
    print(f"  Wallet: {TEST_WALLET}")
    print(f"  Admin (spender): {ADMIN_WALLET}")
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
    
    # S5: Cash Out Check (NEW)
    step5_cash_out(order_id)
    print()

    # S6: Verify order (not cancelled)
    order = step6_verify_order(order_id)
    if not order: 
        print("\n[!] Order verification failed - check backend logs for error")
        return results
    print()
    
    # S7: Settle market
    if not step7_settle_market(token, db_id): return results
    print()
    
    # S8: Check settled (Auto-Settle Verify)
    order = step8_check_settled(order_id)
    if not order: return results
    print()
    
    # S9: Claim
    # S9: Claim
    # 获取 DB ID (id) 用于 Claim 接口
    order_db_id = order.get("id")
    if not order_db_id:
        print("[!] Failed to get order DB ID for claim")
        return results
        
    claim_id = step9_claim_reward(order_db_id)
    if not claim_id: return results
    results["claim_id"] = claim_id
    print()
    
    # S10: Wait chain
    tx_hash = step10_wait_chain(order_id)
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
    
    if "--check" in sys.argv:
        step2_check_approve()
    else:
        run_full_test()
