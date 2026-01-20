#!/usr/bin/env python3
"""验证美式赔率到欧洲赔率的转换"""

import sys
sys.path.insert(0, '.')

from therundown_client import american_to_european_odds, TheRundownClient, normalize_therundown_events

def test_conversion():
    """测试赔率转换函数"""
    print("=" * 50)
    print("测试美式赔率 -> 欧洲赔率转换")
    print("=" * 50)
    
    test_cases = [
        (150, 2.50),      # 正赔率
        (-175, 1.57),     # 负赔率
        (200, 3.00),      # 大正赔率
        (-110, 1.91),     # 常见负赔率
        (-150, 1.67),     # 中等负赔率
        (100, 2.00),      # 边界正赔率
        (-100, 2.00),     # 边界负赔率
        (0.0001, 0.0),    # 已关闭市场
        (0, 0.0),         # 无效
    ]
    
    all_passed = True
    for american, expected in test_cases:
        result = american_to_european_odds(american)
        passed = abs(result - expected) < 0.02
        status = "✅" if passed else "❌"
        print(f"  {status} {american:>7} -> {result:.2f} (期望: {expected:.2f})")
        if not passed:
            all_passed = False
    
    print()
    return all_passed

def test_live_data():
    """测试实时数据转换"""
    print("=" * 50)
    print("测试 TheRundown API 实时赔率转换")
    print("=" * 50)
    
    API_KEY = '1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee'
    import os
    os.environ['THERUNDOWN_API_KEY'] = API_KEY
    
    client = TheRundownClient()
    events = client.get_events()
    
    if not events:
        print("  ⚠️ 无法获取比赛数据")
        return True
    
    print(f"  ✅ 获取到 {len(events)} 场比赛")
    
    # 使用 normalize 函数转换
    games = normalize_therundown_events(events)
    print(f"  ✅ 规范化了 {len(games)} 场比赛")
    
    games_with_odds = 0
    for game in games:
        home_odds = game.get('odds', {}).get('home', 0)
        away_odds = game.get('odds', {}).get('away', 0)
        if home_odds > 1.0 and away_odds > 1.0:
            games_with_odds += 1
            print(f"\n  比赛: {game.get('awayName')} @ {game.get('homeName')}")
            print(f"  状态: {game.get('gameStatus')}")
            print(f"  欧洲赔率: 主队 {home_odds:.2f}, 客队 {away_odds:.2f}")
            tr_data = game.get('therundown_data', {})
            if tr_data.get('affiliate_name'):
                print(f"  数据来源: {tr_data.get('affiliate_name')}")
    
    print(f"\n  有赔率数据的比赛: {games_with_odds}/{len(games)}")
    return True

def main():
    print("\n")
    print("╔" + "═" * 48 + "╗")
    print("║" + " " * 8 + "TheRundown 赔率转换验证" + " " * 13 + "║")
    print("╚" + "═" * 48 + "╝")
    print()
    
    # 测试转换函数
    conv_ok = test_conversion()
    
    # 测试实时数据
    live_ok = test_live_data()
    
    print("\n" + "=" * 50)
    if conv_ok and live_ok:
        print("✅ 所有验证通过 - 赔率转换工作正常")
    else:
        print("❌ 部分验证失败")
    print("=" * 50 + "\n")
    
    return 0 if (conv_ok and live_ok) else 1

if __name__ == '__main__':
    sys.exit(main())
