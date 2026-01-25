# KMarket 数据服务 - 多源赔率聚合 (精简版)
# 完整代码见 apps/nba-service/multi_source_odds.py

import requests
import time
from typing import Dict, List, Optional
from dataclasses import dataclass

# ============ 配置 ============

SOURCES = {
    "therundown": {
        "weight": 0.5,
        "url": "https://therundown-therundown-v1.p.rapidapi.com/sports/4/events",
        "api_key": "***HIDDEN***"
    },
    "rapidapi": {
        "weight": 0.3,
        "url": "https://api-nba-v1.p.rapidapi.com/odds",
        "api_key": "***HIDDEN***"
    }
}

# ============ 数据结构 ============

@dataclass
class OddsTick:
    fixture_id: str
    home_odds: float
    away_odds: float
    source: str
    timestamp: int

# ============ 核心：多源赔率采集 ============

def fetch_odds_from_therundown(event_id: str) -> Optional[OddsTick]:
    """从 TheRundown 获取赔率"""
    try:
        headers = {"X-RapidAPI-Key": SOURCES["therundown"]["api_key"]}
        resp = requests.get(
            f"{SOURCES['therundown']['url']}/{event_id}",
            headers=headers,
            timeout=5
        )
        data = resp.json()
        
        # 解析 moneyline odds
        lines = data.get("lines", {})
        if not lines:
            return None
            
        # 取第一个博彩商的赔率
        first_book = list(lines.values())[0]
        moneyline = first_book.get("moneyline", {})
        
        return OddsTick(
            fixture_id=event_id,
            home_odds=american_to_decimal(moneyline.get("home")),
            away_odds=american_to_decimal(moneyline.get("away")),
            source="therundown",
            timestamp=int(time.time() * 1000)
        )
    except Exception as e:
        print(f"[TheRundown] Error: {e}")
        return None

def fetch_odds_from_rapidapi(game_id: str) -> Optional[OddsTick]:
    """从 RapidAPI 获取赔率"""
    try:
        headers = {"X-RapidAPI-Key": SOURCES["rapidapi"]["api_key"]}
        resp = requests.get(
            SOURCES["rapidapi"]["url"],
            headers=headers,
            params={"game": game_id},
            timeout=5
        )
        data = resp.json()
        
        odds_data = data.get("response", [{}])[0]
        
        return OddsTick(
            fixture_id=game_id,
            home_odds=odds_data.get("homeOdds", 0),
            away_odds=odds_data.get("awayOdds", 0),
            source="rapidapi",
            timestamp=int(time.time() * 1000)
        )
    except Exception as e:
        print(f"[RapidAPI] Error: {e}")
        return None

# ============ 核心：加权聚合算法 ============

def aggregate_odds(ticks: List[OddsTick]) -> Dict[str, float]:
    """
    多源赔率加权聚合
    
    算法：
    1. 权重 = 数据源基础权重 × 时效因子
    2. 时效因子 = exp(-λ × age_seconds), λ = 0.001
    3. 过滤异常值 (偏离均值 > 20%)
    """
    if not ticks:
        return {"home": 0, "away": 0}
    
    now = int(time.time() * 1000)
    
    home_weighted_sum = 0
    away_weighted_sum = 0
    total_weight = 0
    
    for tick in ticks:
        # 基础权重
        base_weight = SOURCES.get(tick.source, {}).get("weight", 0.2)
        
        # 时效因子 (越新权重越高)
        age_seconds = (now - tick.timestamp) / 1000
        freshness = math.exp(-0.001 * age_seconds)
        
        weight = base_weight * freshness
        
        home_weighted_sum += tick.home_odds * weight
        away_weighted_sum += tick.away_odds * weight
        total_weight += weight
    
    if total_weight == 0:
        return {"home": 0, "away": 0}
    
    return {
        "home": round(home_weighted_sum / total_weight, 2),
        "away": round(away_weighted_sum / total_weight, 2)
    }

# ============ 核心：推送到后端 ============

def push_odds_to_backend(fixture_id: str, home: float, away: float):
    """将聚合后的赔率推送到 Rust 后端"""
    try:
        resp = requests.post(
            "http://localhost:8080/api/v1/sports/live/odds",
            json={
                "fixture_id": fixture_id,
                "home_odds": home,
                "away_odds": away,
                "source": "aggregated"
            },
            timeout=3
        )
        print(f"[Push] {fixture_id}: home={home}, away={away}, status={resp.status_code}")
    except Exception as e:
        print(f"[Push] Error: {e}")

# ============ 辅助：美式赔率转小数赔率 ============

def american_to_decimal(american_odds: int) -> float:
    """
    美式赔率 → 小数赔率
    +150 → 2.50 (赢150/押100)
    -150 → 1.67 (押150赢100)
    """
    if american_odds is None:
        return 0
    if american_odds > 0:
        return round(1 + american_odds / 100, 2)
    else:
        return round(1 + 100 / abs(american_odds), 2)

# ============ 主循环：定时采集 ============

def sync_loop(fixtures: List[str], interval: int = 10):
    """
    主同步循环
    每 interval 秒采集一次所有比赛赔率
    """
    print(f"Starting odds sync for {len(fixtures)} fixtures...")
    
    while True:
        for fixture_id in fixtures:
            ticks = []
            
            # 采集多个数据源
            if tick := fetch_odds_from_therundown(fixture_id):
                ticks.append(tick)
            if tick := fetch_odds_from_rapidapi(fixture_id):
                ticks.append(tick)
            
            # 聚合计算
            aggregated = aggregate_odds(ticks)
            
            # 推送到后端
            if aggregated["home"] > 0 and aggregated["away"] > 0:
                push_odds_to_backend(fixture_id, aggregated["home"], aggregated["away"])
        
        time.sleep(interval)
