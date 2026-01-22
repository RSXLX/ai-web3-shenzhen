"""
实时赔率监控脚本

功能:
1. 选择今日比赛
2. 每隔N秒记录赔率到数据库
3. 验证数据写入
4. 生成监控报告
"""

import os
import time
import logging
from datetime import datetime
from typing import Dict, List
from therundown_client import TheRundownClient, normalize_therundown_events
from db_sync import OddsDatabase

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s'
)
logger = logging.getLogger(__name__)

class LiveOddsMonitor:
    """实时赔率监控器"""
    
    def __init__(self, event_id: str, interval: int = 60):
        self.event_id = event_id
        self.interval = interval
        self.client = TheRundownClient()
        self.db = OddsDatabase()
        self.iteration = 0
        
    def monitor_once(self) -> int:
        """执行一次监控"""
        try:
            # 获取最新数据
            events = self.client.get_events()
            target_event = next((e for e in events if e['event_id'] == self.event_id), None)
            
            if not target_event:
                logger.warning(f"Event {self.event_id[:16]}... not found")
                return 0
            
            # 获取比赛信息
            games = normalize_therundown_events([target_event])
            if not games:
                logger.warning("No games normalized")
                return 0
            
            game = games[0]
            
            # 保存赔率到数据库
            count = self.db.save_therundown_odds(
                event_id=self.event_id,
                event=target_event,
                affiliate_odds_list=[],
                period=game.get('period'),
                clock_seconds=game.get('clock_seconds')
            )
            
            self.iteration += 1
            
            logger.info(f"[#{self.iteration}] {game['awayName']} @ {game['homeName']}")
            logger.info(f"  Period: {game.get('period')} | Clock: {game.get('clock_seconds')}s")
            logger.info(f"  Saved {count} odds records")
            
            return count
            
        except Exception as e:
            logger.error(f"Monitor error: {e}")
            return 0
    
    def run(self, max_iterations: int = 10):
        """运行监控"""
        logger.info(f"🎯 Starting odds monitor for event: {self.event_id[:16]}...")
        logger.info(f"📊 Interval: {self.interval}s | Max iterations: {max_iterations}")
        print()
        
        for i in range(max_iterations):
            count = self.monitor_once()
            
            if i < max_iterations - 1:
                logger.info(f"⏸️  Waiting {self.interval}s...\n")
                time.sleep(self.interval)
        
        # 生成报告
        self.generate_report()
        
        self.db.close()
        logger.info("✅ Monitor completed")
    
    def generate_report(self):
        """生成监控报告"""
        logger.info("\n" + "="*80)
        logger.info("📊 监控报告")
        logger.info("="*80)
        
        # 查询数据库中的记录
        latest_odds = self.db.get_latest_odds(self.event_id, limit=20)
        
        if not latest_odds:
            logger.warning("⚠️  数据库中无记录")
            return
        
        logger.info(f"数据库记录数: {len(latest_odds)}")
        logger.info(f"\n最新赔率 (前5条):")
        
        for odd in latest_odds[:5]:
            logger.info(f"  [{odd['ts']}] {odd['affiliate_name']}: "
                       f"主队 {odd['home_odds']} / 客队 {odd['away_odds']}")
        
        # 统计博彩公司
        affiliates = set(o['affiliate_name'] for o in latest_odds)
        logger.info(f"\n博彩公司数量: {len(affiliates)}")
        logger.info(f"博彩公司: {', '.join(sorted(affiliates))}")
        
        logger.info("="*80 + "\n")


if __name__ == '__main__':
    import sys
    
    # 环境变量检查
    if not os.environ.get('THERUNDOWN_API_KEY'):
        print("❌ THERUNDOWN_API_KEY not set")
        sys.exit(1)
    
    if not os.environ.get('DB_PASSWORD'):
        print("❌ DB_PASSWORD not set")
        sys.exit(1)
    
    # 获取今日比赛
    print("📥 获取今日比赛列表...\n")
    client = TheRundownClient()
    events = client.get_events()
    
    if not events:
        print("❌ 没有找到比赛")
        sys.exit(1)
    
    print(f"找到 {len(events)} 场比赛:\n")
    for i, event in enumerate(events[:5], 1):
        teams = event.get('teams_normalized', event.get('teams', []))
        home = next((t['name'] for t in teams if t.get('is_home')), 'Home')
        away = next((t['name'] for t in teams if t.get('is_away')), 'Away')
        print(f"{i}. {away} @ {home}")
        print(f"   Event ID: {event['event_id'][:16]}...")
        print(f"   Status: {event.get('score', {}).get('event_status', 'N/A')}")
        print()
    
    # 选择第一场比赛进行监控
    target_event = events[0]
    event_id = target_event['event_id']
    
    teams = target_event.get('teams_normalized', target_event.get('teams', []))
    home = next((t['name'] for t in teams if t.get('is_home')), 'Home')
    away = next((t['name'] for t in teams if t.get('is_away')), 'Away')
    
    print(f"🎯 选择监控: {away} @ {home}")
    print(f"Event ID: {event_id}\n")
    
    # 启动监控
    monitor = LiveOddsMonitor(
        event_id=event_id,
        interval=30  # 每30秒一次
    )
    
    try:
        monitor.run(max_iterations=5)  # 监控5次
    except KeyboardInterrupt:
        print("\n\n⚠️  监控被中断")
        monitor.db.close()
