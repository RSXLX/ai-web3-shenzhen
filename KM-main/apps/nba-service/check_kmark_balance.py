#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Check KMARK balance and allowance for test wallet
"""

from web3 import Web3

# Configuration from backend .env
RPC_URL = "https://bsc-testnet.nodereal.io/v1/318b76d75d934b059bb985420feeb4bf"
KMARK_CONTRACT = "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516"
CONTRACT_ADDRESS = "0xfB97464e15225A42ABD68DF8100f004E9943DC8A"  # Market contract as platform
TEST_WALLET = "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772"

print("=" * 60)
print("KMARK Balance and Allowance Check")
print("=" * 60)
print(f"RPC: {RPC_URL}")
print(f"KMARK Contract: {KMARK_CONTRACT}")
print(f"Platform/Spender: {CONTRACT_ADDRESS}")
print(f"Test Wallet: {TEST_WALLET}")
print("=" * 60)

# Connect to BSC
w3 = Web3(Web3.HTTPProvider(RPC_URL))
print(f"Connected: {w3.is_connected()}")

# ERC20 ABI (minimal)
ERC20_ABI = [
    {
        "constant": True,
        "inputs": [{"name": "_owner", "type": "address"}],
        "name": "balanceOf",
        "outputs": [{"name": "balance", "type": "uint256"}],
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
    },
    {
        "constant": True,
        "inputs": [],
        "name": "decimals",
        "outputs": [{"name": "", "type": "uint8"}],
        "type": "function"
    },
    {
        "constant": True,
        "inputs": [],
        "name": "symbol",
        "outputs": [{"name": "", "type": "string"}],
        "type": "function"
    }
]

try:
    # Create contract instance
    contract = w3.eth.contract(address=Web3.to_checksum_address(KMARK_CONTRACT), abi=ERC20_ABI)
    
    # Get decimals
    try:
        decimals = contract.functions.decimals().call()
    except:
        decimals = 18
    print(f"\nDecimals: {decimals}")
    
    # Get symbol
    try:
        symbol = contract.functions.symbol().call()
    except:
        symbol = "KMARK"
    print(f"Symbol: {symbol}")
    
    # Get balance
    wallet = Web3.to_checksum_address(TEST_WALLET)
    balance_wei = contract.functions.balanceOf(wallet).call()
    balance = balance_wei / (10 ** decimals)
    print(f"\n[Balance] {TEST_WALLET}")
    print(f"  Raw: {balance_wei} wei")
    print(f"  Human: {balance:.4f} {symbol}")
    
    # Get allowance for market contract
    platform = Web3.to_checksum_address(CONTRACT_ADDRESS)
    allowance_wei = contract.functions.allowance(wallet, platform).call()
    allowance = allowance_wei / (10 ** decimals)
    print(f"\n[Allowance] {TEST_WALLET} -> {CONTRACT_ADDRESS}")
    print(f"  Raw: {allowance_wei} wei")
    print(f"  Human: {allowance:.4f} {symbol}")
    
    # Summary
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    
    issues = []
    if balance < 10:
        issues.append(f"BALANCE LOW: {balance:.4f} < 10 {symbol}")
    if allowance < 10:
        issues.append(f"ALLOWANCE LOW: {allowance:.4f} < 10 {symbol}")
    
    if issues:
        print("ISSUES FOUND:")
        for issue in issues:
            print(f"  - {issue}")
        print("\nROOT CAUSE: Order cancelled because transferFrom will fail")
        print("\nSOLUTION:")
        if balance < 10:
            print("  1. Transfer KMARK to test wallet")
        if allowance < 10:
            print("  2. Call approve(spender, amount) on KMARK contract")
            print(f"     Spender: {CONTRACT_ADDRESS}")
            print(f"     Amount: Max uint256 or specific amount")
    else:
        print("All checks passed! Balance and allowance are sufficient.")

except Exception as e:
    print(f"\nERROR: {e}")
    import traceback
    traceback.print_exc()
