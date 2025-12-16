import logging
from nba_api.stats.static import teams
from nba_api.stats.endpoints import commonteamroster
from src.db import DBManager
import time

logger = logging.getLogger('Ingest_Players')

class PlayerIngester:
    def __init__(self, db_manager):
        self.db = db_manager

    def ingest_players(self):
        logger.info("Starting players ingestion...")
        
        # 1. 获取所有 NBA 球队 ID
        nba_teams = teams.get_teams()
        
        for team in nba_teams:
            team_id = team['id']
            team_name = team['full_name']
            logger.info(f"Processing roster for {team_name} ({team_id})...")
            
            try:
                # 2. 获取球队阵容
                time.sleep(0.6) # Rate limiting
                roster = commonteamroster.CommonTeamRoster(team_id=team_id).get_normalized_dict()['CommonTeamRoster']
                
                players_data = []
                for player in roster:
                    # 字段映射
                    # ['TeamID', 'SEASON', 'LeagueID', 'PLAYER', 'PLAYER_SLUG', 'NUM', 'POSITION', 'HEIGHT', 'WEIGHT', 'BIRTH_DATE', 'AGE', 'EXP', 'SCHOOL', 'PLAYER_ID']
                    player_id = player['PLAYER_ID']
                    full_name = player['PLAYER']
                    position = player['POSITION']
                    jersey_number = player['NUM']
                    age = player['AGE']
                    height = player['HEIGHT']
                    weight = player['WEIGHT']
                    
                    # 构建头像 URL
                    photo_url = f"https://ak-static.cms.nba.com/wp-content/uploads/headshots/nba/latest/260x190/{player_id}.png"
                    
                    players_data.append((
                        player_id,
                        team_id,
                        full_name,
                        position,
                        jersey_number,
                        age,
                        height,
                        weight,
                        photo_url,
                        True # is_active
                    ))

                if not players_data:
                    logger.warning(f"No players found for {team_name}")
                    continue

                # 3. 写入数据库
                insert_query = """
                    INSERT INTO nba_players (player_id, team_id, full_name, position, jersey_number, age, height, weight, photo_url, active)
                    VALUES %s
                    ON CONFLICT (player_id) DO UPDATE SET
                        team_id = EXCLUDED.team_id,
                        full_name = EXCLUDED.full_name,
                        position = EXCLUDED.position,
                        jersey_number = EXCLUDED.jersey_number,
                        age = EXCLUDED.age,
                        height = EXCLUDED.height,
                        weight = EXCLUDED.weight,
                        photo_url = EXCLUDED.photo_url,
                        active = EXCLUDED.active,
                        updated_at = CURRENT_TIMESTAMP;
                """
                
                self.db.execute_batch(insert_query, players_data)
                logger.info(f"Updated {len(players_data)} players for {team_name}")

            except Exception as e:
                logger.error(f"Failed to process roster for {team_name}: {e}")

        logger.info("Players ingestion completed successfully")

if __name__ == "__main__":
    db = DBManager()
    ingester = PlayerIngester(db)
    ingester.ingest_players()
    db.close()
