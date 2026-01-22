import argparse
import logging
from src.db import DBManager
from src.ingest_teams import TeamIngester
from src.ingest_players import PlayerIngester
from src.ingest_schedule import ScheduleIngester

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("ingestion.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger('NBA_Ingest_Main')

def main():
    parser = argparse.ArgumentParser(description='NBA Data Ingestion Service')
    parser.add_argument('--mode', type=str, choices=['all', 'teams', 'players', 'schedule'], default='all', help='Ingestion mode')
    args = parser.parse_args()

    db = None
    try:
        db = DBManager()
        
        if args.mode in ['all', 'teams']:
            TeamIngester(db).ingest_teams()
            
        if args.mode in ['all', 'players']:
            PlayerIngester(db).ingest_players()
            
        if args.mode in ['all', 'schedule']:
            ScheduleIngester(db).ingest_schedule()
            
    except Exception as e:
        logger.error(f"Ingestion process failed: {e}")
    finally:
        if db:
            db.close()

if __name__ == "__main__":
    main()
