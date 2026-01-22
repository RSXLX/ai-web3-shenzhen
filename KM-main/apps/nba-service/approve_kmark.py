#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Approve KMARK spending for platform contract
This script approves the platform contract to spend KMARK tokens on behalf of the test wallet.
"""

from web3 import Web3
from eth_account import Account

# Configuration from backend .env
RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
KMARK_CONTRACT = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"
PLATFORM_CONTRACT = "0xfB97464e15225A42ABD68DF8100f004E9943DC8A"
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
CHAIN_ID = 97  # BSC Testnet

# ERC20 ABI (approve function)
ERC20_ABI = [
    {
        "constant": False,
        "inputs": [
            {"name": "_spender", "type": "address"},
            {"name": "_value", "type": "uint256"}
        ],
        "name": "approve",
        "outputs": [{"name": "", "type": "bool"}],
        "type": "function"
    },
    {
        "constant": True,
        "inputs": [
            {"name": "_owner", "type": "address"},
            {"name": "_spender", "type": "address"}
        ],
        "name": "allowance",
        "outputs": [{"name": "", "type": "uint256"}],
        "type": "function"
    }
]

def main():
    print("=" * 60)
    print("KMARK Approval Script")
    print("=" * 60)
    
    # Connect
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    if not w3.is_connected():
        print("ERROR: Cannot connect to RPC")
        return False
    print(f"Connected to BSC Testnet (Chain ID: {CHAIN_ID})")
    
    # Account
    account = Account.from_key(TEST_PRIVATE_KEY)
    wallet = account.address
    print(f"Wallet: {wallet}")
    
    # Contract
    contract = w3.eth.contract(
        address=Web3.to_checksum_address(KMARK_CONTRACT),
        abi=ERC20_ABI
    )
    
    # Check current allowance
    platform = Web3.to_checksum_address(PLATFORM_CONTRACT)
    current_allowance = contract.functions.allowance(
        Web3.to_checksum_address(wallet),
        platform
    ).call()
    print(f"Current allowance: {current_allowance / 1e18:.4f} KMARK")
    
    # Approve max amount
    max_amount = 2**256 - 1  # Max uint256
    print(f"\nApproving max amount for platform: {PLATFORM_CONTRACT}")
    
    # Build transaction
    nonce = w3.eth.get_transaction_count(wallet)
    gas_price = w3.eth.gas_price
    
    tx = contract.functions.approve(platform, max_amount).build_transaction({
        'chainId': CHAIN_ID,
        'gas': 100000,
        'gasPrice': gas_price,
        'nonce': nonce,
    })
    
    # Sign and send
    signed_tx = w3.eth.account.sign_transaction(tx, TEST_PRIVATE_KEY)
    tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
    
    print(f"TX Hash: {tx_hash.hex()}")
    print("Waiting for confirmation...")
    
    # Wait for receipt
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    
    if receipt.status == 1:
        print("SUCCESS! Approval confirmed.")
        
        # Verify new allowance
        new_allowance = contract.functions.allowance(
            Web3.to_checksum_address(wallet),
            platform
        ).call()
        print(f"New allowance: {new_allowance / 1e18:.4f} KMARK (or unlimited)")
        return True
    else:
        print("FAILED! Transaction reverted.")
        return False


if __name__ == "__main__":
    main()
