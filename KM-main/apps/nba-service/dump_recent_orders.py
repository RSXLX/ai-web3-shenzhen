
import psycopg2
import os

DB_DSN = "postgres://postgres:postgres@localhost:5432/kmarket"

def dump_orders():
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        
        print("=== Recent 5 Orders (Ordered by ID DESC) ===")
        print(f"{'Order ID':<20} | {'Status':<10} | {'OnChain':<10} | {'TxHash':<15} | {'Error'}")
        print("-" * 100)
        
        cur.execute("""
            SELECT order_id, status, onchain_status, tx_hash, error_msg 
            FROM orders 
            WHERE order_id = 1769014328811
        """)
        
        rows = cur.fetchall()
        for r in rows:
            oid = str(r[0])
            st = str(r[1])
            osc = str(r[2]) if r[2] else "NULL"
            tx = str(r[3]) if r[3] else "NULL"
            err = str(r[4]) if r[4] else "NULL"
            print(f"{oid:<20} | {st:<10} | {osc:<10} | {tx:<15}")
            print(f"ERROR: {err}")
            print("-" * 50)
            
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    dump_orders()
