import psycopg2

DB_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

def inspect_orders():
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        print("--- Inspecting Orders Table ---")
        cur.execute("SELECT * FROM orders LIMIT 1")
        col_names = [desc[0] for desc in cur.description]
        print(f"Columns: {col_names}")
        
        cur.execute("SELECT id, market_id, user_id FROM orders LIMIT 5")
        rows = cur.fetchall()
        for r in rows:
            print(r)
            
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    inspect_orders()
