#!/usr/bin/env python3
"""
Get Admin wallet address from private key
"""
from eth_account import Account

# Admin private key from backend .env
ADMIN_PRIVATE_KEY = "0x074ff7a79090de1e6cf59c8a315b0d7eaf76903b61ce9d382184ad8187652ac8"

admin = Account.from_key(ADMIN_PRIVATE_KEY)
print(f"Admin wallet address: {admin.address}")
print()
print("This is the address that calls transferFrom!")
print("Users need to approve THIS ADDRESS, not the platform contract!")
