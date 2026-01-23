import psycopg2

DB_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

def inspect_relation():
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        print("--- Checking Relation Reverse ---")
        cur.execute("SELECT market_id FROM orders LIMIT 1")
        o = cur.fetchone()
        if o:
            o_mid = o[0]
            print(f"Order references market_id: {o_mid}")
            
            # Check markets
            cur.execute(f"SELECT id, market_id, home_name FROM markets WHERE id={o_mid}")
            m_by_id = cur.fetchone()
            print(f"Market with ID={o_mid}: {m_by_id}")
            
            cur.execute(f"SELECT id, market_id, home_name FROM markets WHERE market_id={o_mid}")
            m_by_biz = cur.fetchone()
            print(f"Market with BizID={o_mid}: {m_by_biz}")
            
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    inspect_relation()
