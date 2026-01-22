#!/usr/bin/env python3
"""
Test bet placement with detailed response
"""
import requests
import time
from eth_account import Account
from eth_account.messages import encode_defunct

API_BASE = "http://localhost:8080/api/v1"
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

def sign_message(message):
    return TEST_ACCOUNT.sign_message(encode_defunct(text=message)).signature.hex()

# Get active market
print("Getting markets...")
r = requests.get(f"{API_BASE}/markets?status=active")
if not r.ok or not r.json().get("data"):
    print("No active markets")
    exit(1)

market_id = r.json()["data"][0].get("market_id")
print(f"Market: {market_id}")

# Get sign template
print("Getting sign template...")
r = requests.get(f"{API_BASE}/orders/sign-message", params={
    "market_id": market_id, "amount": 10.0, "option": 1, "wallet_address": TEST_WALLET
})
if not r.ok:
    print(f"Sign template failed: {r.text}")
    exit(1)

message = r.json()["data"]["message"]
signature = sign_message(message)

# Place bet
print("Placing bet...")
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

print(f"Response status: {r.status_code}")
print(f"Response body: {r.text}")

if r.ok and r.json().get("success"):
    order_id = r.json()["data"].get("orderId")
    print(f"\nOrder created: {order_id}")
    
    print("\nWaiting 10s then checking...")
    time.sleep(10)
    
    r2 = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 3})
    if r2.ok:
        for o in r2.json()["data"].get("orders", [])[:3]:
            print(f"Order {o.get('order_id')}: status={o.get('status')}, onchain_status={o.get('onchain_status')}")
