const API_BASE = '/api/v1';

export interface UserProfile {
  id: number;
  address: string;
  username: string | null;
  email: string | null;
  twitter_username: string | null;
  avatar_url: string | null;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}
export interface UserStats {
  placed: number;
  cancelled: number;
  settled: number;
  amount_placed: string;
  amount_settled: string;
  won_positions: number;
  lost_positions: number;
  total_volume: number;
  total_pnl: number;
  total_fees_paid: number;
  win_rate: number;
}

export interface UserOrder {
  id: number;
  order_id: number;
  market_id: number;
  amount: string;
  odds: string;
  option: number;
  status: string;           // 'placed' | 'cancelled' | 'settled' | 'liquidated'
  close_pnl?: number;       // 已结算订单的盈亏
  is_claimed?: boolean;     // 是否已领取奖励
  onchain_status?: string;  // 链上状态
  created_at: string;
  updated_at: string;
}

/**
 * 获取用户档案
 */
export async function getProfile(address: string, token?: string): Promise<UserProfile> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/users/${address}/profile`, {
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '获取用户档案失败');
  }

  const result = await response.json();
  return result.data;
}

/**
 * 更新用户档案
 */
export async function updateProfile(
  address: string,
  data: {
    expected_version: number;
    username?: string;
    email?: string;
    twitter_username?: string;
  },
  token?: string
): Promise<UserProfile> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/users/${address}/profile`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(data),
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '更新用户档案失败');
  }

  const result = await response.json();
  return result.data;
}



/**
 * 上传用户头像
 */
export async function uploadAvatar(
  address: string,
  file: File,
  token?: string
): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('avatar', file);

  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/users/${address}/avatar`, {
    method: 'POST',
    headers,
    body: formData,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '上传头像失败');
  }

  const result = await response.json();
  return result.data;
}

/**
 * 获取用户订单列表
 */
export async function getOrders(
  address: string, 
  params: { page?: number; page_size?: number; status?: string } = {},
  token?: string
): Promise<UserOrdersResponse> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const queryParams = new URLSearchParams();
  if (params.page) queryParams.append('page', params.page.toString());
  if (params.page_size) queryParams.append('page_size', params.page_size.toString());
  if (params.status) queryParams.append('status', params.status);

  const response = await fetch(`${API_BASE}/users/${address}/orders?${queryParams.toString()}`, {
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '获取订单列表失败');
  }

  const result = await response.json();
  // 兼容旧接口返回数组的情况
  if (Array.isArray(result.data)) {
    return {
      orders: result.data,
      total: result.data.length,
      page: 1,
      page_size: result.data.length
    };
  }
  return result.data;
}

/**
 * 获取用户统计数据
 */
export async function getStats(address: string, token?: string): Promise<UserStats> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/users/${address}/stats`, {
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '获取用户统计失败');
  }

  const result = await response.json();
  return result.data?.stats || {
    placed: 0,
    cancelled: 0,
    settled: 0,
    amount_placed: '0',
    amount_settled: '0',
    won_positions: 0,
    lost_positions: 0,
    total_volume: 0,
    total_pnl: 0,
    total_fees_paid: 0,
    win_rate: 0,
  };
}

/**
 * 获取用户余额（链上 KMARK 余额）
 */
export async function getBalance(address: string, token?: string): Promise<string> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // 使用链上余额 API（读取 BSC 链上 KMARK 代币真实余额）
  const response = await fetch(`${API_BASE}/wallets/${address}/kmark_balance`, {
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || '获取余额失败');
  }

  const result = await response.json();
  // 链上余额 API 返回 { amount: "123.45", rawWei: "...", decimals: 18 }
  return result.data?.amount || '0';
}

export interface UserOrdersResponse {
  orders: UserOrder[];
  total: number;
  page: number;
  page_size: number;
}

