
import psycopg2
import os
import sys

# DB Config from .env (hardcoded for simplicity as usually seen in previous steps)
DB_DSN = "postgres://postgres:postgres@localhost:5432/kmarket"

def dump_markets():
    try:
        conn = psycopg2.connect(DB_DSN)
        cur = conn.cursor()
        
        print("=== Recent 10 Markets (Ordered by ID DESC) ===")
        print(f"{'ID':<6} | {'MarketID (Fixture)':<20} | {'OnChainID':<12} | {'Created At'}")
        print("-" * 75)
        
        cur.execute("""
            SELECT id, market_id, onchain_market_id, created_at 
            FROM markets 
            ORDER BY id DESC 
            LIMIT 10
        """)
        
        rows = cur.fetchall()
        for r in rows:
            try:
                mid = str(r[1])
                ocid = str(r[2]) if r[2] is not None else "NULL"
                print(f"{r[0]:<6} | {mid:<20} | {ocid:<12} | {r[3]}")
            except Exception as inner_e:
                print(f"Row error: {inner_e}")
            
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    dump_markets()
