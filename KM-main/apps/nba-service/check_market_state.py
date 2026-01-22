
import os
import psycopg2
from web3 import Web3
from dotenv import load_dotenv

backend_env_path = os.path.join(os.path.dirname(__file__), "../backend/.env")
load_dotenv(backend_env_path)

RPC_URL = os.getenv("RPC_URL")
CONTRACT_ADDR = os.getenv("CONTRACT_ADDRESS")
DB_DSN = "postgres://postgres:postgres@localhost:5432/kmarket"
LAST_ORDER_ID = 1769014328811

# ABI for getMarketStats
ABI = [
    {
        "inputs": [{"internalType": "uint256", "name": "marketId", "type": "uint256"}],
        "name": "getMarketStats",
        "outputs": [
            {"internalType": "uint256", "name": "totalBetsA", "type": "uint256"},
            {"internalType": "uint256", "name": "totalBetsB", "type": "uint256"},
            {"internalType": "uint256", "name": "totalAmountA", "type": "uint256"},
            {"internalType": "uint256", "name": "totalAmountB", "type": "uint256"},
            {"internalType": "uint256", "name": "totalOrders", "type": "uint256"}
        ],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "uint256", "name": "marketId", "type": "uint256"}],
        "name": "getMarket",
        "outputs": [
            {
                "components": [
                    {"name": "id", "type": "uint256"},
                    {"name": "title", "type": "string"},
                    {"name": "status", "type": "uint8"},
                    {"name": "result", "type": "uint8"}
                ],
                "name": "",
                "type": "tuple"
            }
        ],
        "stateMutability": "view",
        "type": "function"
    }
]

def check_market():
    # 1. Get onchain_market_id
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        # Use fixture_id from logs
        fixture_id = 1769014317 
        cur.execute("SELECT onchain_market_id FROM markets WHERE market_id = %s", (fixture_id,))
        row = cur.fetchone()
        cur.close()
        conn.close()
        
        if not row or not row[0]:
            print(f"No onchain_market_id found for fixture {fixture_id}")
            return
            
        mid = row[0]
        print(f"Fixture: {fixture_id} -> On-Chain Market ID: {mid}")
        
    except Exception as e:
        print(f"DB Error: {e}")
        return

    # 2. Query Chain
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    contract = w3.eth.contract(address=w3.to_checksum_address(CONTRACT_ADDR), abi=ABI)
    
    print("Querying contract...")
    try:
        # Check basic info
        # Note: Tuple unpacking depends on web3 version, assuming returns tuple/struct
        m = contract.functions.getMarket(mid).call()
        print(f"Market Info: ID={m[0]}, Title='{m[1]}', Status={m[2]} (1=Active)")
        
        if m[2] != 1:
            print("MARKET NOT ACTIVE! This causes Revert.")
        
        # Check stats
        stats = contract.functions.getMarketStats(mid).call()
        # stats = (betsA, betsB, amtA, amtB, orders)
        amtA = stats[2]
        amtB = stats[3]
        
        print(f"Pool A: {amtA}")
        print(f"Pool B: {amtB}")
        
        if amtA == 0 and amtB == 0:
            print("Pools Empty. Default Odds should apply.")
        else:
            print("Pools not empty. Odds are dynamic.")
            
    except Exception as e:
        print(f"Contract Call Error: {e}")

if __name__ == "__main__":
    check_market()
