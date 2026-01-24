/**
 * useOddsStream - 统一的赔率数据流管理 Composable
 * 
 * 功能：
 * 1. 通过 WebSocket 获取历史和实时赔率数据
 * 2. 自动断线重连并增量补充数据
 * 3. 支持订阅和取消订阅
 */

import { ref, computed, watch, onUnmounted, type Ref, type ComputedRef } from 'vue';

// 赔率数据点
export interface OddsTick {
  ts: string;
  home: number;
  away: number;
  period?: number;
  clock?: number;
}

// 配置选项
export interface UseOddsStreamOptions {
  autoConnect?: boolean;      // 是否自动连接
  autoSubscribe?: boolean;    // 连接后自动订阅
  includeHistory?: boolean;   // 订阅时是否包含历史
  reconnectInterval?: number; // 重连间隔（毫秒），默认 60000
  maxReconnectAttempts?: number; // 最大重连次数
  heartbeatInterval?: number; // 心跳间隔（毫秒）
}

// 返回值类型
export interface UseOddsStreamReturn {
  // 状态
  isConnected: Ref<boolean>;
  isLoading: Ref<boolean>;
  isSubscribed: Ref<boolean>;
  error: Ref<string | null>;
  
  // 数据
  oddsHistory: Ref<OddsTick[]>;
  latestOdds: ComputedRef<OddsTick | null>;
  
  // 方法
  connect: () => void;
  disconnect: () => void;
  subscribe: (options?: { includeHistory?: boolean }) => void;
  resubscribeSince: (since: string) => void;
}

export function useOddsStream(
  marketId: string | Ref<string>,
  options: UseOddsStreamOptions = {}
): UseOddsStreamReturn {
  const {
    autoConnect = true,
    autoSubscribe = true,
    includeHistory = true,
    reconnectInterval = 60000,  // 默认 60 秒（用户要求更长）
    maxReconnectAttempts = 10,
    heartbeatInterval = 30000,
  } = options;

  // 响应式 marketId
  const marketIdRef = computed(() => 
    typeof marketId === 'string' ? marketId : marketId.value
  );

  // 状态
  const isConnected = ref(false);
  const isLoading = ref(false);
  const isSubscribed = ref(false);
  const error = ref<string | null>(null);
  
  // 数据
  const oddsHistory = ref<OddsTick[]>([]);
  
  // 计算最新赔率
  const latestOdds = computed((): OddsTick | null => {
    if (oddsHistory.value.length === 0) return null;
    return oddsHistory.value[oddsHistory.value.length - 1] ?? null;
  });

  // 内部变量
  let ws: WebSocket | null = null;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let isManualClose = false;
  let lastReceivedTs: string | null = null;

  // 构建 WebSocket URL
  const getWsUrl = (): string => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = import.meta.env.VITE_WS_HOST || window.location.host;
    return `${protocol}//${host}/api/v1/sports/live/ws?market_id=${marketIdRef.value}`;
  };

  // 连接 WebSocket
  const connect = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      return;
    }

    isManualClose = false;
    isLoading.value = true;
    error.value = null;

    const wsUrl = getWsUrl();
    console.log('[useOddsStream] Connecting to:', wsUrl);

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('[useOddsStream] Connected');
      isConnected.value = true;
      isLoading.value = false;
      reconnectAttempts = 0;
      error.value = null;

      // 启动心跳
      startHeartbeat();

      // 自动订阅
      if (autoSubscribe) {
        subscribe({ includeHistory });
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleMessage(data);
      } catch (e) {
        console.error('[useOddsStream] Parse error:', e);
      }
    };

    ws.onerror = (event) => {
      console.error('[useOddsStream] WebSocket error:', event);
      error.value = 'WebSocket 连接错误';
    };

    ws.onclose = (event) => {
      console.log('[useOddsStream] Disconnected:', event.code, event.reason);
      isConnected.value = false;
      isSubscribed.value = false;
      stopHeartbeat();

      // 自动重连
      if (!isManualClose && reconnectAttempts < maxReconnectAttempts) {
        // 使用更长的重连间隔（用户要求）
        const delay = Math.min(
          reconnectInterval * Math.pow(1.5, reconnectAttempts),
          300000 // 最大 5 分钟
        );
        reconnectAttempts++;
        console.log(`[useOddsStream] Reconnecting in ${delay/1000}s (attempt ${reconnectAttempts})`);

        reconnectTimer = setTimeout(() => {
          connect();
        }, delay);
      } else if (reconnectAttempts >= maxReconnectAttempts) {
        error.value = '连接失败，请刷新页面重试';
      }
    };
  };

  // 处理消息
  const handleMessage = (data: any) => {
    switch (data.kind) {
      case 'status':
        if (data.status === 'connected') {
          // 连接成功
        } else if (data.status === 'subscribed') {
          isSubscribed.value = true;
          isLoading.value = false;
        }
        break;

      case 'history':
        // 接收历史数据
        if (data.series && Array.isArray(data.series)) {
          if (data.incremental) {
            // 增量数据，追加
            oddsHistory.value.push(...data.series);
          } else {
            // 全量数据，替换
            oddsHistory.value = data.series;
          }
          
          // 更新最后接收时间
          if (data.series.length > 0) {
            lastReceivedTs = data.series[data.series.length - 1].ts;
          }
          
          console.log(`[useOddsStream] Received ${data.series.length} history points (incremental: ${!!data.incremental})`);
        }
        isLoading.value = false;
        break;

      case 'odds':
        // 实时赔率更新
        const tick: OddsTick = {
          ts: data.ts ? new Date(data.ts).toISOString() : new Date().toISOString(),
          home: data.home,
          away: data.away,
          period: data.period,
          clock: data.clock,
        };
        oddsHistory.value.push(tick);
        lastReceivedTs = tick.ts;
        break;

      case 'pong':
        // 心跳响应
        break;

      default:
        console.log('[useOddsStream] Unknown message kind:', data.kind);
    }
  };

  // 发送订阅请求
  const subscribe = (opts: { includeHistory?: boolean } = {}) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[useOddsStream] Cannot subscribe: not connected');
      return;
    }

    isLoading.value = true;
    const cmd = {
      type: 'subscribe',
      include_history: opts.includeHistory ?? true,
    };
    ws.send(JSON.stringify(cmd));
    console.log('[useOddsStream] Sent subscribe command');
  };

  // 断线重连时的增量订阅
  const resubscribeSince = (since: string) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[useOddsStream] Cannot resubscribe: not connected');
      return;
    }

    isLoading.value = true;
    const cmd = {
      type: 'subscribe_since',
      since,
    };
    ws.send(JSON.stringify(cmd));
    console.log('[useOddsStream] Sent subscribe_since command, since:', since);
  };

  // 断开连接
  const disconnect = () => {
    isManualClose = true;
    stopHeartbeat();
    
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (ws) {
      ws.close();
      ws = null;
    }

    isConnected.value = false;
    isSubscribed.value = false;
  };

  // 心跳
  const startHeartbeat = () => {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, heartbeatInterval);
  };

  const stopHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  // 监听 marketId 变化
  watch(marketIdRef, (newId, oldId) => {
    if (newId !== oldId && newId) {
      console.log('[useOddsStream] MarketId changed, reconnecting...');
      oddsHistory.value = [];
      lastReceivedTs = null;
      disconnect();
      if (autoConnect) {
        connect();
      }
    }
  });

  // 自动连接
  if (autoConnect && marketIdRef.value) {
    connect();
  }

  // 清理
  onUnmounted(() => {
    disconnect();
  });

  return {
    isConnected,
    isLoading,
    isSubscribed,
    error,
    oddsHistory,
    latestOdds,
    connect,
    disconnect,
    subscribe,
    resubscribeSince,
  };
}
