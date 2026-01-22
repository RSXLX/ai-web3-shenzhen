
import os
import psycopg2
from web3 import Web3
from dotenv import load_dotenv

# Load backend .env
backend_env_path = os.path.join(os.path.dirname(__file__), "../backend/.env")
load_dotenv(backend_env_path)

RPC_URL = os.getenv("RPC_URL")
DB_DSN = "postgres://postgres:postgres@localhost:5432/kmarket"
ORDER_ID = 1769014328811

def debug_tx():
    # 1. Get Hash from DB
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        cur.execute("SELECT tx_hash FROM orders WHERE order_id = %s", (ORDER_ID,))
        row = cur.fetchone()
        cur.close()
        conn.close()
        
        if not row or not row[0]:
            print("No hash found in DB")
            return
            
        tx_hash = row[0]
        print(f"Hash from DB: {tx_hash} (Len: {len(tx_hash)})", flush=True)
        
    except Exception as e:
        print(f"DB Error: {e}", flush=True)
        return

    # 2. Debug
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    
    print(f"Checking TX: {tx_hash}", flush=True)
    try:
        tx = w3.eth.get_transaction(tx_hash)
        receipt = w3.eth.get_transaction_receipt(tx_hash)
        
        print(f"Status: {receipt['status']} (1=Success, 0=Fail)", flush=True)
        print(f"Inputs: {tx['input'][:50]}...", flush=True)
        
        if receipt['status'] == 1:
            print("TX Succeeded?!", flush=True)
            return

        print("Replaying via eth_call...", flush=True)
        try:
            w3.eth.call({
                'from': tx['from'],
                'to': tx['to'],
                'data': tx['input'],
                'value': tx['value'],
                'gas': tx['gas'],
                'gasPrice': tx['gasPrice'],
            }, receipt['blockNumber'])
            print("Call succeeded unexpectedly?", flush=True)
        except Exception as e:
            # Try to print data attribute if exists
            if hasattr(e, 'data'):
                print(f"REVERT DATA: {e.data}", flush=True)
            if hasattr(e, 'message'):
                print(f"REVERT MSG: {e.message}", flush=True)
            print(f"REVERT EXCEPTION: {e}", flush=True)
            
    except Exception as e:
        print(f"Error fetching tx: {e}", flush=True)

if __name__ == "__main__":
    debug_tx()
