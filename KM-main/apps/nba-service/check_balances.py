
import os
import sys
from web3 import Web3
from dotenv import load_dotenv

backend_env_path = os.path.join(os.path.dirname(__file__), "../backend/.env")
load_dotenv(backend_env_path)

RPC_URL = os.getenv("RPC_URL")
ADMIN_PK = os.getenv("ADMIN_PRIVATE_KEY")
CONTRACT_ADDR = os.getenv("CONTRACT_ADDRESS")
TOKEN_ADDR = os.getenv("TOKEN_ADDRESS")

# Test User from e2e script
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"

ABI = [
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}], "name": "balanceOf", "outputs": [{"name": "", "type": "uint256"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}, {"name": "_spender", "type": "address"}], "name": "allowance", "outputs": [{"name": "", "type": "uint256"}], "type": "function"}
]

def check_balances():
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    
    admin_account = w3.eth.account.from_key(ADMIN_PK)
    user_account = w3.eth.account.from_key(TEST_PRIVATE_KEY)
    
    admin_addr = admin_account.address
    user_addr = user_account.address
    contract_addr = w3.to_checksum_address(CONTRACT_ADDR)
    token_addr = w3.to_checksum_address(TOKEN_ADDR)
    token = w3.eth.contract(address=token_addr, abi=ABI)
    
    print(f"Token: {token_addr}")
    print(f"Contract: {contract_addr}")
    print("-" * 50)
    
    # 1. User Balance & Allowance to Admin
    user_bal = token.functions.balanceOf(user_addr).call() / 1e18
    user_allow = token.functions.allowance(user_addr, admin_addr).call() / 1e18
    print(f"User:  {user_addr}")
    print(f"  Balance:   {user_bal:,.2f}")
    print(f"  Allowance to Admin: {user_allow:,.2f}")
    
    # 2. Admin Balance & Allowance to Contract
    admin_bal = token.functions.balanceOf(admin_addr).call() / 1e18
    admin_allow = token.functions.allowance(admin_addr, contract_addr).call() / 1e18
    print(f"Admin: {admin_addr}")
    print(f"  Balance:   {admin_bal:,.2f}")
    print(f"  Allowance to Contract: {admin_allow:,.2f}")

if __name__ == "__main__":
    check_balances()
