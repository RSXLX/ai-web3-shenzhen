/**
 * 统一API客户端
 *
 * 封装所有后端API调用,提供类型安全的接口
 * 重构目标: 前端直接调用后端API,删除中间层API Routes
 */

import { apiClient } from '../apiClient';
import type { ApiResponse, ApiError } from './types';

/**
 * API基础配置
 */
export const API_CONFIG = {
  // 后端API基础路径
  BASE_PATH: '/api/v1',

  // 超时配置(毫秒)
  TIMEOUT: {
    DEFAULT: 10000, // 10秒
    ONCHAIN: 60000, // 链上操作60秒
    LONG: 120000, // 长时间操作120秒
  },

  // 重试配置
  RETRY: {
    MAX_ATTEMPTS: 3,
    DELAY: 1000, // 1秒
  },
};

/**
 * HTTP方法类型
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

/**
 * 请求选项
 */
export interface RequestOptions {
  timeout?: number;
  headers?: Record<string, string>;
  query?: Record<string, any>;
  skipAuth?: boolean; // 跳过认证
}

/**
 * 从localStorage获取admin token
 */
function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
  } catch {
    return null;
  }
}

/**
 * 从cookie获取admin token
 */
function getAdminTokenFromCookie(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'admin_token') {
        return decodeURIComponent(value);
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 构建完整的API路径
 */
function buildPath(endpoint: string): string {
  // 如果endpoint已经是完整的/api/v1路径,直接返回
  if (endpoint.startsWith('/api/v1/')) {
    return endpoint;
  }
  // 前端本地API路由，直接返回避免重复前缀
  if (endpoint.startsWith('/api/')) {
    return endpoint;
  }
  // 如果endpoint以/开头,去掉开头的/
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  return `${API_CONFIG.BASE_PATH}/${cleanEndpoint}`;
}

/**
 * 统一的API请求方法
 */
async function request<T = any>(
  method: HttpMethod,
  endpoint: string,
  data?: any,
  options: RequestOptions = {}
): Promise<T> {
  const path = buildPath(endpoint);

  // 构建headers
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...options.headers,
  };

  // 添加JWT认证(如果不跳过认证)
  if (!options.skipAuth) {
    // 优先从cookie获取token(后端设置),其次从storage获取
    const token = getAdminTokenFromCookie() || getAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  // 设置超时
  const timeout = options.timeout || API_CONFIG.TIMEOUT.DEFAULT;

  try {
    let response: any;

    if (method === 'GET' || method === 'DELETE') {
      response = await apiClient.request(method, path, {
        headers,
        query: options.query,
        timeoutMs: timeout,
      });
    } else {
      response = await apiClient.request(method, path, {
        headers,
        body: data,
        query: options.query,
        timeoutMs: timeout,
      });
    }

    return response as T;
  } catch (error: any) {
    // 统一错误处理
    console.error(`[API Error] ${method} ${path}:`, error);

    // 401错误: 未认证
    if (error.status === 401) {
      // 清除无效token
      if (typeof window !== 'undefined') {
        localStorage.removeItem('admin_token');
        sessionStorage.removeItem('admin_token');
      }
      throw new Error('未授权访问,请重新登录');
    }

    // 403错误: 无权限
    if (error.status === 403) {
      throw new Error('无权限执行此操作');
    }

    // 404错误: 资源不存在
    if (error.status === 404) {
      throw new Error('请求的资源不存在');
    }

    // 500错误: 服务器错误
    if (error.status >= 500) {
      throw new Error('服务器错误,请稍后重试');
    }

    // 其他错误
    throw error;
  }
}

/**
 * GET请求
 */
export function get<T = any>(
  endpoint: string,
  query?: Record<string, any>,
  options?: RequestOptions
): Promise<T> {
  return request<T>('GET', endpoint, undefined, { ...options, query });
}

/**
 * POST请求
 */
export function post<T = any>(
  endpoint: string,
  data?: any,
  options?: RequestOptions
): Promise<T> {
  return request<T>('POST', endpoint, data, options);
}

/**
 * PUT请求
 */
export function put<T = any>(
  endpoint: string,
  data?: any,
  options?: RequestOptions
): Promise<T> {
  return request<T>('PUT', endpoint, data, options);
}

/**
 * DELETE请求
 */
export function del<T = any>(
  endpoint: string,
  options?: RequestOptions
): Promise<T> {
  return request<T>('DELETE', endpoint, undefined, options);
}

/**
 * PATCH请求
 */
export function patch<T = any>(
  endpoint: string,
  data?: any,
  options?: RequestOptions
): Promise<T> {
  return request<T>('PATCH', endpoint, data, options);
}

/**
 * 导出统一的API客户端
 */
export const client = {
  get,
  post,
  put,
  delete: del,
  patch,
  request,
};

export default client;
