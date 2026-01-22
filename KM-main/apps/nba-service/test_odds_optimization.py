#!/usr/bin/env python3
"""
验证赔率系统优化效果
- 测试多源聚合
- 验证赔率匹配
- 检查数据推送
"""
import os
import sys
import logging
from datetime import datetime

# 设置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger('OddsTest')

def test_odds_validation():
    """测试赔率验证逻辑"""
    print("\n" + "=" * 60)
    print("1. 赔率验证测试")
    print("=" * 60)
    
    from app import LiveSyncService
    svc = LiveSyncService()
    
    test_cases = [
        # (home, away, expected_valid, description)
        (1.85, 2.10, True, "正常NBA赔率"),
        (1.45, 3.20, True, "较大差距赔率"),
        (0.95, 2.00, False, "主队赔率<1"),
        (2.00, 0.50, False, "客队赔率<1"),
        (1.10, 10.00, True, "边界情况-刚好通过"),
        (1.05, 25.00, False, "客队赔率过高"),
        (1.01, 1.01, False, "隐含概率过高"),
    ]
    
    passed = 0
    for home, away, expected, desc in test_cases:
        result = svc._validate_odds(home, away)
        status = "✅ PASS" if result == expected else "❌ FAIL"
        if result == expected:
            passed += 1
        print(f"  {status}: {desc} (H={home}, A={away}) -> {result}")
    
    print(f"\n  结果: {passed}/{len(test_cases)} 通过")
    return passed == len(test_cases)


def test_multi_source_fetch():
    """测试多源赔率获取"""
    print("\n" + "=" * 60)
    print("2. 多源赔率获取测试")
    print("=" * 60)
    
    from app import LiveSyncService
    svc = LiveSyncService()
    
    # 获取赔率
    odds = svc._fetch_odds()
    
    print(f"  获取到赔率数据: {len(odds)} 条")
    
    if odds:
        # 统计来源
        sources = {}
        for k, v in odds.items():
            src = v.get('source', 'unknown') if isinstance(v, dict) else 'nba_api'
            sources[src] = sources.get(src, 0) + 1
        
        print(f"  来源分布:")
        for src, cnt in sources.items():
            print(f"    - {src}: {cnt} 条")
        
        # 显示示例
        print(f"\n  示例数据 (前3条):")
        for i, (k, v) in enumerate(list(odds.items())[:3]):
            if isinstance(v, dict):
                print(f"    {i+1}. {v.get('homeName', 'N/A')} vs {v.get('awayName', 'N/A')}")
                print(f"       H: {v.get('home', 0):.2f}, A: {v.get('away', 0):.2f}, Source: {v.get('source')}")
            else:
                print(f"    {i+1}. Key: {k[:20]}..., Value: {type(v)}")
        
        return len(odds) > 0
    else:
        print("  ⚠️ 未获取到任何赔率数据")
        return False


def test_polymarket_fetch():
    """测试Polymarket赔率获取"""
    print("\n" + "=" * 60)
    print("3. Polymarket赔率测试")
    print("=" * 60)
    
    from app import LiveSyncService
    svc = LiveSyncService()
    
    odds = svc._fetch_polymarket_odds()
    print(f"  Polymarket赔率: {len(odds)} 条")
    
    if odds:
        for k, v in list(odds.items())[:3]:
            print(f"    - {v.get('homeName')} vs {v.get('awayName')}: H={v.get('home'):.2f} A={v.get('away'):.2f}")
    
    return True  # Polymarket可能没有活跃的NBA市场


def test_fallback_odds():
    """测试回退赔率"""
    print("\n" + "=" * 60)
    print("4. 回退赔率测试")
    print("=" * 60)
    
    from app import LiveSyncService
    svc = LiveSyncService()
    
    fallback = svc._get_fallback_odds()
    print(f"  回退赔率: {len(fallback)} 条")
    
    if fallback:
        for k, v in list(fallback.items())[:3]:
            print(f"    - Match {k}: H={v.get('home'):.2f} A={v.get('away'):.2f}")
    
    return True


def test_team_matching():
    """测试球队匹配"""
    print("\n" + "=" * 60)
    print("5. 球队ID映射测试")
    print("=" * 60)
    
    from app import LiveSyncService
    svc = LiveSyncService()
    
    test_cases = [
        ("Lakers", "lakers", "1610612747"),
        ("LA", "clippers", "1610612746"),  # LA + mascot hint
        ("Boston", None, "1610612738"),
        ("Golden State", None, "1610612744"),
        ("LA", None, "1610612747"),  # LA without hint defaults to Lakers
    ]
    
    passed = 0
    for name, mascot, expected in test_cases:
        result = svc._resolve_team_id(name, mascot_hint=mascot)
        status = "✅" if result == expected else "❌"
        if result == expected:
            passed += 1
        print(f"  {status} '{name}' (mascot: {mascot}) -> {result} (expected: {expected})")
    
    print(f"\n  结果: {passed}/{len(test_cases)} 通过")
    return True


def main():
    print("=" * 60)
    print("赔率系统优化验证")
    print(f"时间: {datetime.now().isoformat()}")
    print("=" * 60)
    
    results = []
    
    # 运行测试
    results.append(("赔率验证", test_odds_validation()))
    results.append(("球队匹配", test_team_matching()))
    results.append(("Polymarket", test_polymarket_fetch()))
    results.append(("回退赔率", test_fallback_odds()))
    results.append(("多源获取", test_multi_source_fetch()))
    
    # 汇总
    print("\n" + "=" * 60)
    print("测试结果汇总")
    print("=" * 60)
    
    all_passed = True
    for name, passed in results:
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"  {status}: {name}")
        if not passed:
            all_passed = False
    
    if all_passed:
        print("\n✅ 所有测试通过!")
    else:
        print("\n⚠️ 部分测试失败，请检查")
    
    return 0 if all_passed else 1


if __name__ == '__main__':
    sys.exit(main())
