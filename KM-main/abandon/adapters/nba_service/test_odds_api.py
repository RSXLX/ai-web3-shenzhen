"""
测试赔率历史API并生成前端折线图数据

功能:
1. 调用后端 /api/v1/odds_ticks/history 接口
2. 获取时间序列赔率数据
3. 验证数据格式
4. 展示适合前端图表的数据结构
"""

import requests
import json
from datetime import datetime, timedelta
from typing import Dict, List

# 后端API地址
API_BASE = "http://127.0.0.1:8080/api/v1"

def test_odds_history_api(match_id: str, limit: int = 100):
    """测试赔率历史API"""
    
    url = f"{API_BASE}/odds_ticks/history"
    params = {
        'match_id': match_id,
        'limit': limit
    }
    
    print(f"📡 调用API: {url}")
    print(f"参数: {params}\n")
    
    try:
        response = requests.get(url, params=params, timeout=10)
        
        print(f"状态码: {response.status_code}")
        
        if response.ok:
            data = response.json()
            
            if data.get('ok'):
                series = data.get('series', [])
                print(f"✅ 成功获取 {len(series)} 条赔率记录\n")
                
                if series:
                    # 展示前几条数据
                    print("📊 数据示例 (前5条):")
                    for i, point in enumerate(series[:5], 1):
                        ts = point.get('ts', 'N/A')
                        home = point.get('home', 0)
                        away = point.get('away', 0)
                        print(f"  {i}. {ts}: 主队 {home:.2f} | 客队 {away:.2f}")
                    
                    print()
                    
                    # 生成前端图表数据格式
                    generate_chart_data(series, match_id)
                    
                    return series
            else:
                print(f"❌ API返回错误: {data.get('error')}")
        else:
            print(f"❌ HTTP错误: {response.text}")
            
    except Exception as e:
        print(f"❌ 请求失败: {e}")
    
    return []


def generate_chart_data(series: List[Dict], match_id: str):
    """生成前端图表数据格式"""
    
    print("📈 前端图表数据格式:\n")
    
    # ECharts格式
    timestamps = []
    home_odds = []
    away_odds = []
    
    for point in series:
        # 转换时间戳
        ts_str = point.get('ts', '')
        try:
            dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
            timestamps.append(dt.strftime('%H:%M:%S'))
        except:
            timestamps.append(ts_str)
        
        home_odds.append(point.get('home', 0))
        away_odds.append(point.get('away', 0))
    
    chart_data = {
        'match_id': match_id,
        'timestamps': timestamps,
        'series': [
            {
                'name': '主队赔率',
                'type': 'line',
                'data': home_odds,
                'smooth': True
            },
            {
                'name': '客队赔率',
                'type': 'line',
                'data': away_odds,
                'smooth': True
            }
        ]
    }
    
    print(json.dumps(chart_data, indent=2, ensure_ascii=False))
    
    # 保存到文件
    with open('chart_data_example.json', 'w', encoding='utf-8') as f:
        json.dump(chart_data, f, indent=2, ensure_ascii=False)
    
    print(f"\n✅ 数据已保存到: chart_data_example.json")
    
    # 显示统计
    print(f"\n📊 数据统计:")
    print(f"  时间跨度: {timestamps[0] if timestamps else 'N/A'} ~ {timestamps[-1] if timestamps else 'N/A'}")
    print(f"  主队赔率范围: {min(home_odds) if home_odds else 0:.2f} ~ {max(home_odds) if home_odds else 0:.2f}")
    print(f"  客队赔率范围: {min(away_odds) if away_odds else 0:.2f} ~ {max(away_odds) if away_odds else 0:.2f}")


if __name__ == '__main__':
    import sys
    
    # 可以从命令行参数获取match_id,或者使用默认值
    if len(sys.argv) > 1:
        match_id = sys.argv[1]
    else:
        # 使用昨天测试的event_id
        match_id = "a3b044a1dc9395c59de238edb53bb04d"
    
    print("="*80)
    print("赔率历史API测试")
    print("="*80)
    print(f"Match ID: {match_id}\n")
    
    series = test_odds_history_api(match_id, limit=100)
    
    if not series:
        print("\n⚠️  提示: 确保:")
        print("  1. 后端服务正在运行 (cargo run --bin kmarket-backend)")
        print("  2. 数据库中有该场比赛的赔率数据")
        print("  3. match_id 正确")
    
    print("\n" + "="*80)
