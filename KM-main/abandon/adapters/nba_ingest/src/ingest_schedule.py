import logging
import requests
import json
from src.db import DBManager
from datetime import datetime

logger = logging.getLogger('Ingest_Schedule')

class ScheduleIngester:
    def __init__(self, db_manager):
        self.db = db_manager
        # 2024-25 赛季完整赛程 JSON URL (需根据实际赛季年份调整)
        self.schedule_url = "http://data.nba.com/data/10s/v2015/json/mobile_teams/nba/2024/league/00_full_schedule.json"

    def ingest_schedule(self):
        logger.info("Starting schedule ingestion...")
        
        try:
            logger.info(f"Fetching schedule from {self.schedule_url}")
            response = requests.get(self.schedule_url, timeout=30)
            response.raise_for_status()
            data = response.json()
            
            # 解析 JSON 结构
            # data['lscd'] 是月份列表 (League Schedule)
            # month['mscd']['g'] 是该月的比赛列表
            
            # 1. 获取所有有效的 NBA 球队 ID
            valid_team_ids = set()
            try:
                if not self.db.conn:
                    self.db.connect()
                with self.db.conn.cursor() as cur:
                    cur.execute("SELECT team_id FROM nba_teams")
                    valid_team_ids = {row[0] for row in cur.fetchall()}
            except Exception as e:
                logger.error(f"Failed to fetch valid team IDs: {e}")
                return

            games_data = []
            skipped_count = 0
            
            for month_data in data.get('lscd', []):
                games = month_data.get('mscd', {}).get('g', [])
                
                for game in games:
                    # 字段提取
                    game_id = game['gid']
                    home_team_id = game['h']['tid']
                    away_team_id = game['v']['tid']
                    
                    # 过滤掉非 NBA 球队的比赛 (如季前赛对阵 G-League 或海外球队)
                    if home_team_id not in valid_team_ids or away_team_id not in valid_team_ids:
                        skipped_count += 1
                        continue

                    game_date_str = game['gdtutc'] # "2024-10-22"
                    game_time_str = game['utctm']  # "23:30"
                    
                    # 组合完整 UTC 时间
                    start_time_str = f"{game_date_str}T{game_time_str}:00Z"
                    
                    # 场馆信息
                    arena_name = game.get('an')
                    arena_city = game.get('ac')
                    arena_state = game.get('as')
                    venue = f"{arena_name}, {arena_city}" if arena_name and arena_city else arena_name
                    
                    # 状态判断 (简单判断，详细状态可能需要 scoreboard 接口)
                    # st: 1=未开始, 2=进行中, 3=结束
                    status_code = game.get('st')
                    status = 'Scheduled'
                    if status_code == 2:
                        status = 'Live'
                    elif status_code == 3:
                        status = 'Finished'
                        
                    # 比分 (如果已结束或进行中)
                    home_score = game['h'].get('s')
                    away_score = game['v'].get('s')
                    
                    # 处理空比分
                    home_score = int(home_score) if home_score and str(home_score).isdigit() else None
                    away_score = int(away_score) if away_score and str(away_score).isdigit() else None

                    games_data.append((
                        game_id,
                        'nba', # sport
                        'NBA', # league
                        '2024-25', # season
                        home_team_id,
                        away_team_id,
                        start_time_str,
                        status,
                        home_score,
                        away_score,
                        venue
                    ))

            logger.info(f"Parsed {len(games_data)} games (Skipped {skipped_count} non-NBA games)")
            
            if not games_data:
                logger.warning("No games found in schedule data")
                return

            # 写入数据库 (表名 fixtures)
            insert_query = """
                INSERT INTO fixtures (external_id, sport, league_name, season, home_team_id, away_team_id, start_time, status, home_score, away_score, venue)
                VALUES %s
                ON CONFLICT (external_id) DO UPDATE SET
                    start_time = EXCLUDED.start_time,
                    status = EXCLUDED.status,
                    home_score = EXCLUDED.home_score,
                    away_score = EXCLUDED.away_score,
                    venue = EXCLUDED.venue,
                    updated_at = CURRENT_TIMESTAMP;
            """
            
            self.db.execute_batch(insert_query, games_data)
            logger.info("Schedule ingestion completed successfully")

        except Exception as e:
            logger.error(f"Failed to ingest schedule: {e}")

if __name__ == "__main__":
    db = DBManager()
    ingester = ScheduleIngester(db)
    ingester.ingest_schedule()
    db.close()
