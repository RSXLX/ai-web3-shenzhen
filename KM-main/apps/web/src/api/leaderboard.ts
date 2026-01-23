/**
 * 排行榜 API
 * 获取交易者排名数据
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// ============================================
// 前端类型定义（展示用）
// ============================================

export interface TraderRank {
  rank: number;
  address: string;
  username?: string;
  pnl: number;
  winRate: number;
  trades: number;
  trend: number;
}

export interface LeaderboardResponse {
  ok: boolean;
  traders: TraderRank[];
  total: number;
  page: number;
  pageSize: number;
}

// ============================================
// 后端响应类型定义
// ============================================

interface BackendTraderRank {
  rank: number;
  address: string;
  username?: string;
  dollar_score: string;  // PNL (total_pnl)
  ref_score: string;
  pts_score: string;     // 交易次数
  multiplier: number;
  total: string;
}

interface BackendLeaderboardData {
  items: BackendTraderRank[];
  page: number;
  limit: number;
  total_users: number;
}

interface BackendLeaderboardResponse {
  success: boolean;
  data: BackendLeaderboardData;
}

// ============================================
// 映射函数
// ============================================

function mapBackendToFrontend(backend: BackendLeaderboardResponse): LeaderboardResponse {
  return {
    ok: backend.success,
    traders: backend.data.items.map(item => ({
      rank: item.rank,
      address: item.address,
      username: item.username,
      pnl: parseFloat(item.dollar_score) || 0,
      winRate: 0,  // 后端暂无此字段
      trades: parseInt(item.pts_score) || 0,
      trend: 0,    // 后端暂无此字段
    })),
    total: backend.data.total_users,
    page: backend.data.page,
    pageSize: backend.data.limit,
  };
}

// ============================================
// API 函数
// ============================================

/**
 * 获取排行榜数据
 * @param page 页码
 * @param pageSize 每页条数
 */
export async function getLeaderboard(
  _period: string = 'all',  // 保留参数但暂不使用（后端不支持）
  page: number = 1,
  pageSize: number = 20
): Promise<LeaderboardResponse> {
  try {
    const response = await fetch(
      `${API_BASE}/leaderboard?page=${page}&limit=${pageSize}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (response.ok) {
      const backendResponse: BackendLeaderboardResponse = await response.json();
      return mapBackendToFrontend(backendResponse);
    }
    
    // 如果 API 返回错误，返回空数据
    console.warn('Leaderboard API returned error:', response.status);
    return {
      ok: false,
      traders: [],
      total: 0,
      page,
      pageSize,
    };
  } catch (error) {
    console.error('Failed to fetch leaderboard:', error);
    return {
      ok: false,
      traders: [],
      total: 0,
      page,
      pageSize,
    };
  }
}

