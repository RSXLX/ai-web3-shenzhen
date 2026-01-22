"""
多源赔率聚合器 - 增强版

解决的问题:
1. TheRundown API 限额问题 - 增加免费数据源
2. 赔率匹配不一致 - 统一 match_id 策略
3. 数据验证缺失 - 添加隐含概率检查
4. 数据源单一 - 聚合多个免费数据源

支持的数据源:
- Polymarket (预测市场，免费)
- Odds API (免费层，每月500请求)
- ESPN (无赔率但有比赛数据)
"""

import os
import requests
import logging
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timezone, timedelta
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class NormalizedOdds:
    """标准化的赔率数据结构"""
    match_id: str           # 统一的比赛ID: {date}_{home_team_id}_{away_team_id}
    home_odds: float        # 主队欧洲盘赔率
    away_odds: float        # 客队欧洲盘赔率
    home_team: str          # 主队名称
    away_team: str          # 客队名称
    source: str             # 数据来源
    confidence: float       # 匹配置信度 (0-1)
    timestamp: datetime     # 获取时间
    extra: Dict             # 额外数据
    
    def is_valid(self) -> bool:
        """验证赔率合理性"""
        # 规则1: 赔率 >= 1.01
        if self.home_odds < 1.01 or self.away_odds < 1.01:
            return False
        
        # 规则2: 隐含概率和 <= 115% (含利润)
        implied_sum = (1/self.home_odds) + (1/self.away_odds)
        if implied_sum > 1.15 or implied_sum < 0.90:
            logger.warning(f"赔率异常: 隐含概率={implied_sum:.2%}, H={self.home_odds}, A={self.away_odds}")
            return False
        
        # 规则3: 赔率不超过50 (NBA一般不超10)
        if self.home_odds > 50 or self.away_odds > 50:
            return False
        
        return True


class OddsAPIClient:
    """The Odds API 客户端 (免费层: 500请求/月)"""
    
    def __init__(self):
        self.api_key = os.environ.get('ODDS_API_KEY', '')
        self.base_url = 'https://api.the-odds-api.com/v4'
        self.sport = 'basketball_nba'
    
    def get_odds(self, markets: str = 'h2h') -> List[Dict]:
        """获取NBA赔率"""
        if not self.api_key:
            logger.debug("ODDS_API_KEY not set, skipping Odds API")
            return []
        
        url = f"{self.base_url}/sports/{self.sport}/odds"
        params = {
            'apiKey': self.api_key,
            'regions': 'us',
            'markets': markets,
            'oddsFormat': 'decimal'
        }
        
        try:
            response = requests.get(url, params=params, timeout=10)
            if response.ok:
                data = response.json()
                logger.info(f"Odds API: fetched {len(data)} events, remaining: {response.headers.get('x-requests-remaining')}")
                return data
            logger.warning(f"Odds API error: {response.status_code}")
        except Exception as e:
            logger.error(f"Odds API request failed: {e}")
        return []


class PolymarketOddsProvider:
    """Polymarket 赔率提供者 (免费，无限制)"""
    
    def __init__(self):
        self.gamma_url = "https://gamma-api.polymarket.com"
        self.clob_url = "https://clob.polymarket.com"
    
    def get_nba_odds(self) -> List[Dict]:
        """获取NBA赔率"""
        try:
            # 使用 tag_slug 获取 NBA 事件
            response = requests.get(
                f"{self.gamma_url}/events",
                params={
                    "tag_slug": "nba",
                    "active": "true",
                    "closed": "false",
                    "limit": 50
                },
                timeout=10
            )
            
            if not response.ok:
                return []
            
            events = response.json()
            if not isinstance(events, list):
                return []
            
            results = []
            for event in events:
                title = event.get('title', '')
                markets = event.get('markets', [])
                
                for market in markets:
                    question = market.get('question', '')
                    outcomes = market.get('outcomes', '').split(',') if market.get('outcomes') else []
                    outcome_prices = market.get('outcomePrices', '').split(',') if market.get('outcomePrices') else []
                    
                    # 尝试解析为主客场赔率
                    if len(outcomes) >= 2 and len(outcome_prices) >= 2:
                        try:
                            home_price = float(outcome_prices[0])
                            away_price = float(outcome_prices[1])
                            
                            if home_price > 0 and away_price > 0:
                                results.append({
                                    'title': title,
                                    'question': question,
                                    'home_team': outcomes[0].strip('" '),
                                    'away_team': outcomes[1].strip('" '),
                                    'home_price': home_price,
                                    'away_price': away_price,
                                    'home_odds': round(1/home_price, 2) if home_price > 0.01 else 0,
                                    'away_odds': round(1/away_price, 2) if away_price > 0.01 else 0,
                                    'event_id': event.get('id'),
                                    'market_id': market.get('id'),
                                    'source': 'polymarket'
                                })
                        except (ValueError, ZeroDivisionError):
                            continue
            
            logger.info(f"Polymarket: fetched {len(results)} NBA markets")
            return results
            
        except Exception as e:
            logger.error(f"Polymarket request failed: {e}")
            return []


class ESPNOddsEstimator:
    """ESPN 赔率估算器 (基于历史战绩估算)"""
    
    def __init__(self):
        self.base_url = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
    
    def estimate_odds_from_record(self, home_wins: int, home_losses: int,
                                   away_wins: int, away_losses: int,
                                   home_advantage: float = 0.03) -> Tuple[float, float]:
        """根据战绩估算赔率"""
        # 计算胜率
        home_games = home_wins + home_losses
        away_games = away_wins + away_losses
        
        if home_games == 0 or away_games == 0:
            return 2.0, 2.0  # 默认均衡赔率
        
        home_win_rate = home_wins / home_games
        away_win_rate = away_wins / away_games
        
        # 简单模型: 考虑主场优势
        home_prob = (home_win_rate + home_advantage) / (home_win_rate + away_win_rate + home_advantage)
        away_prob = 1 - home_prob
        
        # 添加博彩公司利润 (约5%)
        margin = 1.05
        
        home_odds = round(margin / home_prob, 2) if home_prob > 0 else 10.0
        away_odds = round(margin / away_prob, 2) if away_prob > 0 else 10.0
        
        return home_odds, away_odds


class MultiSourceOddsAggregator:
    """多源赔率聚合器"""
    
    def __init__(self):
        self.polymarket = PolymarketOddsProvider()
        self.odds_api = OddsAPIClient()
        self.espn_estimator = ESPNOddsEstimator()
        
        # NBA 球队映射表
        self.team_aliases = self._load_team_aliases()
    
    def _load_team_aliases(self) -> Dict[str, str]:
        """加载球队别名映射"""
        return {
            # 完整名称 -> 标准ID
            'lakers': '1610612747', 'los angeles lakers': '1610612747', 'la lakers': '1610612747',
            'clippers': '1610612746', 'los angeles clippers': '1610612746', 'la clippers': '1610612746',
            'warriors': '1610612744', 'golden state warriors': '1610612744',
            'celtics': '1610612738', 'boston celtics': '1610612738',
            'heat': '1610612748', 'miami heat': '1610612748',
            'bulls': '1610612741', 'chicago bulls': '1610612741',
            'nuggets': '1610612743', 'denver nuggets': '1610612743',
            'mavericks': '1610612742', 'dallas mavericks': '1610612742', 'mavs': '1610612742',
            'suns': '1610612756', 'phoenix suns': '1610612756',
            'nets': '1610612751', 'brooklyn nets': '1610612751',
            '76ers': '1610612755', 'philadelphia 76ers': '1610612755', 'sixers': '1610612755',
            'bucks': '1610612749', 'milwaukee bucks': '1610612749',
            'cavaliers': '1610612739', 'cleveland cavaliers': '1610612739', 'cavs': '1610612739',
            'knicks': '1610612752', 'new york knicks': '1610612752',
            'rockets': '1610612745', 'houston rockets': '1610612745',
            'spurs': '1610612759', 'san antonio spurs': '1610612759',
            'thunder': '1610612760', 'oklahoma city thunder': '1610612760', 'okc': '1610612760',
            'timberwolves': '1610612750', 'minnesota timberwolves': '1610612750', 'wolves': '1610612750',
            'pacers': '1610612754', 'indiana pacers': '1610612754',
            'hawks': '1610612737', 'atlanta hawks': '1610612737',
            'magic': '1610612753', 'orlando magic': '1610612753',
            'hornets': '1610612766', 'charlotte hornets': '1610612766',
            'pistons': '1610612765', 'detroit pistons': '1610612765',
            'wizards': '1610612764', 'washington wizards': '1610612764',
            'raptors': '1610612761', 'toronto raptors': '1610612761',
            'grizzlies': '1610612763', 'memphis grizzlies': '1610612763',
            'pelicans': '1610612740', 'new orleans pelicans': '1610612740',
            'kings': '1610612758', 'sacramento kings': '1610612758',
            'trail blazers': '1610612757', 'portland trail blazers': '1610612757', 'blazers': '1610612757',
            'jazz': '1610612762', 'utah jazz': '1610612762',
        }
    
    def resolve_team_id(self, team_name: str) -> Optional[str]:
        """解析球队名称到ID"""
        if not team_name:
            return None
        
        name = team_name.lower().strip()
        
        # 精确匹配
        if name in self.team_aliases:
            return self.team_aliases[name]
        
        # 模糊匹配
        for alias, team_id in self.team_aliases.items():
            if len(alias) >= 4 and (alias in name or name in alias):
                return team_id
        
        return None
    
    def generate_unified_match_id(self, home_team_id: str, away_team_id: str, 
                                   game_date: Optional[str] = None) -> str:
        """生成统一的比赛ID"""
        if not game_date:
            est = timezone(timedelta(hours=-5))
            game_date = datetime.now(est).strftime('%Y%m%d')
        else:
            game_date = game_date.replace('-', '')[:8]
        
        return f"{game_date}_{home_team_id}_{away_team_id}"
    
    def fetch_all_odds(self) -> List[NormalizedOdds]:
        """从所有来源获取赔率"""
        all_odds = []
        
        # 1. Polymarket (优先，免费无限)
        try:
            pm_odds = self.polymarket.get_nba_odds()
            for item in pm_odds:
                home_id = self.resolve_team_id(item.get('home_team', ''))
                away_id = self.resolve_team_id(item.get('away_team', ''))
                
                if home_id and away_id:
                    odds = NormalizedOdds(
                        match_id=self.generate_unified_match_id(home_id, away_id),
                        home_odds=item.get('home_odds', 0),
                        away_odds=item.get('away_odds', 0),
                        home_team=item.get('home_team', ''),
                        away_team=item.get('away_team', ''),
                        source='polymarket',
                        confidence=0.7,  # 预测市场置信度
                        timestamp=datetime.now(timezone.utc),
                        extra={
                            'event_id': item.get('event_id'),
                            'market_id': item.get('market_id'),
                            'home_price': item.get('home_price'),
                            'away_price': item.get('away_price'),
                        }
                    )
                    if odds.is_valid():
                        all_odds.append(odds)
        except Exception as e:
            logger.error(f"Polymarket fetch error: {e}")
        
        # 2. The Odds API (免费层500次/月)
        try:
            api_odds = self.odds_api.get_odds()
            for event in api_odds:
                # 解析球队
                home_team = event.get('home_team', '')
                away_team = event.get('away_team', '')
                home_id = self.resolve_team_id(home_team)
                away_id = self.resolve_team_id(away_team)
                
                if not home_id or not away_id:
                    continue
                
                # 获取赔率（取平均值）
                bookmakers = event.get('bookmakers', [])
                home_odds_list = []
                away_odds_list = []
                
                for bm in bookmakers:
                    markets = bm.get('markets', [])
                    for m in markets:
                        if m.get('key') == 'h2h':
                            outcomes = m.get('outcomes', [])
                            for o in outcomes:
                                if o.get('name') == home_team:
                                    home_odds_list.append(o.get('price', 0))
                                elif o.get('name') == away_team:
                                    away_odds_list.append(o.get('price', 0))
                
                if home_odds_list and away_odds_list:
                    odds = NormalizedOdds(
                        match_id=self.generate_unified_match_id(home_id, away_id),
                        home_odds=sum(home_odds_list) / len(home_odds_list),
                        away_odds=sum(away_odds_list) / len(away_odds_list),
                        home_team=home_team,
                        away_team=away_team,
                        source='odds_api',
                        confidence=0.95,  # 专业博彩公司置信度高
                        timestamp=datetime.now(timezone.utc),
                        extra={
                            'event_id': event.get('id'),
                            'bookmakers_count': len(bookmakers)
                        }
                    )
                    if odds.is_valid():
                        all_odds.append(odds)
        except Exception as e:
            logger.error(f"Odds API fetch error: {e}")
        
        logger.info(f"MultiSource aggregated {len(all_odds)} valid odds records")
        return all_odds
    
    def get_best_odds_for_match(self, home_team_id: str, away_team_id: str, 
                                 game_date: Optional[str] = None) -> Optional[NormalizedOdds]:
        """获取特定比赛的最佳赔率"""
        all_odds = self.fetch_all_odds()
        match_id = self.generate_unified_match_id(home_team_id, away_team_id, game_date)
        
        # 查找匹配的赔率
        matching = [o for o in all_odds if o.match_id == match_id]
        
        if not matching:
            return None
        
        # 返回置信度最高的
        return max(matching, key=lambda x: x.confidence)


# 测试
if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(levelname)s - %(message)s')
    
    print("=" * 70)
    print("多源赔率聚合器测试")
    print("=" * 70)
    
    aggregator = MultiSourceOddsAggregator()
    
    # 获取所有赔率
    all_odds = aggregator.fetch_all_odds()
    
    print(f"\n获取到 {len(all_odds)} 条有效赔率")
    
    if all_odds:
        print("\n前5条赔率:")
        for odds in all_odds[:5]:
            print(f"  {odds.home_team} vs {odds.away_team}")
            print(f"    Home: {odds.home_odds:.2f}, Away: {odds.away_odds:.2f}")
            print(f"    Source: {odds.source}, Confidence: {odds.confidence:.0%}")
            print(f"    Match ID: {odds.match_id}")
            print()
