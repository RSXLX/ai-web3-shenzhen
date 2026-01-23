import psycopg2

DB_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

def inspect():
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        print("--- Inspecting 'Bad' Markets ---")
        # Check rows where home_name is 'Home', numbers, or unexpected
        query = "SELECT id, home_name, away_name, status FROM markets WHERE home_name NOT IN ('Bulls', 'Warriors', 'Lakers', 'Celtics', 'Knicks', 'Magic', 'Raptors', 'Hornets', 'Nuggets', 'Grizzlies', 'Trail Blazers', '76ers', 'Jazz', 'Thunder', 'Timberwolves', 'Suns', 'Cavaliers', 'Spurs', 'Mavericks', 'Hawks', 'Kings', 'Los Angeles Lakers')"
        # I listed some teams I saw. Let's see what remains.
        
        cur.execute(query)
        rows = cur.fetchall()
        print(f"Non-Standard Home Names ({len(rows)}):")
        for r in rows:
            print(r)
            
        print("\n--- Inspecting Markets with Home='Home' ---")
        cur.execute("SELECT id, home_name, away_name FROM markets WHERE home_name = 'Home'")
        rows = cur.fetchall()
        for r in rows:
            print(r)

        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    inspect()
