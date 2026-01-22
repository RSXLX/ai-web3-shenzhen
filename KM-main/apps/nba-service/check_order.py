import requests

r = requests.get('http://localhost:8080/api/v1/users/0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772/orders?page=1&limit=1')
order = r.json()['data']['orders'][0]

print("=== Latest Order ===")
print(f"order_id: {order.get('order_id')}")
print(f"status: {order.get('status')}")
print(f"onchain_status: {order.get('onchain_status')}")
print(f"error_msg: {order.get('error_msg')}")
print(f"tx_hash: {order.get('tx_hash')}")
print(f"relayer_address: {order.get('relayer_address')}")
print(f"market_id: {order.get('market_id')}")
