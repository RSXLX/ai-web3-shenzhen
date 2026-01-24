const API_BASE = '/api/v1';

export interface SiweNonceResponse {
  challenge_id: number;
  nonce: string;
  message: string;
  expires_at: string;
}

export interface SiweVerifyResponse {
  token: string;
}

/**
 * 获取 SIWE 登录挑战
 */
export async function getNonce(address: string, chainId: number): Promise<SiweNonceResponse> {
  const response = await fetch(
    `${API_BASE}/auth/siwe/nonce?address=${encodeURIComponent(address)}&chain_id=${chainId}`
  );
  
  if (!response.ok) {
    // 尝试获取错误信息
    let errorMessage = `请求失败 (${response.status})`;
    try {
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const error = await response.json();
        errorMessage = error.message || error.error || errorMessage;
      } else {
        const text = await response.text();
        if (text) errorMessage = text;
      }
    } catch {
      // 忽略解析错误
    }
    
    // 特殊错误处理
    if (response.status === 400 && errorMessage.includes('unsupported_chain')) {
      throw new Error('不支持的链，请切换到 HashKey Chain Testnet (Chain ID: 133)');
    }
    
    throw new Error(errorMessage);
  }
  
  const result = await response.json();
  return result.data;
}

/**
 * 验证 SIWE 签名
 */
export async function verify(
  challengeId: number,
  address: string,
  signature: string
): Promise<SiweVerifyResponse> {
  const response = await fetch(`${API_BASE}/auth/siwe/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      challenge_id: challengeId,
      address,
      signature,
    }),
    credentials: 'include', // 包含 Cookie
  });
  
  if (!response.ok) {
    let errorMessage = '登录验证失败';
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

/**
 * 登出
 */
export async function logout(): Promise<void> {
  await fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
}
