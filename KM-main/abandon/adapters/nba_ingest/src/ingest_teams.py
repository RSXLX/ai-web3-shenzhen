import logging
from nba_api.stats.static import teams
from nba_api.stats.endpoints import teaminfocommon
from src.db import DBManager
import time

logger = logging.getLogger('Ingest_Teams')

class TeamIngester:
    def __init__(self, db_manager):
        self.db = db_manager

    def ingest_teams(self):
        logger.info("Starting teams ingestion...")
        
        # 1. 获取所有 NBA 球队
        nba_teams = teams.get_teams()
        logger.info(f"Found {len(nba_teams)} NBA teams")

        # 2. 准备插入数据
        teams_data = []
        for team in nba_teams:
            # 基础数据
            team_id = team['id']
            full_name = team['full_name']
            abbreviation = team['abbreviation']
            city = team['city']
            founded_year = team['year_founded']
            
            # 构建 Logo URL
            logo_url = f"https://cdn.nba.com/logos/nba/{team_id}/global/L/logo.svg"
            
            # 3. 获取详细信息 (Conference, Division)
            # 注意：这里需要控制请求速率
            try:
                time.sleep(0.6) # nba_api 建议不要过快
                info = teaminfocommon.TeamInfoCommon(team_id=team_id).get_normalized_dict()['TeamInfoCommon'][0]
                conference = info.get('TEAM_CONFERENCE')
                division = info.get('TEAM_DIVISION')
            except Exception as e:
                logger.warning(f"Failed to get details for team {full_name}: {e}")
                conference = None
                division = None

            teams_data.append((
                team_id,
                full_name,
                abbreviation,
                city,
                founded_year,
                logo_url,
                conference,
                division
            ))
            logger.info(f"Processed {full_name}")

        # 4. 写入数据库
        # 注意：这里假设数据库表名为 nba_teams，且字段匹配
        insert_query = """
            INSERT INTO nba_teams (team_id, full_name, abbreviation, city, founded_year, logo_url, conference, division)
            VALUES %s
            ON CONFLICT (team_id) DO UPDATE SET
                full_name = EXCLUDED.full_name,
                abbreviation = EXCLUDED.abbreviation,
                city = EXCLUDED.city,
                founded_year = EXCLUDED.founded_year,
                logo_url = EXCLUDED.logo_url,
                conference = EXCLUDED.conference,
                division = EXCLUDED.division,
                updated_at = CURRENT_TIMESTAMP;
        """
        
        self.db.execute_batch(insert_query, teams_data)
        logger.info("Teams ingestion completed successfully")

if __name__ == "__main__":
    db = DBManager()
    ingester = TeamIngester(db)
    ingester.ingest_teams()
    db.close()
