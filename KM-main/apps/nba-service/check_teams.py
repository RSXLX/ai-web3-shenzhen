import os 
import psycopg2
DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

if not DATABASE_URL:
    print("Cannot connect: DATABASE_URL is empty")
    exit(1)

try:
    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor()
    cur.execute("SELECT * FROM nba_teams LIMIT 1")
    colnames = [desc[0] for desc in cur.description]
    print(f"Columns: {colnames}")
    
    # Try selecting based on discovered columns (assuming standard ones for now or just printing row)
    cur.execute(f"SELECT {colnames[0]}, {colnames[1]} FROM nba_teams LIMIT 5") 
    rows = cur.fetchall()
    for r in rows:
        print(r)
    conn.close()
except Exception as e:
    print(f"DB Error: {e}")
