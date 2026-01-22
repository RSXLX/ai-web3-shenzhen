
import requests
import json

API_BASE = "http://localhost:8080/api/v1"

def debug_db():
    print("Fetching active markets...")
    r = requests.get(f"{API_BASE}/markets?status=active")
    if r.status_code != 200:
        print("Failed to list markets")
        return

    data = r.json().get("data", [])
    if not data:
        print("No active markets found")
    else:
        # data is a list
        latest_market = data[0]
        print(f"Latest Market: market_id(Business)={latest_market.get('market_id')}, id(DB)={latest_market.get('id')}")

    print("\nFetching latest orders for admin wallet (if known) or by ID if we had one.")
    # Since we don't know the order ID easily, let's list orders for the test user wallet if we can guess it.
    # The test script uses a hardcoded wallet?
    # test_e2e_fixed.py uses `LocalWallet` to generate an address.
    # It prints the address in logs.
    
    # Alternatively, use admin endpoint to list recent orders if available.
    # Or just list orders for a known address.
    
    # Try to access a public endpoint for orders?
    # /api/v1/orders/1 (try ID 1..max)
    # We can assume order IDs are timestamps. large numbers.
    
    # But wait, `orders.rs` has `get_order` by ID.
    # The ID passed is the DB ID (path.id).
    # Let's try to fetch order with DB ID 1, 2, ... see if we find recent ones.
    # Or fetch order by known Business Order ID if we had it.
    
    # Let's just create a new market/order quickly and see what IDs we get?
    # No, better to inspect existing data.
    
    # We can list markets using the admin endpoint to see DB IDs explicitly?
    # POST /admin/markets/list
    
    pass

if __name__ == "__main__":
    debug_db()
