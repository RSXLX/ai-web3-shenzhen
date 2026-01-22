
import os
import psycopg2
import logging
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)

def test_insert():
    db_url = os.environ.get('DATABASE_URL')
    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        # Try inserting mismatched types (float into numeric usually works, but just checking)
        # We want to verify no error occurs with floats
        test_id = 'test_schema_fix_v1'
        val = 1.23456789
        
        cur.execute(
            "INSERT INTO odds_ticks (match_id, ts, home_odds, away_odds, draw_odds, liquidation, meta) VALUES (%s, NOW(), %s, %s, 0, 0, '{}')",
            (test_id, val, val)
        )
        conn.commit()
        print("[SUCCESS] Manual insert of float values worked!")
        
        # Cleanup
        cur.execute("DELETE FROM odds_ticks WHERE match_id = %s", (test_id,))
        conn.commit()
        conn.close()
        
    except Exception as e:
        print(f"[FAIL] Manual insert failed: {e}")

if __name__ == "__main__":
    test_insert()
