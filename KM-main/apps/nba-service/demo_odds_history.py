"""
赔率历史演示脚本

功能:
1. 获取今日 NBA 比赛的实时赔率
2. 提取赔率历史变化数据
3. 展示开盘赔率 vs 当前赔率的对比
4. 可选: 同步到数据库
"""

import os
import requests
import json
from datetime import datetime
from typing import Dict, List, Any

class OddsHistoryDemo:
    """赔率历史演示类"""
    
    def __init__(self):
        self.api_key = os.environ.get('THERUNDOWN_API_KEY', '1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee')
        self.base_url = 'https://therundown-therundown-v1.p.rapidapi.com'
    
    def fetch_events_with_odds(self, date: str = None) -> List[Dict]:
        """获取带赔率的比赛数据"""
        if not date:
            date = datetime.now().strftime('%Y-%m-%d')
        
        url = f"{self.base_url}/sports/4/events/{date}"
        headers = {
            'x-rapidapi-host': 'therundown-therundown-v1.p.rapidapi.com',
            'x-rapidapi-key': self.api_key
        }
        
        params = {'include': 'scores'}
        
        try:
            response = requests.get(url, headers=headers, params=params, timeout=15)
            if response.ok:
                data = response.json()
                return data.get('events', [])
            else:
                print(f"❌ API Error: {response.status_code}")
                return []
        except Exception as e:
            print(f"❌ Request failed: {e}")
            return []
    
    def extract_odds_history(self, event: Dict) -> Dict:
        """提取单场比赛的赔率历史"""
        teams = event.get('teams_normalized', event.get('teams', []))
        home_team = next((t for t in teams if t.get('is_home')), {})
        away_team = next((t for t in teams if t.get('is_away')), {})
        
        lines = event.get('lines', {})
        
        result = {
            'event_id': event.get('event_id'),
            'event_date': event.get('event_date'),
            'home_team': home_team.get('name', 'Home'),
            'away_team': away_team.get('name', 'Away'),
            'odds_data': []
        }
        
        # 遍历所有博彩公司
        for affiliate_id, line_data in lines.items():
            affiliate = line_data.get('affiliate', {})
            affiliate_name = affiliate.get('affiliate_name', f'ID_{affiliate_id}')
            
            moneyline = line_data.get('moneyline', {})
            
            # 当前赔率
            current_home = moneyline.get('moneyline_home')
            current_away = moneyline.get('moneyline_away')
            
            # 开盘赔率
            openers = moneyline.get('openers', {})
            opening_home = openers.get('moneyline_home')
            opening_away = openers.get('moneyline_away')
            
            # 赔率变化历史
            history = moneyline.get('line_history', {})
            home_history = history.get('moneyline_home', [])
            away_history = history.get('moneyline_away', [])
            
            if current_home and current_away:
                odds_info = {
                    'affiliate': affiliate_name,
                    'current': {
                        'home': current_home,
                        'away': current_away,
                        'delta_home': moneyline.get('moneyline_home_delta'),
                        'delta_away': moneyline.get('moneyline_away_delta')
                    },
                    'opening': {
                        'home': opening_home,
                        'away': opening_away
                    },
                    'movement': self._calculate_movement(opening_home, current_home, opening_away, current_away),
                    'history_points': len(home_history)
                }
                
                result['odds_data'].append(odds_info)
        
        return result
    
    def _calculate_movement(self, open_h, curr_h, open_a, curr_a):
        """计算赔率变动"""
        if not open_h or not curr_h:
            return 'N/A'
        
        home_change = curr_h - open_h
        away_change = curr_a - open_a
        
        if abs(home_change) < 0.01 and abs(away_change) < 0.01:
            return '稳定'
        elif home_change > 0:
            return f'主队升 {home_change:+.2f}'
        else:
            return f'主队降 {home_change:+.2f}'
    
    def display_odds_comparison(self, odds_data: Dict):
        """美化展示赔率对比"""
        print("\n" + "="*80)
        print(f"🏀 {odds_data['away_team']} @ {odds_data['home_team']}")
        print(f"📅 {odds_data['event_date']}")
        print(f"🆔 Event ID: {odds_data['event_id'][:16]}...")
        print("="*80)
        
        if not odds_data['odds_data']:
            print("⚠️  无赔率数据")
            return
        
        for odds in odds_data['odds_data']:
            print(f"\n📊 {odds['affiliate']}")
            print("-" * 80)
            
            # 开盘赔率
            if odds['opening']['home']:
                print(f"  开盘:  主队 {odds['opening']['home']:.2f}  |  客队 {odds['opening']['away']:.2f}")
            
            # 当前赔率
            print(f"  当前:  主队 {odds['current']['home']:.2f}  |  客队 {odds['current']['away']:.2f}")
            
            # 变动
            if odds['current']['delta_home']:
                print(f"  变动:  主队 {odds['current']['delta_home']:+.2f}  |  客队 {odds['current']['delta_away']:+.2f}")
            
            # 趋势
            print(f"  趋势:  {odds['movement']}")
            
            # 历史点数
            if odds['history_points'] > 0:
                print(f"  📈 历史记录点: {odds['history_points']}")
        
        print("="*80 + "\n")
    
    def save_to_json(self, all_odds: List[Dict], filename: str = "odds_history_demo.json"):
        """保存到JSON文件"""
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(all_odds, f, indent=2, ensure_ascii=False)
        print(f"✅ 已保存到 {filename}")
    
    def run_demo(self, save_file: bool = True):
        """运行完整演示"""
        print("\n🎯 赔率历史演示开始...\n")
        
        # 1. 获取事件
        print("📡 正在获取今日比赛...")
        events = self.fetch_events_with_odds()
        print(f"✅ 获取到 {len(events)} 场比赛\n")
        
        if not events:
            print("❌ 没有可用数据")
            return
        
        # 2. 提取并展示赔率历史
        all_odds_data = []
        
        for i, event in enumerate(events, 1):
            print(f"\n{'='*80}")
            print(f"处理比赛 {i}/{len(events)}")
            
            odds_data = self.extract_odds_history(event)
            all_odds_data.append(odds_data)
            
            self.display_odds_comparison(odds_data)
            
            # 只展示前3场,避免输出过多
            if i >= 3:
                if len(events) > 3:
                    print(f"\n... 还有 {len(events) - 3} 场比赛未显示 ...\n")
                break
        
        # 3. 保存数据
        if save_file:
            self.save_to_json(all_odds_data)
        
        # 4. 统计摘要
        self._print_summary(all_odds_data)
    
    def _print_summary(self, all_odds: List[Dict]):
        """打印统计摘要"""
        print("\n" + "="*80)
        print("📊 统计摘要")
        print("="*80)
        
        total_games = len(all_odds)
        total_bookmakers = sum(len(g['odds_data']) for g in all_odds)
        avg_bookmakers = total_bookmakers / total_games if total_games > 0 else 0
        
        print(f"  比赛总数: {total_games}")
        print(f"  博彩公司总数: {total_bookmakers}")
        print(f"  平均每场博彩公司数: {avg_bookmakers:.1f}")
        
        # 统计有历史数据的比例
        games_with_history = sum(1 for g in all_odds if any(o['history_points'] > 0 for o in g['odds_data']))
        print(f"  包含历史数据的比赛: {games_with_history}/{total_games}")
        
        print("="*80)


if __name__ == '__main__':
    demo = OddsHistoryDemo()
    demo.run_demo(save_file=True)
