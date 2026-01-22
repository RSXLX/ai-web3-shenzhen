import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv("DATABASE_URL")
if not DB_URL:
    print("DATABASE_URL not found")
    exit(1)

try:
    conn = psycopg2.connect(DB_URL)
    cur = conn.cursor()
    cur.execute("SELECT * FROM odds_ticks ORDER BY ts DESC LIMIT 10")
    rows = cur.fetchall()
    colnames = [desc[0] for desc in cur.description]
    print(f"Columns: {colnames}")
    for r in rows:
        print(r)
    conn.close()
except Exception as e:
    print(e)
