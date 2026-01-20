/**
 * 日期格式化工具函数
 */

/**
 * 格式化日期时间为中文本地化格式
 */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-'
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleString('zh-CN')
}

/**
 * 格式化日期为中文本地化格式（不含时间）
 */
export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '-'
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('zh-CN')
}

/**
 * 格式化日期时间（24小时制）
 */
export function formatDateTimeISO(date: string | Date | null | undefined): string {
  if (!date) return '-'
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleString('zh-CN', { hour12: false })
}

/**
 * 格式化数字为货币格式
 */
export function formatCurrency(num: number | null | undefined, decimals: number = 2): string {
  if (num === null || num === undefined) return '-'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num)
}

/**
 * 格式化钱包地址为短格式
 */
export function formatAddress(address: string | null | undefined): string {
  if (!address) return '-'
  if (address.length <= 13) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}
