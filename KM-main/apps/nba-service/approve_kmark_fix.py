#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Approve KMARK spending for the CORRECT address (Admin wallet, not platform contract)

ROOT CAUSE OF THE BUG:
- We were approving PLATFORM_CONTRACT (0xfB97464e15225A42ABD68DF8100f004E9943DC8A)
- But transferFrom is called by ADMIN_WALLET (0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610)
- So the Admin can't spend our tokens!

FIX: Approve the Admin wallet address instead.
"""

from web3 import Web3
from eth_account import Account

# Configuration
RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
KMARK_CONTRACT = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"
CHAIN_ID = 97

# The CORRECT spender: Admin wallet that calls transferFrom
ADMIN_WALLET = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610"

# Test Account
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TEST_ACCOUNT = Account.from_key(TEST_PRIVATE_KEY)
TEST_WALLET = TEST_ACCOUNT.address

# ERC20 ABI
ERC20_ABI = [
    {"constant": False, "inputs": [{"name": "_spender", "type": "address"}, {"name": "_value", "type": "uint256"}], "name": "approve", "outputs": [{"name": "", "type": "bool"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}, {"name": "_spender", "type": "address"}], "name": "allowance", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
]

def main():
    print("=" * 70)
    print("KMARK Approval - FIX for Correct Spender")
    print("=" * 70)
    print(f"Test Wallet: {TEST_WALLET}")
    print(f"Spender (Admin): {ADMIN_WALLET}")
    print("=" * 70)
    
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    if not w3.is_connected():
        print("ERROR: Cannot connect to RPC")
        return False
    
    contract = w3.eth.contract(address=Web3.to_checksum_address(KMARK_CONTRACT), abi=ERC20_ABI)
    wallet = Web3.to_checksum_address(TEST_WALLET)
    spender = Web3.to_checksum_address(ADMIN_WALLET)
    
    # Check current allowance
    current = contract.functions.allowance(wallet, spender).call() / 1e18
    print(f"Current allowance for Admin: {current:.4f} KMARK")
    
    if current >= 1000000:
        print("Allowance already sufficient!")
        return True
    
    # Approve
    print("Approving Admin wallet to spend KMARK...")
    max_amount = 2**256 - 1
    
    nonce = w3.eth.get_transaction_count(wallet)
    tx = contract.functions.approve(spender, max_amount).build_transaction({
        'chainId': CHAIN_ID,
        'gas': 100000,
        'gasPrice': w3.eth.gas_price,
        'nonce': nonce,
    })
    
    signed = w3.eth.account.sign_transaction(tx, TEST_PRIVATE_KEY)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    
    print(f"TX Hash: {tx_hash.hex()}")
    print("Waiting for confirmation...")
    
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    
    if receipt.status == 1:
        new_allowance = contract.functions.allowance(wallet, spender).call() / 1e18
        print(f"SUCCESS! New allowance: {new_allowance:.4f} (or unlimited)")
        return True
    else:
        print("FAILED!")
        return False


if __name__ == "__main__":
    main()
