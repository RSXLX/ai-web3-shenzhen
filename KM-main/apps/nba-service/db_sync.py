"""
数据库同步模块 - TheRundown API 数据

功能:
1. 连接 PostgreSQL 数据库
2. 保存 TheRundown 赔率数据到 odds_ticks 表
3. 支持批量插入和事务管理
"""

import os
import psycopg2
import psycopg2.extras
from typing import Dict, List, Optional
import logging
from odds_utils import american_to_decimal, normalize_odds_for_db

logger = logging.getLogger(__name__)

class OddsDatabase:
    """赔率数据库同步"""
    
    def __init__(self):
        """初始化数据库连接"""
        try:
            self.conn = psycopg2.connect(
                host=os.environ.get('DB_HOST', 'localhost'),
                port=int(os.environ.get('DB_PORT', '5432')),
                database=os.environ.get('DB_NAME', 'kmarket'),
                user=os.environ.get('DB_USER', 'postgres'),
                password=os.environ.get('DB_PASSWORD', '')
            )
            self.conn.autocommit = False
            logger.info(f"✅ Database connected: {os.environ.get('DB_NAME', 'kmarket')}")
        except Exception as e:
            logger.error(f"❌ Database connection failed: {e}")
            raise
    
    def save_therundown_odds(self, event_id: str, event: Dict, 
                            affiliate_odds_list: List[Dict],
                            period: Optional[int] = None, 
                            clock_seconds: Optional[int] = None) -> int:
        """
        保存 TheRundown 赔率数据 (方案B: 使用扩展字段)
        
        Args:
            event_id: TheRundown event_id
            event: 完整的 event 数据
            affiliate_odds_list: 赔率数据列表 (来自 normalize_odds_for_db)
            period: 比赛节次
            clock_seconds: 剩余秒数
        
        Returns:
            保存的记录数
        """
        cursor = self.conn.cursor()
        saved_count = 0
        
        try:
            # 使用 normalize_odds_for_db 生成标准化记录
            records = normalize_odds_for_db(event)
            
            for record in records:
                # 跳过已关闭的盘口
                if record.get('line_status') == 'off':
                    continue
                
                try:
                    cursor.execute(
                        """
                        INSERT INTO public.odds_ticks 
                        (match_id, ts, 
                         home_odds, away_odds, draw_odds,
                         affiliate_id, affiliate_name,
                         american_home, american_away,
                         line_status, is_opening,
                         spread_home, spread_away, 
                         spread_home_odds, spread_away_odds,
                         total_over, total_under,
                         total_over_odds, total_under_odds,
                         period, clock_seconds, source, meta)
                        VALUES 
                        (%s, NOW(),
                         %s, %s, NULL,
                         %s, %s,
                         %s, %s,
                         %s, %s,
                         %s, %s, %s, %s,
                         %s, %s, %s, %s,
                         %s, %s, 'therundown', %s)
                        """,
                        (
                            record['event_id'],
                            # Moneyline decimal
                            record['moneyline_home_decimal'],
                            record['moneyline_away_decimal'],
                            # Affiliate
                            record['affiliate_id'],
                            record['affiliate_name'],
                            # American odds
                            record['moneyline_home_american'],
                            record['moneyline_away_american'],
                            # Status
                            record['line_status'],
                            record['is_opening'],
                            # Spread
                            record['spread_home'],
                            record['spread_away'],
                            record['spread_home_odds'],
                            record['spread_away_odds'],
                            # Total
                            record['total_over'],
                            record['total_under'],
                            record['total_over_odds'],
                            record['total_under_odds'],
                            # Game state
                            period,
                            clock_seconds,
                            # Meta (额外信息)
                            psycopg2.extras.Json({
                                'event_uuid': event.get('event_uuid'),
                                'event_date': event.get('event_date'),
                                'source': 'therundown_api_v1'
                            })
                        )
                    )
                    saved_count += 1
                    
                except Exception as e:
                    logger.error(f"Failed to insert odds for {record.get('affiliate_name')}: {e}")
                    continue
            
            self.conn.commit()
            logger.info(f"✅ Saved {saved_count} odds records for event {event_id[:16]}...")
            
        except Exception as e:
            self.conn.rollback()
            logger.error(f"❌ Transaction failed for event {event_id}: {e}")
            raise
        finally:
            cursor.close()
        
        return saved_count
    
    def get_latest_odds(self, match_id: str, limit: int = 10) -> List[Dict]:
        """获取最新赔率"""
        cursor = self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        
        cursor.execute(
            """
            SELECT 
                ts, affiliate_name, 
                home_odds, away_odds,
                american_home, american_away,
                line_status,
                spread_home, spread_away,
                total_over, total_under
            FROM public.odds_ticks
            WHERE match_id = %s AND source = 'therundown'
            ORDER BY ts DESC
            LIMIT %s
            """,
            (match_id, limit)
        )
        
        results = cursor.fetchall()
        cursor.close()
        
        return [dict(row) for row in results]
    
    def get_odds_by_affiliate(self, match_id: str, affiliate_name: str) -> List[Dict]:
        """按博彩公司查询赔率历史"""
        cursor = self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        
        cursor.execute(
            """
            SELECT 
                ts, home_odds, away_odds,
                american_home, american_away,
                spread_home, total_over
            FROM public.odds_ticks
            WHERE match_id = %s 
              AND affiliate_name = %s 
              AND source = 'therundown'
            ORDER BY ts ASC
            """,
            (match_id, affiliate_name)
        )
        
        results = cursor.fetchall()
        cursor.close()
        
        return [dict(row) for row in results]
    
    def test_connection(self) -> bool:
        """测试数据库连接"""
        try:
            cursor = self.conn.cursor()
            cursor.execute("SELECT 1")
            cursor.close()
            logger.info("✅ Database connection test passed")
            return True
        except Exception as e:
            logger.error(f"❌ Database connection test failed: {e}")
            return False
    
    def save_polymarket_odds(self, match_id: str, 
                            home_price: float, away_price: float,
                            event_title: str,
                            market_question: str) -> bool:
        """
        保存 Polymarket 赔率 (预测市场价格)
        
        Args:
            match_id: 关联的比赛ID (可以是 Polymarket ID 或 内部 match_id)
            home_price: 主队/OptionA 价格 (0-1)
            away_price: 客队/OptionB 价格 (0-1)
            event_title: 事件标题
            market_question: 市场问题
            
        Returns:
            Success bool
        """
        cursor = self.conn.cursor()
        try:
            # 价格转赔率 (Decimal Odds)
            # 防止除以零
            home_odds = round(1.0 / home_price, 2) if home_price > 0.001 else 0
            away_odds = round(1.0 / away_price, 2) if away_price > 0.001 else 0
            
            cursor.execute(
                """
                INSERT INTO public.odds_ticks 
                (match_id, ts, 
                 home_odds, away_odds, draw_odds,
                 source,
                 meta)
                VALUES 
                (%s, NOW(),
                 %s, %s, NULL,
                 'polymarket',
                 %s)
                """,
                (
                    match_id,
                    home_odds, away_odds,
                    psycopg2.extras.Json({
                        'home_price': home_price,
                        'away_price': away_price,
                        'event_title': event_title,
                        'market_question': market_question,
                        'type': 'prediction_market'
                    })
                )
            )
            self.conn.commit()
            return True
        except Exception as e:
            self.conn.rollback()
            logger.error(f"❌ Failed to save Polymarket odds: {e}")
            return False
        finally:
            cursor.close()

    def close(self):
        """关闭连接"""
        if self.conn:
            self.conn.close()
            logger.info("Database connection closed")


# 测试代码
if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO)
    
    print("🧪 测试数据库同步模块\n")
    
    # 设置测试环境变量
    os.environ.setdefault('DB_HOST', 'localhost')
    os.environ.setdefault('DB_NAME', 'kmarket')
    os.environ.setdefault('DB_USER', 'postgres')
    
    try:
        # 1. 测试连接
        db = OddsDatabase()
        if db.test_connection():
            print("✅ 数据库连接成功\n")
        
        # 2. 测试保存数据
        from therundown_client import TheRundownClient, normalize_therundown_events
        
        client = TheRundownClient()
        events = client.get_events()
        
        if events and len(events) > 0:
            print(f"📥 获取到 {len(events)} 场比赛\n")
            
            # 取第一场比赛测试
            event = events[0]
            games = normalize_therundown_events([event])
            
            if games:
                game = games[0]
                print(f"测试比赛: {game['awayName']} @ {game['homeName']}")
                print(f"Event ID: {game['gameId'][:16]}...\n")
                
                # 保存赔率
                count = db.save_therundown_odds(
                    event_id=game['gameId'],
                    event=event,
                    affiliate_odds_list=[],
                    period=game.get('period'),
                    clock_seconds=game.get('clock_seconds')
                )
                
                print(f"✅ 保存了 {count} 条赔率记录\n")
                
                # 查询验证
                latest = db.get_latest_odds(game['gameId'], limit=5)
                print(f"📊 最新赔率 (前5条):")
                for odd in latest:
                    print(f"  {odd['affiliate_name']}: "
                          f"主队 {odd['home_odds']} / 客队 {odd['away_odds']} "
                          f"(美式: {odd['american_home']}/{odd['american_away']})")
        
        db.close()
        
    except Exception as e:
        print(f"\n❌ 测试失败: {e}")
        import traceback
        traceback.print_exc()
