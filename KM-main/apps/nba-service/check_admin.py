from web3 import Web3
import os

rpc_url = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
w3 = Web3(Web3.HTTPProvider(rpc_url))
addr = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

print(f"Checking Admin Wallet: {addr}")
try:
    balance = w3.eth.get_balance(addr)
    print(f"Balance: {w3.from_wei(balance, 'ether')} BNB")
    nonce = w3.eth.get_transaction_count(addr)
    print(f"Nonce: {nonce}")
except Exception as e:
    print(f"Error: {e}")
