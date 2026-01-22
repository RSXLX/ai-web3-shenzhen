
import os
import sys
from web3 import Web3
from dotenv import load_dotenv

# Load backend .env
backend_env_path = os.path.join(os.path.dirname(__file__), "../backend/.env")
load_dotenv(backend_env_path)

RPC_URL = os.getenv("RPC_URL")
CHAIN_ID = int(os.getenv("CHAIN_ID", 97))
ADMIN_PK = os.getenv("ADMIN_PRIVATE_KEY")
CONTRACT_ADDR = os.getenv("CONTRACT_ADDRESS")
TOKEN_ADDR = os.getenv("TOKEN_ADDRESS")

# ERC20 Approve ABI
ABI = [
    {"constant": False, "inputs": [{"name": "_spender", "type": "address"}, {"name": "_value", "type": "uint256"}], "name": "approve", "outputs": [{"name": "", "type": "bool"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}, {"name": "_spender", "type": "address"}], "name": "allowance", "outputs": [{"name": "", "type": "uint256"}], "type": "function"}
]

def approve_contract():
    if not all([RPC_URL, ADMIN_PK, CONTRACT_ADDR, TOKEN_ADDR]):
        print("Missing env vars (RPC_URL, ADMIN_PRIVATE_KEY, CONTRACT_ADDRESS, TOKEN_ADDRESS)")
        return

    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    if not w3.is_connected():
        print("Cannot connect to RPC")
        return

    admin_account = w3.eth.account.from_key(ADMIN_PK)
    admin_addr = admin_account.address
    contract_addr = w3.to_checksum_address(CONTRACT_ADDR)
    token_addr = w3.to_checksum_address(TOKEN_ADDR)
    token = w3.eth.contract(address=token_addr, abi=ABI)

    print(f"Admin: {admin_addr}")
    print(f"Contract: {contract_addr}")
    print(f"Token: {token_addr}")

    # Check allowance
    allowance = token.functions.allowance(admin_addr, contract_addr).call()
    print(f"Current Allowance: {allowance / 1e18}")

    if allowance > 1e25:
        print("Allowance sufficient.")
        return

    print("Approving max allowance...")
    nonce = w3.eth.get_transaction_count(admin_addr)
    tx = token.functions.approve(contract_addr, 2**256 - 1).build_transaction({
        'chainId': CHAIN_ID,
        'gas': 100000,
        'gasPrice': w3.eth.gas_price,
        'nonce': nonce,
    })

    signed = w3.eth.account.sign_transaction(tx, ADMIN_PK)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    print(f"Tx Sent: {tx_hash.hex()}")
    
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    if receipt.status == 1:
        print("Approval Successful!")
    else:
        print("Approval Failed!")

if __name__ == "__main__":
    approve_contract()
