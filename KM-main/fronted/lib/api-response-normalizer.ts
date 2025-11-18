/**
 * API响应格式标准化工具
 *
 * 项目中存在两种响应格式:
 * 1. 后端格式: {success: true, data: {...}, error: null, timestamp: xxx}
 * 2. Route Handler格式: {ok: true, ...直接的数据字段}
 *
 * 此工具提供统一的格式化方法,确保前端代码能够正确处理两种格式
 */

export type BackendResponse<T = any> = {
  success: boolean;
  data: T;
  error: string | null;
  timestamp?: number;
};

export type RouteHandlerResponse<T = any> = {
  ok: boolean;
  error?: string;
} & T;

export type NormalizedResponse<T = any> = {
  success: boolean;
  data: T;
  error: string | null;
};

/**
 * 标准化API响应格式
 *
 * @param response - API响应对象
 * @returns 标准化后的响应 {success, data, error}
 *
 * @example
 * // 后端格式
 * const res1 = {success: true, data: {fixtures: [...]}, error: null};
 * const normalized1 = normalizeApiResponse(res1);
 * // => {success: true, data: {fixtures: [...]}, error: null}
 *
 * // Route Handler格式
 * const res2 = {ok: true, fixtures: [...], pagination: {...}};
 * const normalized2 = normalizeApiResponse(res2);
 * // => {success: true, data: {fixtures: [...], pagination: {...}}, error: null}
 */
export function normalizeApiResponse<T = any>(response: any): NormalizedResponse<T> {
  if (!response) {
    return {
      success: false,
      data: null as T,
      error: 'Empty response',
    };
  }

  // 检测后端格式: {success, data, error}
  if ('success' in response && 'data' in response) {
    return {
      success: response.success === true,
      data: response.data as T,
      error: response.error || null,
    };
  }

  // 检测Route Handler格式: {ok, ...其他字段}
  if ('ok' in response) {
    const { ok, error, ...rest } = response;
    return {
      success: ok === true,
      data: rest as T,
      error: error || null,
    };
  }

  // 兼容性处理: 假设整个响应就是data
  return {
    success: true,
    data: response as T,
    error: null,
  };
}

/**
 * 从标准化响应中提取数据
 *
 * @param response - API响应对象
 * @param dataPath - 可选的数据路径 (例如: 'fixtures', 'items')
 * @returns 提取的数据,失败时抛出异常
 *
 * @example
 * const res = await apiClient.get('/api/sports/fixtures');
 * const fixtures = extractData(res, 'fixtures');
 * // 自动处理 res.fixtures 或 res.data.fixtures
 */
export function extractData<T = any>(
  response: any,
  dataPath?: string
): T {
  const normalized = normalizeApiResponse(response);

  if (!normalized.success) {
    throw new Error(normalized.error || 'API request failed');
  }

  if (!dataPath) {
    return normalized.data as T;
  }

  // 尝试从 data[dataPath] 提取
  if (normalized.data && dataPath in normalized.data) {
    return normalized.data[dataPath] as T;
  }

  // 兼容性: 尝试从原始response[dataPath]提取
  if (response && dataPath in response) {
    return response[dataPath] as T;
  }

  throw new Error(`Data path "${dataPath}" not found in response`);
}

/**
 * 检查响应是否成功
 *
 * @param response - API响应对象
 * @returns 是否成功
 */
export function isSuccessResponse(response: any): boolean {
  if (!response) return false;

  // 后端格式
  if ('success' in response) {
    return response.success === true;
  }

  // Route Handler格式
  if ('ok' in response) {
    return response.ok === true;
  }

  // 默认认为有响应就是成功
  return true;
}

/**
 * 提取错误信息
 *
 * @param response - API响应对象或Error对象
 * @returns 错误信息字符串
 */
export function extractError(response: any): string | null {
  if (!response) return 'Unknown error';

  // Error对象
  if (response instanceof Error) {
    return response.message;
  }

  // 后端格式
  if ('error' in response && response.error) {
    return String(response.error);
  }

  // 标准化格式
  const normalized = normalizeApiResponse(response);
  return normalized.error;
}
