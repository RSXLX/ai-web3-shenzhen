
import os
import psycopg2
import logging
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

def check_schema():
    db_url = os.environ.get('DATABASE_URL')
    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        cur.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'odds_ticks'")
        rows = cur.fetchall()
        for r in rows:
            print(f"Column: {r[0]} | Type: {r[1]}")
        conn.close()
    except Exception as e:
        print(e)

if __name__ == "__main__":
    check_schema()
