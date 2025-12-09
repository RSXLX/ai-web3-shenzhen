import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatInTimeZone } from 'date-fns-tz'

export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }
export function formatCurrency(amount: number, currency = 'KMARK'): string { return new Intl.NumberFormat('en-US',{style:'decimal',minimumFractionDigits:2,maximumFractionDigits:6}).format(amount)+` ${currency}` }
export function formatKMARK(amount: number): string { return formatCurrency(amount, 'KMARK') }
export function formatPercentage(value: number): string { return `${(value * 100).toFixed(1)}%` }
export function parseToDate(input: Date | string | number): Date { if (input instanceof Date) return input; if (typeof input==='number') return new Date(input); const s=String(input).trim(); const n=Number(s); if (Number.isFinite(n)&&s.length>=10&&/(\d{10}|\d{13})$/.test(s)) return new Date(s.length===10?n*1000:n); return new Date(s) }
export function formatDateTime(input: Date | string | number): string { if (input==undefined||input==null||(typeof input==='string'&&input.trim()==='')) return '-'; const d=parseToDate(input); if (isNaN(d.getTime())) return '-'; return formatInTimeZone(d,'Asia/Shanghai','yyyy-MM-dd HH:mm:ss') }
