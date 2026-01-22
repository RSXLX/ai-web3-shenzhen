#!/usr/bin/env python3
"""
Check allowance for BOTH addresses to debug the issue
"""
from web3 import Web3

RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
KMARK = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"
TEST_WALLET = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772"
PLATFORM = "0xfB97464e15225A42ABD68DF8100f004E9943DC8A"
ADMIN = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

ERC20_ABI = [
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}, {"name": "_spender", "type": "address"}], "name": "allowance", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}], "name": "balanceOf", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
]

w3 = Web3(Web3.HTTPProvider(RPC_URL))
contract = w3.eth.contract(address=Web3.to_checksum_address(KMARK), abi=ERC20_ABI)

wallet = Web3.to_checksum_address(TEST_WALLET)

print("=" * 60)
print("KMARK Allowance Debug")
print("=" * 60)

balance = contract.functions.balanceOf(wallet).call() / 1e18
print(f"Balance: {balance:.4f} KMARK")

print()
print("Checking allowance for different spenders:")

for name, addr in [("Platform Contract", PLATFORM), ("Admin Wallet", ADMIN)]:
    spender = Web3.to_checksum_address(addr)
    allow = contract.functions.allowance(wallet, spender).call()
    allow_human = allow / 1e18
    if allow > 1e50:
        allow_str = "UNLIMITED"
    else:
        allow_str = f"{allow_human:.4f}"
    print(f"  {name}: {allow_str}")
    print(f"    Address: {addr}")
