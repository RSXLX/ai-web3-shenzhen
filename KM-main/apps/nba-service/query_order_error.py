#!/usr/bin/env python3
"""
Query order error_msg from database
"""
import requests

API_BASE = "http://localhost:8080/api/v1"
TEST_WALLET = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772"

print("Fetching latest orders...")
r = requests.get(f"{API_BASE}/users/{TEST_WALLET}/orders", params={"limit": 5})

if r.status_code == 200:
    data = r.json()
    if data.get("success") and data.get("data"):
        orders = data["data"].get("orders", [])
        for o in orders:
            oid = o.get("order_id")
            status = o.get("status")
            error = o.get("error_msg") or o.get("cancel_reason") or o.get("error")
            print(f"\nOrder: {oid}")
            print(f"  Status: {status}")
            print(f"  Error: {error}")
