
import requests
import logging
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

class PolymarketClient:
    """Polymarket API Client (Gamma API for Sports)"""
    
    def __init__(self):
        self.gamma_url = "https://gamma-api.polymarket.com"
        self.clob_url = "https://clob.polymarket.com"
        
    def _get(self, url: str, params: Dict = None) -> Optional[Any]:
        try:
            response = requests.get(url, params=params, timeout=10)
            if response.ok:
                return response.json()
            logger.error(f"Polymarket API error: {response.status_code} - {response.text[:200]}")
        except Exception as e:
            logger.error(f"Polymarket request failed: {e}")
        return None

    def get_nba_events(self, limit: int = 20) -> List[Dict]:
        """Fetch NBA events using tag_slug filter"""
        endpoint = f"{self.gamma_url}/events"
        params = {
            "tag_slug": "nba",
            "active": "true",
            "closed": "false",
            "limit": limit
        }
        data = self._get(endpoint, params)
        if isinstance(data, list):
            return data
        return []
    
    def get_sports_events(self, tag_slug: str = "nba", limit: int = 20) -> List[Dict]:
        """Fetch sports events by tag slug (nba, nfl, mlb, etc.)"""
        endpoint = f"{self.gamma_url}/events"
        params = {
            "tag_slug": tag_slug,
            "active": "true",
            "closed": "false",
            "limit": limit
        }
        data = self._get(endpoint, params)
        if isinstance(data, list):
            return data
        return []

    def get_nba_teams(self, limit: int = 50) -> List[Dict]:
        """Fetch NBA teams"""
        endpoint = f"{self.gamma_url}/teams"
        params = {
            "league": "NBA",
            "limit": limit
        }
        data = self._get(endpoint, params)
        if isinstance(data, list):
            return data
        return []
    
    def get_teams_by_league(self, league: str = "NBA") -> List[Dict]:
        """Fetch teams by league name"""
        endpoint = f"{self.gamma_url}/teams"
        params = {"league": league}
        data = self._get(endpoint, params)
        if isinstance(data, list):
            return data
        return []

    def get_market_price(self, token_id: str) -> Optional[float]:
        """Get price for a specific outcome token (CLOB)"""
        if not token_id:
            return None
            
        endpoint = f"{self.clob_url}/price"
        params = {"token_id": token_id, "side": "buy"}
        
        data = self._get(endpoint, params)
        
        if data and "price" in data:
            try:
                return float(data["price"])
            except:
                pass
        return None

    def search_events(self, query: str, limit: int = 20) -> List[Dict]:
        """Search events by query string"""
        endpoint = f"{self.gamma_url}/events"
        params = {
            "q": query,
            "limit": limit,
            "closed": "false"
        }
        data = self._get(endpoint, params)
        if isinstance(data, list):
            return data
        return []
    
    def search_sports_events(self, query: str, limit: int = 20) -> List[Dict]:
        """Search for sports-related events using tag_slug"""
        # First try to get events with sports tag
        events = self.get_sports_events("nba", limit)
        if events:
            return events
        
        # Fallback to search with filtering
        all_events = self.search_events(query, limit * 2)
        
        # NBA team names for filtering
        nba_teams = [
            'lakers', 'warriors', 'celtics', 'heat', 'bulls', 'nuggets',
            'mavericks', 'mavs', 'suns', 'clippers', 'nets', '76ers', 'sixers', 'bucks',
            'cavaliers', 'cavs', 'knicks', 'rockets', 'spurs', 'thunder', 'timberwolves',
            'pacers', 'hawks', 'magic', 'hornets', 'pistons', 'wizards',
            'raptors', 'grizzlies', 'pelicans', 'kings', 'blazers', 'jazz'
        ]
        
        sports_events = []
        for event in all_events:
            title = event.get('title', '').lower()
            # Check if contains team name
            if any(team in title for team in nba_teams):
                sports_events.append(event)
        
        return sports_events[:limit]
        
    @staticmethod
    def price_to_odds(price: float) -> float:
        """Convert Polymarket price (probability) to Decimal Odds"""
        if price <= 0 or price >= 1:
            return 0.0
        return round(1.0 / price, 2)

    def get_sports_tags(self) -> List[Dict]:
        """Get all sports tags"""
        endpoint = f"{self.gamma_url}/sports"
        data = self._get(endpoint)
        if isinstance(data, list):
            return data
        return []

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    client = PolymarketClient()
    
if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    client = PolymarketClient()
    
    print("Fetching NBA events...")
    events = client.get_nba_events()
    print(f"Found {len(events)} events")
    
    if events:
        e = events[0]
        print(f"Sample Event: {e.get('title')}")
        markets = e.get('markets', [])
        if markets:
            m = markets[0]
            print(f"Question: {m.get('question')}")
            # Try to distinguish between Gamma price and CLOB price
            # Gamma usually provides 'outcomePrices' based on AMM or last trade
            print(f"Outcome Prices (Gamma): {m.get('outcomePrices')}")
            
            # Fetch real-time CLOB price if token exists
            if m.get('clobTokenIds'):
                token_id = m['clobTokenIds'][0]
                print(f"Fetching CLOB price for token {token_id}...")
                p = client.get_market_price(token_id)
                print(f"CLOB Price: {p} (Odds: {client.price_to_odds(p if p else 0)})")
