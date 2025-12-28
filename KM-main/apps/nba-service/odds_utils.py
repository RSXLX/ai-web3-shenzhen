"""
赔率转换和扩展功能

功能:
1. 美式赔率 <-> 欧洲盘转换
2. 隐含概率计算
3. 套利机会检测
4. 数据库同步工具
"""

import math
from typing import Dict, List, Tuple, Optional

def american_to_decimal(american_odds: float) -> float:
    """
    美式赔率转欧洲盘
    
    Args:
        american_odds: 美式赔率 (例如 -150, +200)
    
    Returns:
        欧洲盘赔率 (例如 1.67, 3.00)
    """
    if american_odds == 0 or american_odds == 0.0001:
        return 0.0  # Off the board
    
    if american_odds > 0:
        # 正数: (美式 / 100) + 1
        return (american_odds / 100) + 1
    else:
        # 负数: (100 / |美式|) + 1
        return (100 / abs(american_odds)) + 1


def decimal_to_american(decimal_odds: float) -> int:
    """
    欧洲盘转美式赔率
    
    Args:
        decimal_odds: 欧洲盘赔率 (例如 1.67, 3.00)
    
    Returns:
        美式赔率 (例如 -150, +200)
    """
    if decimal_odds <= 1.0:
        return 0
    
    if decimal_odds >= 2.0:
        # 转为正数
        return int((decimal_odds - 1) * 100)
    else:
        # 转为负数
        return int(-100 / (decimal_odds - 1))


def calculate_implied_probability(decimal_odds: float) -> float:
    """
    计算隐含概率
    
    Args:
        decimal_odds: 欧洲盘赔率
    
    Returns:
        隐含概率 (0-1)
    """
    if decimal_odds <= 1.0:
        return 0.0
    return 1.0 / decimal_odds


def find_arbitrage_opportunities(odds_data: List[Dict]) -> List[Dict]:
    """
    检测套利机会
    
    Args:
        odds_data: 赔率数据列表,每项包含 affiliate, home, away
    
    Returns:
        套利机会列表
    """
    opportunities = []
    
    # 找到最佳主队赔率和最佳客队赔率
    best_home = max(odds_data, key=lambda x: x.get('current', {}).get('home', 0))
    best_away = max(odds_data, key=lambda x: x.get('current', {}).get('away', 0))
    
    home_odds_am = best_home.get('current', {}).get('home', 0)
    away_odds_am = best_away.get('current', {}).get('away', 0)
    
    # 转换为欧洲盘
    home_odds_dec = american_to_decimal(home_odds_am)
    away_odds_dec = american_to_decimal(away_odds_am)
    
    if home_odds_dec > 1.0 and away_odds_dec > 1.0:
        # 计算总隐含概率
        total_prob = calculate_implied_probability(home_odds_dec) + \
                     calculate_implied_probability(away_odds_dec)
        
        if total_prob < 1.0:
            # 存在套利机会
            profit_margin = ((1.0 / total_prob) - 1) * 100
            
            opportunities.append({
                'home_affiliate': best_home.get('affiliate'),
                'home_odds': home_odds_dec,
                'away_affiliate': best_away.get('affiliate'),
                'away_odds': away_odds_dec,
                'total_implied_prob': total_prob,
                'profit_margin': f"{profit_margin:.2f}%",
                'stake_home': f"{(1/home_odds_dec)/total_prob*100:.2f}%",
                'stake_away': f"{(1/away_odds_dec)/total_prob*100:.2f}%"
            })
    
    return opportunities


def normalize_odds_for_db(event: Dict) -> List[Dict]:
    """
    将 TheRundown 赔率数据标准化为数据库格式
    
    Returns:
        待插入数据库的记录列表
    """
    records = []
    event_id = event.get('event_id')
    
    for affiliate_id, line_data in event.get('lines', {}).items():
        affiliate = line_data.get('affiliate', {})
        moneyline = line_data.get('moneyline', {})
        spread = line_data.get('spread', {})
        total = line_data.get('total', {})
        
        # 赔率数据
        ml_home_am = moneyline.get('moneyline_home')
        ml_away_am = moneyline.get('moneyline_away')
        
        # 转换为欧洲盘
        ml_home_dec = american_to_decimal(ml_home_am) if ml_home_am else None
        ml_away_dec = american_to_decimal(ml_away_am) if ml_away_am else None
        
        # 判断盘口状态
        line_status = 'active'
        if ml_home_am == 0.0001 or ml_away_am == 0.0001:
            line_status = 'off'
        
        record = {
            'event_id': event_id,
            'affiliate_id': int(affiliate_id),
            'affiliate_name': affiliate.get('affiliate_name'),
            
            # 独赢盘 (美式)
            'moneyline_home_american': int(ml_home_am) if ml_home_am and ml_home_am != 0.0001 else None,
            'moneyline_away_american': int(ml_away_am) if ml_away_am and ml_away_am != 0.0001 else None,
            
            # 独赢盘 (欧洲)
            'moneyline_home_decimal': round(ml_home_dec, 2) if ml_home_dec else None,
            'moneyline_away_decimal': round(ml_away_dec, 2) if ml_away_dec else None,
            
            # 让分盘
            'spread_home': spread.get('point_spread_home'),
            'spread_away': spread.get('point_spread_away'),
            'spread_home_odds': spread.get('point_spread_home_money'),
            'spread_away_odds': spread.get('point_spread_away_money'),
            
            # 大小盘
            'total_over': total.get('total_over'),
            'total_under': total.get('total_under'),
            'total_over_odds': total.get('total_over_money'),
            'total_under_odds': total.get('total_under_money'),
            
            # 元数据
            'line_status': line_status,
            'is_opening': False,  # 当前不是开盘赔率
        }
        
        records.append(record)
    
    return records


# 测试函数
if __name__ == '__main__':
    print("🧪 测试赔率转换工具\n")
    
    # 测试1: 美式转欧洲盘
    test_cases = [
        (-150, "1.67"),  # 热门
        (+200, "3.00"),  # 冷门
        (-110, "1.91"),  # 标准
        (+450, "5.50"),
        (-650, "1.15"),
    ]
    
    print("美式 -> 欧洲盘:")
    for american, expected in test_cases:
        decimal = american_to_decimal(american)
        print(f"  {american:+5} -> {decimal:.2f} (期望: {expected})")
    
    # 测试2: 欧洲盘转美式
    print("\n欧洲盘 -> 美式:")
    for american, _ in test_cases:
        decimal = american_to_decimal(american)
        back_to_american = decimal_to_american(decimal)
        print(f"  {decimal:.2f} -> {back_to_american:+5} (原始: {american:+5})")
    
    # 测试3: 隐含概率
    print("\n隐含概率:")
    for american, _ in test_cases:
        decimal = american_to_decimal(american)
        prob = calculate_implied_probability(decimal)
        print(f"  赔率 {decimal:.2f} -> 概率 {prob:.1%}")
    
    # 测试4: 套利检测
    print("\n套利机会检测:")
    sample_odds = [
        {'affiliate': 'Pinnacle', 'current': {'home': -150, 'away': 180}},
        {'affiliate': 'FanDuel', 'current': {'home': -140, 'away': 175}},
        {'affiliate': 'BetMGM', 'current': {'home': -145, 'away': 190}},
    ]
    
    arb_opps = find_arbitrage_opportunities(sample_odds)
    if arb_opps:
        for opp in arb_opps:
            print(f"  ✅ 套利机会:")
            print(f"    主队: {opp['home_affiliate']} @ {opp['home_odds']:.2f}")
            print(f"    客队: {opp['away_affiliate']} @ {opp['away_odds']:.2f}")
            print(f"    利润空间: {opp['profit_margin']}")
    else:
        print("  ❌ 无套利机会")
