import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatInTimeZone } from 'date-fns-tz';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency = 'KMARK'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 6
  }).format(amount) + ` ${currency}`;
}

export function formatKMARK(amount: number): string {
  return formatCurrency(amount, 'KMARK');
}

export function formatPercentage(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatTimeLeft(endDate: Date): string {
  const now = new Date();
  const diff = endDate.getTime() - now.getTime();
  
  if (diff <= 0) return 'Ended';
  
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function truncateAddress(address: string, chars = 4): string {
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

export function parseToDate(input: Date | string | number): Date {
  if (input instanceof Date) return input;
  if (typeof input === 'number') return new Date(input);
  const s = String(input).trim();
  const asNum = Number(s);
  if (Number.isFinite(asNum) && s.length >= 10 && /^(\d{10}|\d{13})$/.test(s)) {
    return new Date(s.length === 10 ? asNum * 1000 : asNum);
  }
  return new Date(s);
}

export function formatDateTime(input: Date | string | number): string {
  if (input === undefined || input === null || (typeof input === 'string' && input.trim() === '')) return '-';
  const d = parseToDate(input);
  if (isNaN(d.getTime())) return '-';
  return formatInTimeZone(d, 'Asia/Shanghai', 'yyyy-MM-dd HH:mm:ss');
}