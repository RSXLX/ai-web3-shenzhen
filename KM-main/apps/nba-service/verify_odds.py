import os 
import psycopg2
from app import DATABASE_URL

print(f"DB URL found: {bool(DATABASE_URL)}")

if not DATABASE_URL:
    print("Cannot connect: DATABASE_URL is empty")
    exit(1)

try:
    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor()
    cur.execute("SELECT match_id, ts, home_odds, away_odds, source FROM odds_ticks ORDER BY ts DESC LIMIT 5")
    rows = cur.fetchall()
    print(f"Found {len(rows)} recent odds entries:")
    for r in rows:
        print(r)
    conn.close()
except Exception as e:
    print(f"DB Error: {e}")
