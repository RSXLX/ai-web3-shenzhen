const DICT: Record<string, string> = {
  INVALID_ARGS: '参数缺失或非法，请检查钱包地址、金额与队伍选择',
  MARKET_NOT_FOUND: '市场不存在或未开放',
  USER_CREATE_FAILED: '用户创建失败，请稍后重试',
  ORDER_CREATE_FAILED: '订单创建失败，请稍后重试',
  POSITION_CLOSE_FAILED: '平仓失败，请稍后重试',
  BAD_JSON: '请求格式错误',
  INVALID_NUMERIC: '数字格式不正确',
  BAD_REQUEST: '请求不合法',
  INTERNAL: '服务器内部错误',
  PAYMENT_PENDING: '支付未完成，请稍后重试或刷新',
  PAYMENT_FAILED: '支付失败或被拒绝，请更换方式或重试',
  PAYMENT_INTENT_NOT_FOUND: '支付意图不存在或已过期',
};

export function toUserMessage(code?: string, fallback?: string): string {
  if (code && DICT[code]) return DICT[code];
  return fallback || '发生未知错误';
}

export default { toUserMessage };
