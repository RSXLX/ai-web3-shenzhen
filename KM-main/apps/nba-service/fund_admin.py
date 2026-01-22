
import os
import sys
from web3 import Web3
from dotenv import load_dotenv

backend_env_path = os.path.join(os.path.dirname(__file__), "../backend/.env")
load_dotenv(backend_env_path)

RPC_URL = os.getenv("RPC_URL")
ADMIN_PK = os.getenv("ADMIN_PRIVATE_KEY")
ADMIN_ADDR = "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610" # Hardcoded to be sure
TEST_PRIVATE_KEY = "3cdf8ed8657b4dbb0cb06b231a90f2caa272a936e26dfacf93df5024d5d857fc"
TOKEN_ADDR = os.getenv("TOKEN_ADDRESS")

ABI = [
    {"constant": False, "inputs": [{"name": "_to", "type": "address"}, {"name": "_value", "type": "uint256"}], "name": "transfer", "outputs": [{"name": "", "type": "bool"}], "type": "function"},
    {"constant": True, "inputs": [{"name": "_owner", "type": "address"}], "name": "balanceOf", "outputs": [{"name": "", "type": "uint256"}], "type": "function"}
]

def fund_admin():
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    
    user_account = w3.eth.account.from_key(TEST_PRIVATE_KEY)
    token_addr = w3.to_checksum_address(TOKEN_ADDR)
    token = w3.eth.contract(address=token_addr, abi=ABI)
    
    admin_addr = w3.to_checksum_address(ADMIN_ADDR)
    
    # Check Admin Balance Before
    bal_before = token.functions.balanceOf(admin_addr).call() / 1e18
    print(f"Admin Balance Before: {bal_before}")
    
    amount = 1000 * 10**18
    print("Transferring 1000 KMARK to Admin...")
    
    nonce = w3.eth.get_transaction_count(user_account.address)
    tx = token.functions.transfer(admin_addr, amount).build_transaction({
        'chainId': 97,
        'gas': 100000,
        'gasPrice': w3.eth.gas_price,
        'nonce': nonce,
    })
    
    signed = w3.eth.account.sign_transaction(tx, TEST_PRIVATE_KEY)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    print(f"Tx Sent: {tx_hash.hex()}")
    
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    if receipt.status == 1:
        print("Transfer Successful!")
        bal_after = token.functions.balanceOf(admin_addr).call() / 1e18
        print(f"Admin Balance After: {bal_after}")
    else:
        print("Transfer Failed!")

if __name__ == "__main__":
    fund_admin()
