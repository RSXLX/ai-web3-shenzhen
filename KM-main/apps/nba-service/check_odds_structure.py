#!/usr/bin/env python3
"""详细检查 TheRundown API 赔率数据结构"""

import os
import requests
import json
from datetime import datetime, timezone, timedelta

API_KEY = '1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee'
BASE_URL = 'https://therundown-therundown-v1.p.rapidapi.com'

def check_odds_structure():
    # 获取今天日期(EST)
    est = timezone(timedelta(hours=-5))
    today = datetime.now(est).strftime('%Y-%m-%d')
    
    url = f"{BASE_URL}/sports/4/events/{today}"
    
    headers = {
        'x-rapidapi-host': 'therundown-therundown-v1.p.rapidapi.com',
        'x-rapidapi-key': API_KEY
    }
    
    params = {'include': 'scores'}
    
    print("检查 TheRundown API 赔率数据结构...")
    print()
    
    try:
        response = requests.get(url, headers=headers, params=params, timeout=15)
        
        if response.ok:
            data = response.json()
            events = data.get('events', [])
            
            print(f"✅ 获取到 {len(events)} 场比赛")
            print()
            
            if events:
                event = events[0]
                
                print("=" * 60)
                print("第一场比赛的完整数据结构:")
                print("=" * 60)
                print()
                
                # 显示teams
                teams = event.get('teams_normalized', [])
                print("Teams:")
                for team in teams:
                    print(f"  - {team.get('name')}: is_home={team.get('is_home')}, is_away={team.get('is_away')}")
                print()
                
                # 显示score
                score = event.get('score', {})
                print("Score:")
                print(f"  event_status: {score.get('event_status')}")
                print(f"  score_home: {score.get('score_home')}")
                print(f"  score_away: {score.get('score_away')}")
                print()
                
                # 详细显示lines
                lines = event.get('lines', {})
                print("Lines (赔率数据):")
                print(f"  可用的博彩公司: {list(lines.keys())}")
                print()
                
                for aff_id, line_data in lines.items():
                    print(f"  博彩公司 ID={aff_id}:")
                    affiliate = line_data.get('affiliate', {})
                    print(f"    名称: {affiliate.get('affiliate_name', 'N/A')}")
                    print(f"    affiliate_id: {affiliate.get('affiliate_id', 'N/A')}")
                    
                    # Moneyline
                    ml = line_data.get('moneyline', {})
                    if ml:
                        print(f"    Moneyline:")
                        print(f"      moneyline_home: {ml.get('moneyline_home')}")
                        print(f"      moneyline_away: {ml.get('moneyline_away')}")
                        print(f"      moneyline_home_delta: {ml.get('moneyline_home_delta')}")
                        print(f"      moneyline_away_delta: {ml.get('moneyline_away_delta')}")
                    
                    # Spread
                    spread = line_data.get('spread', {})
                    if spread:
                        print(f"    Spread:")
                        print(f"      point_spread_home: {spread.get('point_spread_home')}")
                        print(f"      point_spread_away: {spread.get('point_spread_away')}")
                    
                    # Total
                    total = line_data.get('total', {})
                    if total:
                        print(f"    Total:")
                        print(f"      total_over: {total.get('total_over')}")
                        print(f"      total_under: {total.get('total_under')}")
                    
                    print()
                
                # 保存完整event到文件
                output_file = "therundown_sample_event.json"
                with open(output_file, 'w', encoding='utf-8') as f:
                    json.dump(event, f, indent=2, ensure_ascii=False)
                print(f"✅ 完整事件数据已保存到: {output_file}")
            
            return True
        else:
            print(f"❌ API请求失败: {response.status_code}")
            print(f"错误: {response.text[:200]}")
            return False
            
    except Exception as e:
        print(f"❌ 请求异常: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == '__main__':
    success = check_odds_structure()
    exit(0 if success else 1)
