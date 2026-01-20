/**
 * API模块入口文件
 *
 * 统一导出所有API相关模块
 */

// 导出类型定义
export * from './types';

// 导出基础客户端
export { client, API_CONFIG } from './client';
export type { RequestOptions } from './client';

// 导出管理端API
export { adminApi } from './admin';
export * from './admin';

// 默认导出管理端API
export { default } from './admin';
