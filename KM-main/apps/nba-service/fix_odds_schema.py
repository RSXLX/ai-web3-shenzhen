
import os
import psycopg2
import logging
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def fix_schema():
    db_url = os.environ.get('DATABASE_URL')
    if not db_url:
        logger.error("DATABASE_URL missing")
        return

    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        commands = [
            "ALTER TABLE public.odds_ticks ALTER COLUMN home_odds TYPE DOUBLE PRECISION",
            "ALTER TABLE public.odds_ticks ALTER COLUMN away_odds TYPE DOUBLE PRECISION",
            "ALTER TABLE public.odds_ticks ALTER COLUMN draw_odds TYPE DOUBLE PRECISION",
            "ALTER TABLE public.odds_ticks ALTER COLUMN liquidation TYPE DOUBLE PRECISION"
        ]
        
        for cmd in commands:
            logger.info(f"Executing: {cmd}")
            cur.execute(cmd)
        
        conn.commit()
        logger.info("Schema migration completed successfully.")
        conn.close()
        
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        if conn:
            conn.rollback()

if __name__ == "__main__":
    fix_schema()
