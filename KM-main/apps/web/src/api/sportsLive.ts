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
  id?: number;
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
  kind: 'odds' | 'scores' | 'event' | 'status';
  fixture_id?: string;
  ts?: number;
  home?: number;
  away?: number;
  draw?: number;
  period?: number;
  clock?: number;
  type?: string;
  status?: 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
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
  
  let eventSource: EventSource | null = null;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let isManualClose = false;
  const maxReconnectDelay = 30000; // 最大重连间隔 30s
  
  // 连接状态类型（仅用于回调通知）
  type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
  let _lastStatus: ConnectionStatus = 'connecting'; // 前缀下划线表示故意未使用
  void _lastStatus; // 消除 TS6133 警告
  
  const connect = () => {
    if (isManualClose) return;
    
    eventSource = new EventSource(url, { withCredentials: true });
    
    // 监听 update 事件
    eventSource.addEventListener('update', (event) => {
      try {
        const data: SSEUpdateMessage = JSON.parse(event.data);
        onMessage(data);
      } catch (e) {
        console.error('SSE 解析错误:', e);
      }
    });
    
    // 连接打开
    eventSource.onopen = () => {
      console.log('SSE 连接已建立:', marketId);
      _lastStatus = 'connected';
      reconnectAttempts = 0; // 重置重连计数
      // 可选：通知组件连接已恢复
      onMessage({ kind: 'status', status: 'connected' } as any);
    };
    
    // 错误处理 - 添加自动重连
    eventSource.onerror = (event) => {
      console.error('SSE 连接错误:', event);
      _lastStatus = 'disconnected';
      eventSource?.close();
      
      // 通知组件断开
      onMessage({ kind: 'status', status: 'disconnected' } as any);
      onError?.(event);
      
      // 指数退避重连
      if (!isManualClose) {
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), maxReconnectDelay);
        reconnectAttempts++;
        _lastStatus = 'reconnecting';
        console.log(`SSE 将在 ${delay}ms 后重连 (尝试 #${reconnectAttempts})`);
        
        reconnectTimer = setTimeout(() => {
          console.log('SSE 尝试重连...');
          connect();
        }, delay);
      }
    };
  };
  
  // 初始连接
  connect();

  // 返回关闭函数
  return () => {
    console.log('SSE 连接关闭:', marketId);
    isManualClose = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
    }
    eventSource?.close();
  };
}

/**
 * 创建 WebSocket 实时连接（推荐）
 * @param marketId 市场 ID
 * @param onMessage 消息回调
 * @param onError 错误回调（可选）
 * @returns 关闭连接的函数
 */
export function createLiveWebSocket(
  marketId: string,
  onMessage: (data: SSEUpdateMessage) => void,
  onError?: (error: Event) => void
): () => void {
  // 构建 WebSocket URL
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = import.meta.env.VITE_WS_HOST || window.location.host;
  const wsUrl = `${protocol}//${host}/api/v1/sports/live/ws?market_id=${marketId}`;
  
  let ws: WebSocket | null = null;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let isManualClose = false;
  const maxReconnectDelay = 30000;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  
  const connect = () => {
    if (isManualClose) return;
    
    // console.log('WebSocket 正在连接:', wsUrl);
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      // console.log('WebSocket 连接已建立:', marketId);
      reconnectAttempts = 0;
      onMessage({ kind: 'status', status: 'connected' });
      
      // 启动心跳
      heartbeatTimer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 30000);
    };
    
    ws.onmessage = (event) => {
      try {
        const data: SSEUpdateMessage = JSON.parse(event.data);
        onMessage(data);
      } catch (e) {
        // console.error('WebSocket 解析错误:', e, event.data);
      }
    };
    
    ws.onerror = (event) => {
      // console.error('WebSocket 连接错误:', event);
      onError?.(event);
    };
    
    ws.onclose = (_event) => {
      // console.log('WebSocket 连接关闭:', event.code, event.reason);
      
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      
      onMessage({ kind: 'status', status: 'disconnected' });
      
      // 自动重连
      if (!isManualClose) {
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), maxReconnectDelay);
        reconnectAttempts++;
        // console.log(`WebSocket 将在 ${delay}ms 后重连 (尝试 #${reconnectAttempts})`);
        
        onMessage({ kind: 'status', status: 'reconnecting' });
        
        reconnectTimer = setTimeout(() => {
          // console.log('WebSocket 尝试重连...');
          connect();
        }, delay);
      }
    };
  };
  
  // 初始连接
  connect();
  
  // 返回关闭函数
  return () => {
    // console.log('WebSocket 连接关闭:', marketId);
    isManualClose = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
    }
    ws?.close();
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
    `${API_BASE}/sports/history/odds?market_id=${marketId}&limit=${limit}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

  return await response.json();
}
