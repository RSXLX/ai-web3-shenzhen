"""
TheRundown API 客户端 (RapidAPI版本)

提供 NBA 实时比分、赔率、赛程等数据的获取接口
通过 RapidAPI 平台访问 TheRundown API
"""

import os
import requests
from typing import Dict, List, Optional, Any
import logging
from datetime import datetime, timezone, timedelta

logger = logging.getLogger(__name__)

class TheRundownClient:
    """TheRundown API 客户端 (RapidAPI)"""
    
    def __init__(self):
        self.api_key = os.environ.get('THERUNDOWN_API_KEY', '')
        self.base_url = 'https://therundown-therundown-v1.p.rapidapi.com'
        self.sport_id = 4  # NBA
        self.last_delta_id = None
        
        if not self.api_key:
            logger.warning("THERUNDOWN_API_KEY not set")
    
    def _get(self, endpoint: str, params: Dict = None) -> Optional[Dict]:
        """通用GET请求 (RapidAPI格式)"""
        url = f"{self.base_url}{endpoint}"
        
        # RapidAPI 需要特定的 headers
        headers = {
            'x-rapidapi-host': 'therundown-therundown-v1.p.rapidapi.com',
            'x-rapidapi-key': self.api_key
        }
        
        try:
            response = requests.get(url, headers=headers, params=params, timeout=15)
            if response.ok:
                return response.json()
            logger.error(f"TheRundown API error: {response.status_code} - {response.text[:200]}")
        except Exception as e:
            logger.error(f"TheRundown request failed: {e}")
        return None
    
    def get_events(self, date: Optional[str] = None, use_v2: bool = False) -> Optional[List[Dict]]:
        """
        获取比赛事件
        
        Args:
            date: 日期 YYYY-MM-DD 格式,默认今天(EST时区)
            use_v2: 是否使用V2 API (暂不支持)
        
        Returns:
            events列表
        """
        if date is None:
            # 使用 EST 时区 (NBA主要时区)
            est = timezone(timedelta(hours=-5))
            date = datetime.now(est).strftime('%Y-%m-%d')
        
        # 格式化日期 YYYYMMDD -> YYYY-MM-DD
        if len(date) == 8 and date.isdigit():
            date = f"{date[:4]}-{date[4:6]}-{date[6:8]}"
        
        # RapidAPI 端点: /sports/{sport_id}/events/{date}
        endpoint = f"/sports/{self.sport_id}/events/{date}"
        
        params = {
            'include': 'scores',  # 包含比分数据
        }
        
        data = self._get(endpoint, params)
        if data:
            events = data.get('events', [])
            logger.info(f"TheRundown: fetched {len(events)} events for {date}")
            return events
        return None
    
    def get_schedule(self, date: Optional[str] = None) -> Optional[Dict]:
        """
        获取赛程
        
        Args:
            date: 日期 YYYY-MM-DD
        """
        if date is None:
            est = timezone(timedelta(hours=-5))
            date = datetime.now(est).strftime('%Y-%m-%d')
        
        endpoint = f"/sports/{self.sport_id}/schedule/{date}"
        return self._get(endpoint)
    
    def test_connection(self) -> bool:
        """测试连接"""
        try:
            events = self.get_events()
            if events is not None:
                logger.info(f"✅ Connection test successful, found {len(events)} events")
                return True
        except Exception as e:
            logger.error(f"❌ Connection test failed: {e}")
        return False


def american_to_european_odds(american_odds: float) -> float:
    """
    美式赔率转换为欧洲赔率（小数赔率）
    
    美式赔率规则:
    - 正数 (如 +150): 投注100能赢150，欧洲赔率 = (american / 100) + 1 = 2.50
    - 负数 (如 -175): 需要投注175才能赢100，欧洲赔率 = (100 / abs(american)) + 1 = 1.57
    """
    if american_odds == 0 or american_odds == 0.0001:
        return 0.0  # 无效赔率
    
    if american_odds >= 100:
        return round((american_odds / 100) + 1, 2)
    elif american_odds <= -100:
        return round((100 / abs(american_odds)) + 1, 2)
    else:
        return 0.0  # 无效赔率范围


def normalize_therundown_events(events: List[Dict]) -> List[Dict]:
    """
    将 TheRundown events 转换为系统统一格式
    """
    games = []
    
    for event in events:
        try:
            event_id = event.get('event_id', '')
            score = event.get('score', {})
            teams = event.get('teams_normalized', event.get('teams', []))
            
            if not teams or len(teams) < 2:
                logger.warning(f"Event {event_id} has incomplete teams data")
                continue
            
            home_team = next((t for t in teams if t.get('is_home')), {})
            away_team = next((t for t in teams if t.get('is_away')), {})
            
            if not home_team or not away_team:
                logger.warning(f"Event {event_id} missing home/away team")
                continue
            
            # 提取赔率 - 优化博彩公司选择顺序
            # 优先级: Bodog(12), Bovada(2), Pinnacle(3), FanDuel(23), Draftkings(19)
            lines = event.get('lines', {})
            home_odds = 0.0
            away_odds = 0.0
            selected_affiliate = None
            
            for aff_id in ['12', '2', '3', '23', '19', '1']:  # 优化后的优先级
                if aff_id in lines:
                    ml = lines[aff_id].get('moneyline', {})
                    h_am = ml.get('moneyline_home', 0)
                    a_am = ml.get('moneyline_away', 0)
                    
                    # 跳过已关闭的市场 (0.0001 表示市场已关闭)
                    if h_am == 0.0001 or a_am == 0.0001:
                        continue
                    
                    # 转换为欧洲赔率
                    h = american_to_european_odds(float(h_am))
                    a = american_to_european_odds(float(a_am))
                    
                    if h > 1.0 and a > 1.0:
                        home_odds = h
                        away_odds = a
                        selected_affiliate = lines[aff_id].get('affiliate', {})
                        logger.debug(f"Event {event_id}: 使用 {selected_affiliate.get('affiliate_name')} 赔率 - 主:{h_am}->{h}, 客:{a_am}->{a}")
                        break
            
            # 构建统一格式
            game = {
                'gameId': event_id,  # TheRundown UUID
                'event_date': event.get('event_date'),
                'gameStatus': map_therundown_status(score.get('event_status', '')),
                'gameStatusId': map_therundown_status_id(score.get('event_status', '')),
                'gameClock': score.get('display_clock', ''),
                'period': score.get('game_period', 0),
                'clock_seconds': score.get('game_clock', 0),
                'homeName': home_team.get('name', 'Home'),
                'awayName': away_team.get('name', 'Away'),
                # 添加 mascot 用于精确匹配（区分 LA Lakers / LA Clippers）
                'homeMascot': home_team.get('mascot', ''),
                'awayMascot': away_team.get('mascot', ''),
                'homeId': home_team.get('team_id'),
                'awayId': away_team.get('team_id'),
                'homeScore': score.get('score_home', 0),
                'awayScore': score.get('score_away', 0),
                'start': event.get('event_date'),
                'scoreByPeriod': {
                    'home': score.get('score_home_by_period', []),
                    'away': score.get('score_away_by_period', [])
                },
                'odds': {
                    'home': home_odds,
                    'away': away_odds
                },
                'venue': score.get('venue_name', ''),
                'broadcast': score.get('broadcast', ''),
                # 额外的 TheRundown 特定字段
                'therundown_data': {
                    'event_uuid': event.get('event_uuid'),
                    'affiliate_id': selected_affiliate.get('affiliate_id') if selected_affiliate else None,
                    'affiliate_name': selected_affiliate.get('affiliate_name') if selected_affiliate else None,
                }
            }
            games.append(game)
        except Exception as e:
            logger.error(f"Error normalizing event {event.get('event_id')}: {e}")
            continue
    
    return games


def map_therundown_status(status_str: str) -> str:
    """映射 TheRundown 状态到系统内部状态"""
    if not status_str:
        return 'pending'
    
    status = status_str.upper()
    if 'SCHEDULED' in status or 'NOT_STARTED' in status:
        return 'pending'
    elif 'PROGRESS' in status or 'HALF' in status or 'QUARTER' in status:
        return 'active'
    elif 'FINAL' in status or 'COMPLETE' in status:
        return 'settled'
    elif 'CANCELED' in status or 'POSTPONED' in status:
        return 'cancelled'
    return 'pending'


def map_therundown_status_id(status_str: str) -> int:
    """映射到状态ID (1=未开始, 2=进行中, 3=已结束)"""
    if not status_str:
        return 1
    
    status = status_str.upper()
    if 'SCHEDULED' in status:
        return 1
    elif 'PROGRESS' in status or 'HALF' in status or 'QUARTER' in status:
        return 2
    elif 'FINAL' in status:
        return 3
    return 1


# 测试函数
if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO)
    
    client = TheRundownClient()
    
    print("=== Testing TheRundown API (RapidAPI) ===")
    print(f"API Key configured: {'Yes' if client.api_key else 'No'}")
    print(f"Base URL: {client.base_url}")
    
    # 测试连接
    if client.test_connection():
        # 测试获取今天的比赛
        events = client.get_events()
        if events:
            print(f"\n✅ Successfully fetched {len(events)} events")
            games = normalize_therundown_events(events)
            print(f"✅ Normalized {len(games)} games")
            
            if games:
                print("\n=== Sample Game ===")
                game = games[0]
                print(f"ID: {game['gameId'][:16]}...")
                print(f"Match: {game['awayName']} @ {game['homeName']}")
                print(f"Status: {game['gameStatus']} (ID: {game['gameStatusId']})")
                print(f"Score: {game['awayScore']} - {game['homeScore']}")
                if game['odds']['home'] > 0:
                    print(f"Odds: Home {game['odds']['home']:.2f}, Away {game['odds']['away']:.2f}")
                else:
                    print("Odds: Not available")
                print(f"Venue: {game['venue']}")
        else:
            print("\n❌ Failed to fetch events")
    else:
        print("\n❌ Connection test failed")
