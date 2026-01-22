import requests

wallet = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772"

print("=== Get User Orders ===")
r = requests.get(f"http://localhost:8080/api/v1/users/{wallet}/orders", params={"limit": 5})
print(f"Status: {r.status_code}")

if r.status_code == 200:
    data = r.json()
    if data.get("success") and data.get("data"):
        orders = data["data"].get("orders", [])
        print(f"Found {len(orders)} orders")
        
        for o in orders[:3]:
            # Print ALL keys to understand the structure
            print(f"\nOrder keys: {list(o.keys())}")
            order_id = o.get("order_id") or o.get("id")
            status = o.get("status")
            market_id = o.get("market_id")
            close_pnl = o.get("close_pnl")
            is_claimed = o.get("is_claimed")
            
            print(f"  order_id: {order_id}")
            print(f"  status: {status}")
            print(f"  market_id: {market_id}")
            print(f"  close_pnl: {close_pnl}")
            print(f"  is_claimed: {is_claimed}")
            
            # Try to query this specific order
            print(f"\n  Testing single order query for id={order_id}...")
            r2 = requests.get(f"http://localhost:8080/api/v1/orders/{order_id}")
            print(f"  GET /orders/{order_id}: {r2.status_code}")
            if r2.status_code != 200:
                print(f"  Response: {r2.text[:200]}")
