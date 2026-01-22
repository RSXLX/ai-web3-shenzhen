
const NBA_SERVICE_URL = import.meta.env.VITE_NBA_SERVICE_URL || 'http://localhost:5005';

export interface PolymarketEvent {
  id: string;
  title: string;
  description?: string;
  markets: Array<{
    id: string;
    question: string;
    outcomes: string[];
    outcomePrices: string[];
    clobTokenIds: string[];
  }>;
}

/**
 * 获取 Polymarket 体育赛事
 * @param sport 体育类型标签 (nba, nfl, mlb, etc.)
 * @param limit 条数
 */
export async function getPolymarketEvents(sport: string = 'nba', limit: number = 10): Promise<PolymarketEvent[]> {
    try {
        const url = `${NBA_SERVICE_URL}/api/polymarket/events?sport=${encodeURIComponent(sport)}&limit=${limit}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            console.warn('Polymarket API request failed, using fallback mock data');
            return getMockPolymarketEvents();
        }
        
        const result = await response.json();
        if (result.success && result.data && result.data.length > 0) {
            return result.data;
        }
        
        console.warn('Polymarket API returned empty data, using fallback');
        return getMockPolymarketEvents();
    } catch (error) {
        console.warn('Polymarket API error, using fallback mock data:', error);
        return getMockPolymarketEvents();
    }
}

/**
 * Fallback mock data when API is unavailable
 */
function getMockPolymarketEvents(): PolymarketEvent[] {
    return [
        {
            id: 'poly_mock_1',
            title: 'Lakers vs Warriors Winner?',
            markets: [{
                id: 'm_1',
                question: 'Who will win?',
                outcomes: ['Lakers', 'Warriors'],
                outcomePrices: ['0.45', '0.55'],
                clobTokenIds: []
            }]
        }
    ];
}

/**
 * 概率转赔率
 * P = 0.5 -> Odds = 2.0
 */
export function probToOdds(prob: number): number {
    if (prob <= 0.01) return 100;
    if (prob >= 0.99) return 1.01;
    return Math.round((1 / prob) * 100) / 100;
}
