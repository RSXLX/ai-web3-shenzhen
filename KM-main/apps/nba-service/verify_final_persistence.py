
import os
import psycopg2
import logging
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def verify_persistence():
    db_url = os.environ.get('DATABASE_URL')
    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        # Check for ANY records created in the last 5 minutes
        query = """
        SELECT match_id, ts, home_odds, away_odds, meta 
        FROM odds_ticks 
        WHERE ts > NOW() - INTERVAL '5 minutes'
        ORDER BY ts DESC 
        LIMIT 5
        """
        
        cur.execute(query)
        rows = cur.fetchall()
        
        if rows:
            print(f"\n[SUCCESS] Found {len(rows)} NEW records in odds_ticks!")
            for r in rows:
                print(f"Record: {r}")
        else:
             print("\n[WAITING] No new records yet. Waiting for next sync cycle...")
             
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    verify_persistence()
