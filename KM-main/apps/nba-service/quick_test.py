#!/usr/bin/env python3
"""快速测试 TheRundown API 连接"""

import os
import requests
from datetime import datetime, timezone, timedelta

API_KEY = '1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee'
BASE_URL = 'https://therundown-therundown-v1.p.rapidapi.com'

def test_api():
    # 获取今天日期(EST)
    est = timezone(timedelta(hours=-5))
    today = datetime.now(est).strftime('%Y-%m-%d')
    
    url = f"{BASE_URL}/sports/4/events/{today}"
    
    headers = {
        'x-rapidapi-host': 'therundown-therundown-v1.p.rapidapi.com',
        'x-rapidapi-key': API_KEY
    }
    
    params = {'include': 'scores'}
    
    print("测试 TheRundown API...")
    print(f"URL: {url}")
    print(f"日期: {today}")
    print()
    
    try:
        response = requests.get(url, headers=headers, params=params, timeout=15)
        
        print(f"状态码: {response.status_code}")
        print()
        
        if response.ok:
            data = response.json()
            events = data.get('events', [])
            
            print(f"✅ API连接成功!")
            print(f"✅ 获取到 {len(events)} 场比赛")
            print()
            
            if events:
                print("前3场比赛:")
                for i, event in enumerate(events[:3], 1):
                    print(f"\n比赛 {i}:")
                    print(f"  ID: {event.get('event_id', 'N/A')[:30]}...")
                    
                    teams = event.get('teams_normalized', [])
                    if len(teams) >= 2:
                        home = next((t for t in teams if t.get('is_home')), {})
                        away = next((t for t in teams if t.get('is_away')), {})
                        print(f"  对阵: {away.get('name', 'Away')} @ {home.get('name', 'Home')}")
                    
                    score = event.get('score', {})
                    print(f"  比分: {score.get('score_away', 0)} - {score.get('score_home', 0)}")
                    print(f"  状态: {score.get('event_status', 'N/A')}")
                    
                    # 检查赔率
                    lines = event.get('lines', {})
                    if lines:
                        has_odds = False
                        for aff_id in ['1', '3']:
                            if aff_id in lines:
                                ml = lines[aff_id].get('moneyline', {})
                                h = ml.get('moneyline_home', 0)
                                a = ml.get('moneyline_away', 0)
                                if h and a:
                                    print(f"  赔率: 主 {h}, 客 {a}")
                                    has_odds = True
                                    break
                        if not has_odds:
                            print(f"  赔率: 暂无数据")
                    else:
                        print(f"  赔率: 暂无数据")
            
            return True
        else:
            print(f"❌ API请求失败")
            print(f"错误信息: {response.text[:200]}")
            return False
            
    except Exception as e:
        print(f"❌ 请求异常: {e}")
        return False

if __name__ == '__main__':
    success = test_api()
    exit(0 if success else 1)
