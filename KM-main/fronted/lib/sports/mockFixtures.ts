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
  homeTeamId?: number | null;
  awayTeamId?: number | null;
  homeAbbr?: string;
  awayAbbr?: string;
};

export async function fetchFixtures(
  params?: { status?: string; sport?: string; league?: string; q?: string; page?: number; limit?: number },
  opts?: { signal?: AbortSignal }
) {
  const { apiClient } = await import('@/lib/apiClient');
  const { extractData } = await import('@/lib/api-response-normalizer');

  console.log('[fetchFixtures] 请求参数:', params);
  // 直连后端接口
  const res = await apiClient.get('/api/v1/sports/fixtures', { query: params ?? {}, timeoutMs: Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS ?? 10000), dedup: false, signal: opts?.signal });

  // 使用标准化工具提取数据 - 自动兼容两种格式
  let fixtures: MockFixture[] = extractData<MockFixture[]>(res, 'fixtures');
  console.log('[fetchFixtures] 返回fixtures数量(原始):', fixtures.length);

  // 比分回填：对 final 或 live 且 0-0/缺失 的记录，调用后端原始明细端点补齐比分
  const needPatch = fixtures.filter(f => {
    const status = String((f as any)?.status ?? '').toLowerCase();
    const isFinal = status === 'final';
    const isLive = status === 'live';
    const hs = Number((f as any).homeScore ?? (f as any).home_score);
    const as = Number((f as any).awayScore ?? (f as any).away_score);
    const noScore = (!Number.isFinite(hs) || hs === 0) && (!Number.isFinite(as) || as === 0);
    return (isFinal || isLive) && noScore;
  });
  if (needPatch.length) {
    await Promise.allSettled(needPatch.map(async (f) => {
      const rawId = String((f as any)?.id ?? '').replace(/^market_/i, '').replace(/^0+/, '');
      if (!rawId) return;
      try {
        const r = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: rawId, latest: true, limit: 1 }, timeoutMs: 8000 });
        const arr = Array.isArray(r?.data) ? r.data : (Array.isArray(r) ? r : []);
        const row = arr[0] || null;
        const hs = Number(row?.home_score);
        const as = Number(row?.away_score);
        if (Number.isFinite(hs)) { (f as any).homeScore = hs; (f as any).home_score = hs; }
        if (Number.isFinite(as)) { (f as any).awayScore = as; (f as any).away_score = as; }
      } catch {}
    }));
  }

  // NBA 缩写增强：仅使用现有后端接口 /sports/nba/teams
  try {
    const teamsResp = await apiClient.get('/api/v1/sports/nba/teams', { timeoutMs: 8000 });
    const teams: Array<{ teamId: number; abbreviation: string }> = Array.isArray(teamsResp?.data?.teams) ? teamsResp.data.teams : [];
    const abbrMap = new Map<number, string>();
    teams.forEach(t => { if (typeof t.teamId === 'number' && t.abbreviation) abbrMap.set(t.teamId, t.abbreviation); });
    fixtures = fixtures.map(f => {
      const sp = String((f as any)?.sport ?? '').toUpperCase();
      if (sp === 'NBA') {
        const hid = (f as any)?.homeTeamId ?? (f as any)?.home_code ?? null;
        const aid = (f as any)?.awayTeamId ?? (f as any)?.away_code ?? null;
        const homeAbbr = (typeof hid === 'number' && abbrMap.has(hid)) ? abbrMap.get(hid) : undefined;
        const awayAbbr = (typeof aid === 'number' && abbrMap.has(aid)) ? abbrMap.get(aid) : undefined;
        return { ...f, homeAbbr, awayAbbr } as MockFixture;
      }
      return f;
    });
  } catch {}

  console.log('[fetchFixtures] 返回fixtures数量(增强后):', fixtures.length);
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
