#!/usr/bin/env python3
"""
TheRundown API 接口测试脚本
用于检查赔率接口是否正常工作
"""

import os
import sys
import json
import logging
from datetime import datetime, timezone, timedelta

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

def print_section(title):
    """打印分隔符"""
    print("\n" + "=" * 60)
    print(f"  {title}")
    print("=" * 60)

def test_environment():
    """检查环境变量配置"""
    print_section("1. 环境变量检查")
    
    # 支持新的 API 池配置
    api_keys = os.environ.get('THERUNDOWN_API_KEYS', '')
    # 兼容旧的单 key 配置
    if not api_keys:
        api_keys = os.environ.get('THERUNDOWN_API_KEY', '')
    
    enabled = os.environ.get('THERUNDOWN_ENABLED', 'false')
    
    # 解析 API keys
    keys_list = [k.strip() for k in api_keys.split(',') if k.strip()]
    
    print(f"✓ API Pool: {len(keys_list)} key(s) 已配置" if keys_list else "✓ THERUNDOWN_API_KEYS: ❌ 未配置")
    if keys_list:
        for i, key in enumerate(keys_list, 1):
            print(f"  Key #{i}: {key[:15]}...{key[-6:]}")
    print(f"✓ THERUNDOWN_ENABLED: {enabled}")
    
    return len(keys_list) > 0

def test_api_connection():
    """测试API连接"""
    print_section("2. API连接测试")
    
    try:
        from therundown_client import TheRundownClient
        
        client = TheRundownClient()
        
        # 测试连接
        if client.test_connection():
            print("✅ API连接成功")
            return True, client
        else:
            print("❌ API连接失败")
            return False, None
    except Exception as e:
        print(f"❌ 导入或初始化失败: {e}")
        return False, None

def test_fetch_events(client):
    """测试获取比赛事件"""
    print_section("3. 获取比赛数据")
    
    try:
        # 获取今天的比赛
        events = client.get_events()
        
        if events is None:
            print("❌ 未能获取比赛数据")
            return False, None
        
        print(f"✅ 成功获取 {len(events)} 场比赛")
        
        if len(events) == 0:
            print("⚠️ 今天没有比赛")
            
        return True, events
    except Exception as e:
        print(f"❌ 获取比赛失败: {e}")
        return False, None

def test_normalize_data(events):
    """测试数据规范化"""
    print_section("4. 数据规范化测试")
    
    if not events:
        print("⚠️ 没有数据需要规范化")
        return True, []
    
    try:
        from therundown_client import normalize_therundown_events
        
        games = normalize_therundown_events(events)
        
        print(f"✅ 成功规范化 {len(games)} 场比赛")
        
        return True, games
    except Exception as e:
        print(f"❌ 数据规范化失败: {e}")
        return False, []

def display_game_details(games):
    """显示比赛详细信息"""
    print_section("5. 比赛详细信息")
    
    if not games:
        print("⚠️ 没有比赛数据")
        return
    
    for i, game in enumerate(games[:3], 1):  # 只显示前3场
        print(f"\n比赛 #{i}:")
        print(f"  ID: {game.get('gameId', 'N/A')[:30]}...")
        print(f"  对阵: {game.get('awayName', 'N/A')} @ {game.get('homeName', 'N/A')}")
        print(f"  状态: {game.get('gameStatus', 'N/A')} (ID: {game.get('gameStatusId', 'N/A')})")
        print(f"  比分: {game.get('awayScore', 0)} - {game.get('homeScore', 0)}")
        print(f"  时间: {game.get('event_date', 'N/A')}")
        
        # 检查赔率
        odds = game.get('odds', {})
        home_odds = odds.get('home', 0)
        away_odds = odds.get('away', 0)
        
        if home_odds > 0 and away_odds > 0:
            print(f"  赔率: 主队 {home_odds:.2f}, 客队 {away_odds:.2f}")
            print("  ✅ 赔率数据正常")
        else:
            print("  ❌ 赔率数据缺失")
        
        # TheRundown 特定数据
        tr_data = game.get('therundown_data', {})
        if tr_data.get('affiliate_name'):
            print(f"  数据来源: {tr_data.get('affiliate_name')} (ID: {tr_data.get('affiliate_id')})")

def test_odds_availability(games):
    """测试赔率数据可用性"""
    print_section("6. 赔率数据统计")
    
    if not games:
        print("⚠️ 没有比赛数据")
        return False
    
    total = len(games)
    with_odds = 0
    
    for game in games:
        odds = game.get('odds', {})
        if odds.get('home', 0) > 0 and odds.get('away', 0) > 0:
            with_odds += 1
    
    percentage = (with_odds / total * 100) if total > 0 else 0
    
    print(f"  总比赛数: {total}")
    print(f"  有赔率数据: {with_odds}")
    print(f"  覆盖率: {percentage:.1f}%")
    
    if percentage >= 80:
        print("  ✅ 赔率数据覆盖率良好")
        return True
    elif percentage >= 50:
        print("  ⚠️ 赔率数据覆盖率一般")
        return True
    else:
        print("  ❌ 赔率数据覆盖率较低")
        return False

def test_database_sync():
    """测试数据库同步功能"""
    print_section("7. 数据库同步测试")
    
    try:
        from db_sync import OddsDBSync
        
        # 检查数据库连接
        db_url = os.environ.get("DATABASE_URL")
        if not db_url:
            print("⚠️ DATABASE_URL 未配置，跳过数据库测试")
            return True
        
        print(f"✓ 数据库配置: {db_url.split('@')[1] if '@' in db_url else '...'}")
        
        db = OddsDBSync()
        db.connect()
        
        if db.conn:
            print("✅ 数据库连接成功")
            db.close()
            return True
        else:
            print("❌ 数据库连接失败")
            return False
            
    except Exception as e:
        print(f"❌ 数据库测试失败: {e}")
        return False

def main():
    """主测试流程"""
    print("\n")
    print("╔" + "═" * 58 + "╗")
    print("║" + " " * 12 + "TheRundown 赔率接口检查工具" + " " * 15 + "║")
    print("╚" + "═" * 58 + "╝")
    
    results = {
        'env': False,
        'connection': False,
        'fetch': False,
        'normalize': False,
        'odds': False,
        'database': False
    }
    
    # 1. 检查环境变量
    results['env'] = test_environment()
    if not results['env']:
        print("\n❌ 环境变量未配置，无法继续测试")
        print("请设置 THERUNDOWN_API_KEYS 环境变量 (多个 key 用逗号分隔)")
        sys.exit(1)
    
    # 2. 测试API连接
    success, client = test_api_connection()
    results['connection'] = success
    if not success:
        print("\n❌ API连接失败，无法继续测试")
        sys.exit(1)
    
    # 3. 获取比赛数据
    success, events = test_fetch_events(client)
    results['fetch'] = success
    if not success:
        print("\n❌ 获取比赛数据失败")
        sys.exit(1)
    
    # 4. 规范化数据
    success, games = test_normalize_data(events)
    results['normalize'] = success
    
    # 5. 显示比赛详情
    if games:
        display_game_details(games)
        
        # 6. 检查赔率可用性
        results['odds'] = test_odds_availability(games)
    
    # 7. 测试数据库同步
    results['database'] = test_database_sync()
    
    # 最终报告
    print_section("测试总结")
    
    all_passed = all(results.values())
    
    print("\n测试结果:")
    print(f"  {'✅' if results['env'] else '❌'} 环境变量配置")
    print(f"  {'✅' if results['connection'] else '❌'} API连接")
    print(f"  {'✅' if results['fetch'] else '❌'} 数据获取")
    print(f"  {'✅' if results['normalize'] else '❌'} 数据规范化")
    print(f"  {'✅' if results['odds'] else '❌'} 赔率数据")
    print(f"  {'✅' if results['database'] else '❌'} 数据库连接")
    
    print("\n" + "=" * 60)
    if all_passed:
        print("✅ 所有测试通过 - TheRundown 接口工作正常")
    else:
        failed = [k for k, v in results.items() if not v]
        print(f"❌ 部分测试失败: {', '.join(failed)}")
    print("=" * 60 + "\n")
    
    return 0 if all_passed else 1

if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n\n用户中断测试")
        sys.exit(130)
    except Exception as e:
        print(f"\n\n❌ 测试过程中发生错误: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
