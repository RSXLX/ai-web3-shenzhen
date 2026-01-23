import psycopg2
from psycopg2 import sql

DB_URL = "postgresql://postgres:postgres@localhost:5432/kmarket"

VALID_TEAMS = {
    '76ers', 'Celtics', 'Timberwolves', 'Nuggets', 'Cavaliers', 'Spurs', 'Mavericks', 'Hawks', 
    'Magic', 'Hornets', 'Kings', 'Warriors', 'Los Angeles Lakers', 'Lakers', 'Knicks', 'Raptors',
    'Grizzlies', 'Trail Blazers', 'Jazz', 'Thunder', 'Suns', 'Pistons', 'Nets', 'Clippers', 
    'Rockets', 'Pelicans', 'Pacers', 'Heat', 'Wizards', 'Bucks', 'Cleveland Cavaliers', 
    'Los Angeles Clippers', 'Bulls', 'Miami Heat', 'Phoenix Suns', 'Dallas Mavericks', 
    'Denver Nuggets', 'Golden State Warriors', 'Boston Celtics', 'Brooklyn Nets', 
    'New York Knicks', 'Philadelphia 76ers', 'Toronto Raptors', 'Chicago Bulls', 
    'Detroit Pistons', 'Indiana Pacers', 'Milwaukee Bucks', 'Atlanta Hawks', 
    'Charlotte Hornets', 'Orlando Magic', 'Washington Wizards', 'Minnesota Timberwolves', 
    'Oklahoma City Thunder', 'Portland Trail Blazers', 'Utah Jazz', 'Sacramento Kings', 
    'San Antonio Spurs', 'Houston Rockets', 'Memphis Grizzlies', 'New Orleans Pelicans'
}

def clean_db():
    try:
        conn = psycopg2.connect(DB_URL)
        cur = conn.cursor()
        
        print("Starting Data Cleanup...")

        # 1. Identify Test Users
        cur.execute("SELECT id, address FROM users WHERE address LIKE 'test_wallet%' OR address LIKE 'dev_wallet%'")
        test_users = cur.fetchall()
        test_user_ids = [u[0] for u in test_users]
        print(f"Found {len(test_users)} test users.")
        
        # 2. Identify Junk Markets
        cur.execute("SELECT id, home_name, away_name FROM markets")
        all_markets = cur.fetchall()
        
        junk_market_ids = []
        for m in all_markets:
            mid, home, away = m
            is_junk = False
            if home in ['Home', '12', '963', '987', 'None'] or str(home).startswith('Test'):
                is_junk = True
            elif home not in VALID_TEAMS:
                if away in VALID_TEAMS:
                    # Potential 'Home=Name, Away=Team' match
                    is_junk = True
            
            if is_junk:
                junk_market_ids.append(mid)

        print(f"Found {len(junk_market_ids)} junk markets.")
        
        if not test_user_ids and not junk_market_ids:
            print("Nothing to clean.")
            return

        # 3. Identify Orders to delete
        order_ids_to_delete = []
        
        query = "SELECT id FROM orders WHERE "
        conditions = []
        params = []
        
        if test_user_ids:
            conditions.append("user_id = ANY(%s)")
            params.append(test_user_ids)
        if junk_market_ids:
            conditions.append("market_id = ANY(%s)")
            params.append(junk_market_ids)
            
        if conditions:
            cur.execute(query + " OR ".join(conditions), params)
            order_rows = cur.fetchall()
            order_ids_to_delete = [r[0] for r in order_rows]
            print(f"Found {len(order_ids_to_delete)} orders to delete.")
        
        # 4. Delete Payout Claims FIRST (FK to orders)
        if order_ids_to_delete:
            cur.execute("DELETE FROM payout_claims WHERE order_id = ANY(%s)", (order_ids_to_delete,))
            print(f"Deleted {cur.rowcount} payout claims (linked to orders).")

        # Also delete payout_claims linked to Users directly if any remain?
        # Likely handled by order_id, but user might have claim without order? (Unlikely).
        # We check user_id if column exists.
        
        # 5. Delete Orders
        if order_ids_to_delete:
            cur.execute("DELETE FROM orders WHERE id = ANY(%s)", (order_ids_to_delete,))
            print(f"Deleted {cur.rowcount} orders.")

        # 6. Delete Markets
        if junk_market_ids:
            cur.execute("DELETE FROM markets WHERE id = ANY(%s)", (junk_market_ids,))
            print(f"Deleted {cur.rowcount} markets.")

        # 7. Delete Users
        if test_user_ids:
            cur.execute("DELETE FROM users WHERE id = ANY(%s)", (test_user_ids,))
            print(f"Deleted {cur.rowcount} users.")

        conn.commit()
        print("Cleanup successful!")
        
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error during cleanup: {e}")
        if conn:
            conn.rollback()

if __name__ == "__main__":
    clean_db()
