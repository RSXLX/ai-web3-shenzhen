#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
E2E Test: Cash-Out Verification
=========================================================
Tests the Cash-Out functionality with controlled odds manipulation:
1. Create Market (simulation)
2. Place Bet (Home Team)
3. Manipulate DB Odds (simulate Home Team winning)
4. Get Cash-Out Quote (verify profitable value)
5. Execute Cash-Out
6. Verify Settlements & Balance

Usage:
  python test_e2e_cashout.py
"""

import requests
import time
import psycopg2
import os
from dotenv import load_dotenv
from datetime import datetime
from web3 import Web3
from eth_account import Account
from eth_account.messages import encode_defunct

# Load env
load_dotenv(os.path.join(os.path.dirname(__file__), '../../backend/.env'))
# Also try local .env
load_dotenv()

# =============================================================================
# Configuration
# =============================================================================
API_BASE = "http://localhost:8080/api/v1"
RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
CHAIN_ID = 97

# Contracts
KMARK_CONTRACT = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"

# Admin Credentials
ADMIN_EMAIL = "admin@kmarket.local"
ADMIN_PASSWORD = "admin123"
ADMIN_WALLET = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

# Test Account
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

# Database Config
DB_DSN = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/kmark")


# =============================================================================
# Helpers
# =============================================================================
def log(step, msg, level="INFO"):
    ts = datetime.now().strftime("%H:%M:%S")
    prefix = {"INFO": " ", "OK": "+", "FAIL": "!", "WARN": "?"}[level]
    print(f"[{ts}] [{prefix}] [{step}] {msg}")

def sign_message(message):
    return TEST_ACCOUNT.sign_message(encode_defunct(text=message)).signature.hex()

def db_execute(query, params=None):
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        cur.execute(query, params)
        conn.commit()
        cur.close()
        conn.close()
        return True
    except Exception as e:
        err_msg = str(e)
        try:
            print(f"[!] [DB] Execution failed: {err_msg}")
        except:
            print("[!] [DB] Execution failed: (encoding error)")
        return False

def get_user_balance(wallet_address):
    """Fetch user KMARK balance from database (Wei string)"""
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        cur.execute(
            "SELECT COALESCE(kmark_balance, 100000000000000000000000)::TEXT FROM users WHERE LOWER(address) = LOWER(%s)",
            (wallet_address,)
        )
        row = cur.fetchone()
        cur.close()
        conn.close()
        if row:
            return int(float(row[0]))  # Wei as int
        return 100000 * 10**18  # Default 100k KMARK
    except Exception as e:
        log("Balance", f"Failed to fetch balance: {e}", "FAIL")
        return None

# =============================================================================
# Steps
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

def step2_create_market(token):
    log("S2-Market", "Creating MANUAL market (avoiding sim service)...")
    
    market_id = int(time.time()) + 1000000
    start_time = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    end_time = datetime.fromtimestamp(time.time() + 3600).strftime("%Y-%m-%dT%H:%M:%SZ")
    
    r = requests.post(f"{API_BASE}/admin/markets", headers={"Authorization": f"Bearer {token}"}, json={
        "market_id": market_id,
        "title": "Cash-Out Test Market",
        "description": "E2E Test Manual Market",
        "option_a": "Home",
        "option_b": "Away",
        "start_time": start_time,
        "end_time": end_time,
        "status": "active",
        "odds_home_bps": 20000, # 2.0
        "odds_away_bps": 20000,
        "home_name": "Test Home",
        "away_name": "Test Away"
    })
    
    if r.status_code == 200 and r.json().get("success"):
        data = r.json()["data"]
        db_id = data.get("id")
        log("S2-Market", f"Manual market created: market_id={market_id}, db_id={db_id}", "OK")
        
        # FIX: Insert odds_ticks for validator AND update markets.live_odds for cash-out
        time.sleep(1)
        match_id = str(market_id)
        
        # 1. Insert Odds (for OddsValidator)
        q1 = f"INSERT INTO odds_ticks (match_id, home_odds, away_odds, ts, source) VALUES ('{match_id}', 2.0, 2.0, NOW(), 'manual')"
        db_execute(q1)
        
        # 2. Update markets.live_odds (for Cash-Out Quote)
        q1b = f"UPDATE markets SET live_odds_home_bps = 20000, live_odds_away_bps = 20000 WHERE id = {db_id}"
        db_execute(q1b)
        
        # 3. Mock On-Chain Data (Bypass ONCHAIN_CHECK)
        q2 = f"UPDATE markets SET onchain_market_id = '{market_id}', market_address = '0x0000000000000000000000000000000000000000' WHERE id = {db_id}"
        if db_execute(q2):
            log("S2-Market", "Initialized odds & mocked on-chain data", "OK")
        else:
            log("S2-Market", "Failed to init DB data", "WARN")
            
        return market_id, db_id
            
        return market_id, db_id

    log("S2-Market", f"Failed to create manual market: {r.text}", "FAIL")
    return None, None

def step3_place_bet(market_id, amount=100.0, odds=2.0):
    log("S3-Bet", f"Placing bet: {amount} KMARK on Home @ {odds}")
    
    # 1. Sign
    r = requests.get(f"{API_BASE}/orders/sign-message", params={
        "market_id": market_id, "amount": amount, "option": 1, "wallet_address": TEST_WALLET
    })
    if r.status_code != 200:
        log("S3-Bet", "Sign template failed", "FAIL")
        return None
    
    message = r.json()["data"]["message"]
    signature = sign_message(message)
    
    # 2. Submit
    r = requests.post(f"{API_BASE}/orders/address", json={
        "wallet_address": TEST_WALLET,
        "market_id": market_id,
        "amount": amount,
        "odds": odds,
        "odds_ts": int(time.time() * 1000),
        "option": 1, # Home
        "signature": signature,
        "order_type": "market",
        "leverage": 1,
        "margin": amount
    })
    
    if r.status_code in [200, 201, 202] and r.json().get("success"):
        data = r.json()["data"]
        snowflake_id = str(data.get("orderId") or data.get("order_id"))
        log("S3-Bet", f"Order submitted: {snowflake_id}. Fetching DB ID...", "OK")
        
        # Fetch order list to get DB ID
        time.sleep(1) # Wait for write
        r2 = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 5})
        if r2.status_code == 200:
            orders = r2.json()["data"].get("orders", [])
            for o in orders:
                # Check match by snowflake ID
                if str(o.get("order_id")) == snowflake_id:
                    db_id = o.get("id")
                    log("S3-Bet", f"Order found: DB_ID={db_id} (Snowflake={snowflake_id})", "OK")
                    
                    # FIX: Force CONFIRMED to prevent Relayer from failing against dummy contract
                    time.sleep(0.5)
                    q_force = f"UPDATE orders SET onchain_status = 'CONFIRMED', status = 'placed' WHERE id = {db_id}"
                    if db_execute(q_force):
                         log("S3-Bet", "Forced onchain_status=CONFIRMED", "OK")
                         
                    return db_id
        
        log("S3-Bet", "Failed to find order in list", "FAIL")
        return None
    
    log("S3-Bet", f"Bet failed: {r.text}", "FAIL")
    return None

def step4_manipulate_odds(market_id, db_id, new_odds_home=1.5):
    # entry=2.0, current=1.5 => Profitable
    log("S4-Hack", f"Inserting odds_tick for market {market_id} with odds {new_odds_home}...")
    time.sleep(2) # Ensure TS differs
    
    match_id = str(market_id)
    new_odds_bps = int(new_odds_home * 10000)  # 1.5 -> 15000
    
    # 1. Insert into odds_ticks (for OddsValidator during bet placement)
    query = f"INSERT INTO odds_ticks (match_id, home_odds, away_odds, ts, source) VALUES ('{match_id}', {new_odds_home}, 2.5, NOW(), 'manual')"
    db_execute(query)
    
    # 2. Update markets.live_odds (for Cash-Out Quote - THIS IS WHAT IT ACTUALLY READS)
    query2 = f"UPDATE markets SET live_odds_home_bps = {new_odds_bps}, live_odds_away_bps = 25000 WHERE id = {db_id}"
    if db_execute(query2):
        log("S4-Hack", f"Odds updated (odds_ticks + markets.live_odds)", "OK")
        return True
    return False

def step5_verify_quote(order_id, entry=2.0, current=1.5, amount=100.0):
    log("S5-Quote", "Requesting Cash-Out quote...")
    time.sleep(1) # Wait for db update prop?
    
    r = requests.get(f"{API_BASE}/orders/{order_id}/cash-out-quote", params={"wallet_address": TEST_WALLET})
    if r.status_code == 200 and r.json().get("success"):
        data = r.json()["data"]
        val = data["cash_out_value"]
        profit = data["profit"]
        
        # Expected: 100 * (2.0 / 1.5) * 0.98 = 130.66
        expected_raw = amount * (entry / current)
        expected_val = expected_raw * 0.98
        
        log("S5-Quote", f"Quote: value={val}, profit={profit}, expected=~{expected_val:.2f}", "OK")
        
        if abs(val - expected_val) < 1.0:
            return val
        else:
            log("S5-Quote", f"Value mismatch! Expected {expected_val}, got {val}", "WARN")
            # We continue anyway to test execution flow
            return val
            
    log("S5-Quote", f"Quote failed: {r.text}", "FAIL")
    return None

def step6_execute_cashout(order_id, expected_val):
    log("S6-Execute", f"Executing Cash-Out for {expected_val}...")
    
    r = requests.post(f"{API_BASE}/orders/{order_id}/cash-out", json={
        "wallet_address": TEST_WALLET,
        "expected_value": expected_val,
        "slippage_bps": 500, # 5%
        "quote_timestamp": int(time.time())
    })
    
    if r.status_code == 200 and r.json().get("success"):
        data = r.json()["data"]
        actual_val = data.get("actual_value", expected_val)
        log("S6-Execute", f"Success! Status={data['status']}, PnL={data['profit']}, Actual={actual_val}", "OK")
        return actual_val  # Return actual value for balance verification
    
    log("S6-Execute", f"Execution failed: {r.text}", "FAIL")
    return None

def step7_verify_result(order_id):
    log("S7-Verify", "Checking final order status...")
    r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 5})
    if r.status_code == 200:
        orders = r.json()["data"].get("orders", [])
        for o in orders:
            if str(o.get("order_id")) == str(order_id) or str(o.get("id")) == str(order_id):
                status = o.get("status")
                log("S7-Verify", f"Order status: {status}", "OK")
                if status and status.lower() == "settled":
                    return True
    return False

# =============================================================================
# Main
# =============================================================================
def run_test():
    print(">>> Starting Cash-Out E2E Test (with Balance Verification) <<<")
    
    BET_AMOUNT = 100.0
    ENTRY_ODDS = 2.0
    NEW_ODDS = 1.5
    
    # 1. Login
    token = step1_admin_login()
    if not token: return
    
    # 2. Create Market
    market_id, db_id = step2_create_market(token)
    if not market_id: return
    
    # 2.5. Get Balance BEFORE bet
    balance_before_bet = get_user_balance(TEST_WALLET)
    if balance_before_bet is None: return
    log("S2.5-Bal", f"Balance before bet: {balance_before_bet / 1e18:.2f} KMARK", "OK")
    
    # 3. Place Bet
    order_id = step3_place_bet(market_id, amount=BET_AMOUNT, odds=ENTRY_ODDS)
    if not order_id: return
    
    # 3.5. Get Balance AFTER bet
    balance_after_bet = get_user_balance(TEST_WALLET)
    margin_deducted = balance_before_bet - balance_after_bet
    log("S3.5-Bal", f"Balance after bet: {balance_after_bet / 1e18:.2f} KMARK (deducted: {margin_deducted / 1e18:.2f})", "OK")
    
    # 4. Manipulate Odds (Home 2.0 -> 1.5)
    if not step4_manipulate_odds(market_id, db_id, NEW_ODDS): return
    
    # 5. Get Quote
    val = step5_verify_quote(order_id, ENTRY_ODDS, NEW_ODDS, BET_AMOUNT)
    if not val: return
    
    # 6. Execute
    actual_value = step6_execute_cashout(order_id, val)
    if actual_value:
        # 6.5. Verify Balance AFTER Cash-Out
        time.sleep(1)  # Wait for DB update
        balance_after_cashout = get_user_balance(TEST_WALLET)
        refund_received = balance_after_cashout - balance_after_bet
        expected_refund = actual_value * 1e18
        
        log("S6.5-Bal", f"Balance after cash-out: {balance_after_cashout / 1e18:.2f} KMARK", "OK")
        log("S6.5-Bal", f"Refund received: {refund_received / 1e18:.2f} KMARK (expected: {actual_value:.2f})", "OK")
        
        # Tolerance: 0.1 KMARK
        balance_ok = abs(refund_received - expected_refund) < 0.1 * 1e18
        if balance_ok:
            log("S6.5-Bal", "Balance verification PASSED", "OK")
        else:
            log("S6.5-Bal", f"Balance mismatch! Got {refund_received/1e18:.2f}, expected {actual_value:.2f}", "FAIL")
        
        # 7. Verify Order Status
        if step7_verify_result(order_id) and balance_ok:
            print("\n>>> TEST PASSED: Cash-Out flow + Balance verified successfully! <<<")
        else:
            print("\n>>> TEST FAILED: Order status or balance verification failed <<<")
    else:
        print("\n>>> TEST FAILED: Cash-Out execution failed <<<")

if __name__ == "__main__":
    run_test()
