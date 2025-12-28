/**
 * 体育赛事实时数据 API
 * 提供市场详情获取和 SSE 实时流连接
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// ============================================
// 类型定义
// ============================================

/** 实时视图响应 */
export interface LiveViewResponse {
  ok: boolean;
  fixture_id: string;
  market_id: string;
  title: string;
  teams: {
    home: { name: string };
    away: { name: string };
  };
  homeCode?: number;
  awayCode?: number;
  odds: {
    home: number;
    away: number;
  };
  preOdds: {
    home: number;
    away: number;
  };
  liveOdds: {
    home: number;
    away: number;
  };
  status: 'pre' | 'live' | 'final';
  kickoff_time?: string;
  end_time?: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: number;
  awayTeamId?: number;
  homeScore: number;
  awayScore: number;
  simStartedAt?: string;
  simEndsAt?: string;
  elapsedSecs: number;
}

/** SSE 更新消息 */
export interface SSEUpdateMessage {
  kind: 'odds' | 'scores' | 'event';
  fixture_id: string;
  ts: number;
  home?: number;
  away?: number;
  draw?: number;
  period?: number;
  clock?: number;
  type?: string;
}

// ============================================
// API 函数
// ============================================

/**
 * 获取市场实时视图
 * @param marketId 市场 ID 或比赛 ID
 */
export async function getLiveView(marketId: string): Promise<LiveViewResponse> {
  const response = await fetch(`${API_BASE}/sports/live/view?market_id=${marketId}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.error || '获取市场详情失败');
  }

  return result;
}

/**
 * 创建 SSE 实时流连接
 * @param marketId 市场 ID
 * @param onMessage 消息回调
 * @param onError 错误回调（可选）
 * @returns 关闭连接的函数
 */
export function createLiveStream(
  marketId: string,
  onMessage: (data: SSEUpdateMessage) => void,
  onError?: (error: Event) => void
): () => void {
  const url = `${API_BASE}/sports/live/stream?market_id=${marketId}`;
  const eventSource = new EventSource(url, { withCredentials: true });

  // 监听 update 事件
  eventSource.addEventListener('update', (event) => {
    try {
      const data: SSEUpdateMessage = JSON.parse(event.data);
      onMessage(data);
    } catch (e) {
      console.error('SSE 解析错误:', e);
    }
  });

  // 错误处理
  eventSource.onerror = (event) => {
    console.error('SSE 连接错误:', event);
    onError?.(event);
  };

  // 连接打开
  eventSource.onopen = () => {
    console.log('SSE 连接已建立:', marketId);
  };

  // 返回关闭函数
  return () => {
    console.log('SSE 连接关闭:', marketId);
    eventSource.close();
  };
}

/**
 * 获取历史赔率数据
 * @param marketId 市场 ID
 * @param limit 数据条数限制
 */
export async function getHistoryOdds(
  marketId: string,
  limit: number = 500
): Promise<{
  ok: boolean;
  match_id: string;
  series: Array<{
    ts: string;
    home: number;
    away: number;
    period?: number;
    clock?: number;
  }>;
}> {
  const response = await fetch(
    `${API_BASE}/sports/live/history/odds?market_id=${marketId}&limit=${limit}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

  return await response.json();
}
