/**
 * 签到奖励相关 API
 */

const API_BASE = '/api/v1';

// ==================== 接口类型定义 ====================

export interface RewardsConfig {
  dailyAmount: number;
  paused: boolean;
  network: string;
}

export interface CheckinResult {
  checkedToday: boolean;
  canClaim: boolean;
  amount: number;
  streak: number;
  multiplier: number;
  actualAmount: number;
  claimId?: number;
  status?: string;
  submitted?: boolean;
}

export interface CheckinStatus {
  checkedToday: boolean;
  streak: number;
  multiplier: number;
  actualAmount: number;
  canClaim: boolean;
  claimedToday: boolean;
  latestClaim?: {
    id: number;
    status: string;
    txHash?: string;
    createdAt: string;
  };
}

export interface ClaimResult {
  claimId: number;
  status: string;
  txHash?: string;
  submitted?: boolean;
}

export interface ClaimStatusResult {
  claim: {
    id: number;
    status: string;
    txHash?: string;
    error?: string;
    createdAt: string;
  } | null;
}

export interface CalendarData {
  checkins: Record<string, boolean>;
  currentStreak: number;
  totalCheckins: number;
}

export interface CheckinHistory {
  checkins: string[];
}

// ==================== 辅助函数 ====================

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('userToken');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorMessage = `请求失败 (${response.status})`;
    try {
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const error = await response.json();
        errorMessage = error.message || error.error || errorMessage;
      }
    } catch {
      // 忽略解析错误
    }
    throw new Error(errorMessage);
  }
  
  const result = await response.json();
  return result.data;
}

// ==================== API 函数 ====================

/**
 * 获取签到配置信息
 */
export async function getRewardsConfig(): Promise<RewardsConfig> {
  const response = await fetch(`${API_BASE}/rewards/config`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<RewardsConfig>(response);
}

/**
 * 执行签到
 */
export async function checkin(): Promise<CheckinResult> {
  const response = await fetch(`${API_BASE}/rewards/checkin`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<CheckinResult>(response);
}

/**
 * 获取签到状态
 */
export async function getCheckinStatus(): Promise<CheckinStatus> {
  const response = await fetch(`${API_BASE}/rewards/status`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<CheckinStatus>(response);
}

/**
 * 领取奖励
 */
export async function claimReward(): Promise<ClaimResult> {
  const response = await fetch(`${API_BASE}/rewards/claim`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({}),
  });
  return handleResponse<ClaimResult>(response);
}

/**
 * 查询领取状态
 */
export async function getClaimStatus(): Promise<ClaimStatusResult> {
  const response = await fetch(`${API_BASE}/rewards/claim/status`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<ClaimStatusResult>(response);
}

/**
 * 获取签到历史
 */
export async function getCheckinHistory(): Promise<CheckinHistory> {
  const response = await fetch(`${API_BASE}/rewards/history`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<CheckinHistory>(response);
}

/**
 * 获取签到日历数据
 */
export async function getCheckinCalendar(): Promise<CalendarData> {
  const response = await fetch(`${API_BASE}/rewards/calendar`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse<CalendarData>(response);
}
