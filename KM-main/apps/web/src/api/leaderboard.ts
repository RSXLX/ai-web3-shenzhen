/**
 * 排行榜 API
 * 获取交易者排名数据
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// 类型定义
export interface TraderRank {
  rank: number;
  address: string;
  pnl: number;
  winRate: number;
  trades: number;
  trend: number; // 正数上升，负数下降，0 无变化
}

export interface LeaderboardResponse {
  ok: boolean;
  traders: TraderRank[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 获取排行榜数据
 * @param period 时间周期: 'today' | 'week' | 'month' | 'all'
 * @param page 页码
 * @param pageSize 每页条数
 */
export async function getLeaderboard(
  period: string = 'all',
  page: number = 1,
  pageSize: number = 20
): Promise<LeaderboardResponse> {
  try {
    const response = await fetch(
      `${API_BASE}/leaderboard?period=${period}&page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (response.ok) {
      return await response.json();
    }
    
    // 如果 API 不可用，返回模拟数据
    return generateMockData(period, page, pageSize);
  } catch (error) {
    console.error('Failed to fetch leaderboard:', error);
    return generateMockData(period, page, pageSize);
  }
}

/**
 * 生成模拟数据
 */
function generateMockData(period: string, page: number, pageSize: number): LeaderboardResponse {
  const mockTraders: TraderRank[] = [];
  const startRank = (page - 1) * pageSize + 1;
  
  for (let i = 0; i < pageSize; i++) {
    const rank = startRank + i;
    const baseMultiplier = period === 'today' ? 0.1 : period === 'week' ? 0.3 : period === 'month' ? 0.6 : 1;
    
    mockTraders.push({
      rank,
      address: generateRandomAddress(),
      pnl: Math.round((15000 - rank * 200 + Math.random() * 500) * baseMultiplier * 100) / 100,
      winRate: Math.round((75 - rank * 0.5 + Math.random() * 10) * 10) / 10,
      trades: Math.floor(300 - rank * 5 + Math.random() * 50),
      trend: Math.floor(Math.random() * 11) - 5 // -5 到 +5
    });
  }

  return {
    ok: true,
    traders: mockTraders,
    total: 100,
    page,
    pageSize
  };
}

/**
 * 生成随机钱包地址
 */
function generateRandomAddress(): string {
  const chars = '0123456789abcdef';
  let address = '0x';
  for (let i = 0; i < 40; i++) {
    address += chars[Math.floor(Math.random() * chars.length)];
  }
  return address;
}
