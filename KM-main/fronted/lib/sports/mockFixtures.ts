export type MockFixture = {
  id: string | number;
  title: string;
  sport: string;
  league?: string;
  homeTeam: string;
  awayTeam: string;
  kickoffTime: string | Date;
  status?: 'pre' | 'live' | 'final';
  preOdds?: { home: number; away: number; draw?: number } | null;
  liveOdds?: { home: number; away: number; draw?: number } | null;
  homeScore?: number;
  awayScore?: number;
};

export async function fetchFixtures(params?: { status?: string; sport?: string; league?: string; q?: string; page?: number; limit?: number }) {
  const { apiClient } = await import('@/lib/apiClient');
  const { extractData } = await import('@/lib/api-response-normalizer');

  console.log('[fetchFixtures] 请求参数:', params);
  const res = await apiClient.get('/api/sports/fixtures', { query: params ?? {}, timeoutMs: Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS ?? 10000) });

  // 使用标准化工具提取数据 - 自动兼容两种格式
  const fixtures: MockFixture[] = extractData<MockFixture[]>(res, 'fixtures');
  console.log('[fetchFixtures] 返回fixtures数量:', fixtures.length);

  return fixtures;
}

export async function getFixtureById(id: string | number): Promise<MockFixture | undefined> {
  const fid = String(id).trim();
  const fixtures = await fetchFixtures({ page: 1, limit: 100, q: fid });
  // 优先精确匹配，其次尾部数字匹配
  const exact = fixtures.find(f => String(f.id) === fid);
  if (exact) return exact;
  const tail = fid.replace(/^market_/i, '').replace(/^0+/, '');
  return fixtures.find(f => String(f.id).match(/\d+$/)?.[0] === tail);
}