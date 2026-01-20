import { useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/apiClient';

import { computeLiquidation, calculatePayout, SelectedTeam } from '@/lib/sports/odds';
import { subscribeFixtureStream } from '@/lib/sports/liveClient';

export interface Team {
  code: string;
  name: string;
  teamId?: number;
  logo?: string;
}

export interface SportsOdds {
  home: number;
  away: number;
  liquidation: number;
}

export interface SportsWager {
  amount: number;
  multiplier: number;
  payout: number;
  selectedTeam: SelectedTeam;
}

export interface BetRecord {
  matchId: string;
  team: Exclude<SelectedTeam, null>;
  teamCode: string;
  teamName: string;
  odds: number;
  multiplier: number;
  amount: number;
  payout: number;
  timestamp: number;
}

export interface LivePoint { t: number; ts: number; home: number; away: number; }
export interface MatchEvent {
  ts: string | number;
  type: string;
  homeScore?: number;
  awayScore?: number;
  details?: any;
}

export interface MatchData {
  matchId: string;
  marketAddress?: string;
  teams: {
    home: Team;
    away: Team;
  };
  odds: SportsOdds;
  wager: SportsWager;
  kickoffAt?: number;
  score?: { home: number; away: number };
  homeScore?: number;
  awayScore?: number;
  simEndsAt?: number;
}

export function useSportsBetting(initialId?: string) {
  const toNumber = (v: any, def = 0) => (Number.isFinite(Number(v)) ? Number(v) : def);
  const cfg = {
    gamma: toNumber(process.env.NEXT_PUBLIC_ODDS_GAMMA, 0.45),
    jump: toNumber(process.env.NEXT_PUBLIC_ODDS_JUMP, 0.08),
    noise: toNumber(process.env.NEXT_PUBLIC_ODDS_NOISE, 0.06),
    vigorish: toNumber(process.env.NEXT_PUBLIC_ODDS_VIGORISH, 1.04),
    alpha: toNumber(process.env.NEXT_PUBLIC_EMA_ALPHA, 0.5),
  };
  const oddsOscRef = useRef<{ phase: number; ampBase: number; carry: number }>({ phase: 0, ampBase: 0.09, carry: 0 });
  const mockOddsMode = (process.env.NEXT_PUBLIC_USE_ODDS_MOCK ?? 'false').toLowerCase() === 'true';

  const normalizeId = (id: string): string => {
    try { id = decodeURIComponent(String(id)); } catch (e) {}
    const cut = String(id).split('?')[0].split('&')[0];
    return cut.trim();
  };
  const [matchData, setMatchData] = useState<MatchData>({
    matchId: initialId ? normalizeId(initialId) : '',
    marketAddress: undefined, // 将在加载时设置
    teams: {
      home: { code: 'NYJ', name: 'New York Jets' },
      away: { code: 'CIN', name: 'Cincinnati Bengals' }
    },
    odds: {
      home: 2.65,
      away: 1.35,
      liquidation: computeLiquidation(Math.max(2.65, 1.35) * 0.85, 1)
    },
    wager: {
      amount: 0,
      multiplier: 1,
      payout: 0,
      selectedTeam: null
    },
    kickoffAt: undefined,
    score: { home: 0, away: 0 },
    homeScore: 0,
    awayScore: 0,
    simEndsAt: undefined,
  });

  const nbaTeamsRef = useRef<any[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get('/api/v1/sports/nba/teams');
        const list = res?.data?.teams || res?.teams || (Array.isArray(res?.data) ? res.data : []);
        if (Array.isArray(list)) nbaTeamsRef.current = list;
      } catch (e) { console.warn('Failed to fetch NBA teams', e); }
    })();
  }, []);

  const baseLiquidationRef = useRef<number>(0);

  const [isLive, setIsLive] = useState<boolean>(false);
  const [liveSeries, setLiveSeries] = useState<LivePoint[]>([]);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const liveStartAtRef = useRef<number>(0);
  const devSimTimerRef = useRef<any>(null);
  const simulateScoresTimerRef = useRef<any>(null);
  const endCheckTimerRef = useRef<any>(null);
  const lastOddsRef = useRef<{ h: number; a: number } | null>(null);
  const unchangedCountRef = useRef<number>(0);
  const lastAppendTsRef = useRef<number>(0);
  const APPEND_INTERVAL_MS = (() => { const v = Number(process.env.NEXT_PUBLIC_CHART_APPEND_MS || 300); return Number.isFinite(v) && v > 0 ? v : 300; })();
  const SIM_UPDATE_MS = (() => { const v = Number(process.env.NEXT_PUBLIC_SIM_UPDATE_MS || 3000); return Number.isFinite(v) && v > 0 ? v : 3000; })();
  const DELTA_THRESHOLD = (() => { const v = Number(process.env.NEXT_PUBLIC_ODDS_DELTA || 0.01); return Number.isFinite(v) && v >= 0 ? v : 0.01; })();
  const [localSimActive, setLocalSimActive] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const prevStatusRef = useRef<string>('');
  const endedRef = useRef<boolean>(false);
  const [isFinalFlag, setIsFinalFlag] = useState<boolean>(false);
  const simMode = (process.env.NEXT_PUBLIC_SIMULATE_LIVE_ODDS ?? 'on').toLowerCase();
  const useSse = (process.env.NEXT_PUBLIC_SPORTS_USE_SSE ?? 'true').toLowerCase() === 'true';
  const pollViewMs = (() => { const v = Number(process.env.NEXT_PUBLIC_POLL_VIEW_MS || 5000); return Number.isFinite(v) && v > 0 ? v : 5000; })();
  const pollWaitingMs = (() => { const v = Number(process.env.NEXT_PUBLIC_POLL_WAITING_MS || 12000); return Number.isFinite(v) && v > 0 ? v : 12000; })();
  const localSimRef = useRef<boolean>(false);
  useEffect(() => { localSimRef.current = localSimActive; }, [localSimActive]);
  const scoreRef = useRef<{ home: number; away: number }>({ home: 0, away: 0 });
  useEffect(() => { scoreRef.current = { home: Number(matchData.homeScore || 0), away: Number(matchData.awayScore || 0) }; }, [matchData.homeScore, matchData.awayScore]);

  type SettlementResult = {
    finished: boolean;
    winner: 'home' | 'away';
    finalScore: { home: number; away: number };
    finalOdds?: { home: number; away: number };
    results: Array<{ idx: number; team: 'home' | 'away'; amount: number; odds: number; multiplier: number; won: boolean; payout: number }>;
    totals: { stake: number; returned: number; net: number };
  } | null;
  const [settlement, setSettlement] = useState<SettlementResult>(null);
  const finalOddsRef = useRef<{ home: number; away: number }>({ home: 0, away: 0 });

  // 获取NBA球队的team_id作为code，确保使用有效的球队ID
  const getTeamCode = (teamInfo: any) => {
    const teamId = teamInfo?.team_id || teamInfo?.teamId || '';
    console.log(`[getTeamCode] 提取team_id: ${teamId} (from team: ${teamInfo?.fullName || teamInfo?.full_name || 'unknown'})`);
    // 直接返回NBA球队表中的team_id，这是API返回的真实球队标识符
    return String(teamId);
  };

  // 生成NBA官方logo URL
  const getNbaLogoUrl = (teamId: number | string | undefined) => {
    if (!teamId) return undefined;
    return `https://cdn.nba.com/logos/nba/${teamId}/global/L/logo.svg`;
  };

  // 移除本地随机模拟，数据仅来自后端 fixtures 与 SSE

  const updateMultiplier = (multiplier: number) => {
    setMatchData(prev => ({
      ...prev,
      odds: {
        ...prev.odds,
        liquidation: computeLiquidation(baseLiquidationRef.current || prev.odds.liquidation, multiplier)
      },
      wager: {
        ...prev.wager,
        multiplier,
        payout: calculatePayout(prev.wager.amount, multiplier, prev.wager.selectedTeam, prev.odds)
      }
    }));
  };

  const updateWagerAmount = (amount: number) => {
    setMatchData(prev => ({
      ...prev,
      wager: {
        ...prev.wager,
        amount,
        payout: calculatePayout(amount, prev.wager.multiplier, prev.wager.selectedTeam, prev.odds)
      }
    }));
  };

  const selectTeam = (team: Exclude<SelectedTeam, null>) => {
    setMatchData(prev => ({
      ...prev,
      wager: {
        ...prev.wager,
        selectedTeam: team,
        payout: calculatePayout(prev.wager.amount, prev.wager.multiplier, team, prev.odds)
      }
    }));
  };

  const loadFixtureById = async (id: string, alive: boolean = true) => {
    try {
      const fid = normalizeId(id);
      // 优先使用视图的十进制 live_odds，避免误用 bps
      let row: any = {};
      try {
        // ✅ 修复：添加 fixture_id 查询参数
        const viewRes = await apiClient.get('/api/v1/sports/live/view', {
          query: { fixture_id: fid },
          timeoutMs: 8000
        });
        // ✅ 修复：接口返回单个对象，直接使用
        row = viewRes || {};
      } catch (err) {
        console.warn('[loadFixtureById] view API failed, using fallback:', err);
      }
      if (!row || !row.market_id) {
        const fxRaw = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: fid, latest: true, limit: 1 }, timeoutMs: 8000 });
        const list = Array.isArray(fxRaw?.data) ? fxRaw.data : (Array.isArray(fxRaw) ? fxRaw : []);
        if (!list.length) throw new Error('fixture_not_found');
        row = list[0] || {};
      }
      const bps = (n: any) => Number(n || 0);
      const num = (n: any, d = 0) => {
        const x = Number(n);
        return Number.isFinite(x) ? x : d;
      };
      const lv = row.live_odds || row.liveOdds || undefined;
      const pv = row.pre_odds || row.preOdds || undefined;
      const liveHomeDec = num(lv?.home, 0);
      const liveAwayDec = num(lv?.away, 0);
      const preHomeDec = num(pv?.home, 0);
      const preAwayDec = num(pv?.away, 0);
      const bpsPreHome = bps(row.odds_home_bps) / 10000;
      const bpsPreAway = bps(row.odds_away_bps) / 10000;
      const bpsLiveHome = bps(row.live_odds_home_bps) / 10000;
      const bpsLiveAway = bps(row.live_odds_away_bps) / 10000;
      const homeOdds = mockOddsMode ? 2.65 : (liveHomeDec > 0 ? liveHomeDec : (bpsLiveHome > 0 ? bpsLiveHome : (preHomeDec > 0 ? preHomeDec : (bpsPreHome > 0 ? bpsPreHome : matchData.odds.home))));
      const awayOdds = mockOddsMode ? 1.35 : (liveAwayDec > 0 ? liveAwayDec : (bpsLiveAway > 0 ? bpsLiveAway : (preAwayDec > 0 ? preAwayDec : (bpsPreAway > 0 ? bpsPreAway : matchData.odds.away))));
      const liquidationBase = parseFloat((Math.max(homeOdds, awayOdds) * 0.85 || 2.2).toFixed(2));
      baseLiquidationRef.current = liquidationBase;
      const fixtureId = String(row.market_id ?? fid);
      const tail = String(fixtureId).replace(/^market_/i, '').replace(/^0+/, '');
      const kickoffTs = (() => {
        try {
          const kt = row.start_time;
          return kt ? (typeof kt === 'string' ? new Date(kt).getTime() : new Date(kt).getTime()) : undefined;
        } catch { return undefined; }
      })();
      if (!alive) return;
      try { console.log('[markets/raw:init]', { fixtureId, status: row?.status, homeScore: row?.home_score, awayScore: row?.away_score, odds: { home: homeOdds, away: awayOdds }, simEndsAt: row?.sim_ends_at }); } catch (e) {}
      
      const findTeam = (name: string, code?: number | string) => {
        console.log(`[findTeam] 查找球队: name="${name}", code="${code}"`);
        
        // 1. 优先使用code（球队缩写）进行精确匹配
        if (code && typeof code === 'string') {
          const upperCode = code.toUpperCase().trim();
          console.log(`[findTeam] 尝试通过缩写匹配: "${upperCode}"`);
          const byAbbr = nbaTeamsRef.current.find(t => {
            const teamAbbr = (t.abbreviation || '').toUpperCase().trim();
            return teamAbbr === upperCode;
          });
          if (byAbbr) {
            console.log(`[findTeam] 缩写匹配成功: ${byAbbr.fullName || byAbbr.full_name} (team_id: ${byAbbr.team_id})`);
            return byAbbr;
          } else {
            console.log(`[findTeam] 缩写匹配失败: "${upperCode}"`);
          }
        }
        
        // 2. 如果code是数字，尝试通过team_id匹配
        if (code && Number(code) > 0) {
          console.log(`[findTeam] 尝试通过数字ID匹配: ${code}`);
          const byId = nbaTeamsRef.current.find(t => t.team_id === Number(code) || t.teamId === Number(code));
          if (byId) {
            console.log(`[findTeam] 数字ID匹配成功: ${byId.fullName || byId.full_name} (team_id: ${byId.team_id})`);
            return byId;
          } else {
            console.log(`[findTeam] 数字ID匹配失败: ${code}`);
          }
        }
        
        // 3. 如果code匹配失败，使用name进行匹配（保持原有逻辑）
        if (!name) {
          console.log(`[findTeam] 没有名称，返回undefined`);
          return undefined;
        }
        const lower = name.toLowerCase().trim();
        console.log(`[findTeam] 尝试通过名称匹配: "${lower}"`);
        const byName = nbaTeamsRef.current.find(t => {
          const fn = (t.fullName || t.full_name || '').toLowerCase();
          const abbr = (t.abbreviation || '').toLowerCase();
          const city = (t.city || '').toLowerCase();
          // Exact match
          if (fn === lower || abbr === lower || city === lower) return true;
          // Partial match (nickname usually at the end)
          if (fn.endsWith(' ' + lower)) return true;
          // Loose includes for other cases
          if (fn.includes(lower)) return true;
          return false;
        });
        if (byName) {
          console.log(`[findTeam] 名称匹配成功: ${byName.fullName || byName.full_name} (team_id: ${byName.team_id})`);
        } else {
          console.log(`[findTeam] 名称匹配失败: "${lower}"`);
        }
        return byName;
      };
      const homeName = String(row.home_name ?? 'Home');
      const awayName = String(row.away_name ?? 'Away');
      
      // 直接使用后端返回的team_id
      const homeTeamId = row.home_team_id || row.homeTeamId;
      const awayTeamId = row.away_team_id || row.awayTeamId;
      
      console.log(`[loadFixtureById] 处理球队数据:`, {
        home: { name: homeName, teamId: homeTeamId, code: row.home_code },
        away: { name: awayName, teamId: awayTeamId, code: row.away_code }
      });
      
      // 如果有真实的team_id，直接使用；否则才去查找
      const homeTeamInfo = homeTeamId ? { team_id: homeTeamId } : findTeam(homeName, row.home_code);
      const awayTeamInfo = awayTeamId ? { team_id: awayTeamId } : findTeam(awayName, row.away_code);
      
      const homeCode = getTeamCode(homeTeamInfo);
      const awayCode = getTeamCode(awayTeamInfo);
      
      // 获取logo信息 - 优先使用NBA官方logo，回退到mock数据
      const { mockTeamsAPI } = await import('@/lib/sports/mockTeamsAPI');
      const homeMockTeam = mockTeamsAPI.getTeamById(homeCode) || mockTeamsAPI.searchTeams(homeName)[0];
      const awayMockTeam = mockTeamsAPI.getTeamById(awayCode) || mockTeamsAPI.searchTeams(awayName)[0];
      
      // 生成NBA官方logo URL
      const homeNbaLogo = getNbaLogoUrl(homeTeamId || homeTeamInfo?.teamId || homeTeamInfo?.team_id);
      const awayNbaLogo = getNbaLogoUrl(awayTeamId || awayTeamInfo?.teamId || awayTeamInfo?.team_id);
      
      // 优先使用NBA官方logo，回退到mock数据
      const homeLogo = homeNbaLogo || homeMockTeam?.logo;
      const awayLogo = awayNbaLogo || awayMockTeam?.logo;
      
      console.log(`[loadFixtureById] 最终设置的球队数据:`, {
        home: { name: homeName, code: homeCode, teamId: homeTeamId || homeTeamInfo?.teamId || homeTeamInfo?.team_id, logo: homeLogo },
        away: { name: awayName, code: awayCode, teamId: awayTeamId || awayTeamInfo?.teamId || awayTeamInfo?.team_id, logo: awayLogo }
      });
      
      // 打印logo获取成功的日志
      if (homeNbaLogo) {
        console.log(`[loadFixtureById] ✅ 主队NBA官方logo生成成功: ${homeName} -> ${homeNbaLogo}`);
      } else if (homeMockTeam?.logo) {
        console.log(`[loadFixtureById] ✅ 主队mock logo获取成功: ${homeName} -> ${homeMockTeam.logo}`);
      } else {
        console.log(`[loadFixtureById] ⚠️ 主队logo未找到: ${homeName}`);
      }
      
      if (awayNbaLogo) {
        console.log(`[loadFixtureById] ✅ 客队NBA官方logo生成成功: ${awayName} -> ${awayNbaLogo}`);
      } else if (awayMockTeam?.logo) {
        console.log(`[loadFixtureById] ✅ 客队mock logo获取成功: ${awayName} -> ${awayMockTeam.logo}`);
      } else {
        console.log(`[loadFixtureById] ⚠️ 客队logo未找到: ${awayName}`);
      }

      setMatchData(prev => ({
        ...prev,
        matchId: fixtureId,
        marketAddress: `market_${tail}`,
        teams: {
          home: { 
             code: homeCode, 
             name: homeName,
             teamId: homeTeamId || homeTeamInfo?.teamId || homeTeamInfo?.team_id,
             logo: homeLogo
          },
          away: { 
             code: awayCode, 
             name: awayName,
             teamId: awayTeamId || awayTeamInfo?.teamId || awayTeamInfo?.team_id,
             logo: awayLogo
          },
        },
        odds: {
          home: homeOdds,
          away: awayOdds,
          liquidation: computeLiquidation(liquidationBase, prev.wager.multiplier)
        },
        kickoffAt: kickoffTs ?? prev.kickoffAt,
        homeScore: Number(row.home_score ?? 0),
        awayScore: Number(row.away_score ?? 0),
        simEndsAt: (() => { try { const se = row.sim_ends_at; return se ? new Date(se).getTime() : prev.simEndsAt; } catch (e) { return prev.simEndsAt; } })(),
      }));
      const rawStatus = String(row?.status ?? '').toLowerCase();
      const status = rawStatus === 'active' ? 'live' : rawStatus === 'pending' ? 'pre' : (['final','finished','ended','complete','settled','cancelled','closed'].includes(rawStatus) ? 'final' : rawStatus);
      setIsFinalFlag(status === 'final');
      setIsLive(status === 'live');
    } catch (e) {
    }
  };

  useEffect(() => {
    let alive = true;
    if (initialId) {
      loadFixtureById(normalizeId(initialId), alive);
    }
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const fid = normalizeId(String(matchData.matchId || ''));
    if (mockOddsMode) return;
    if (!fid) return;
    let stop = false;
    (async () => {
      try {
        const res = await apiClient.get('/api/v1/sports/history/odds', { query: { fixture_id: fid, limit: 500, bucket: '1s' }, timeoutMs: 8000 });
        const items = Array.isArray(res?.series) ? res.series : (Array.isArray(res?.items) ? res.items : []);
        if (stop) return;
        if (items.length) {
          const mapped = items
            .filter((it: any) => Number(it.home || 0) > 0 && Number(it.away || 0) > 0)
            .map((it: any, idx: number) => ({ t: Number(it.t ?? idx + 1), ts: new Date(it.ts).getTime(), home: Number(it.home || 0), away: Number(it.away || 0) }));
          setLiveSeries(mapped);
        }
      } catch {}
    })();
    return () => { stop = true; };
  }, [matchData.matchId]);




  useEffect(() => {
    const fid = normalizeId(String(matchData.matchId || ''));
    if (mockOddsMode || !useSse || !isLive || !fid) { setSseConnected(false); return; }
    let stop: any = null;
    stop = subscribeFixtureStream('', fid, (d: any) => {
      const ts = Date.now();
      if (d && (d.kind === 'event' || d.kind === 'scores')) {
         // Append event if needed. For scores, we can treat it as an event or wait for explicit event msg.
         // Current backend post_scores also inserts 'GOAL' into match_events but doesn't publish 'event' kind message, only 'scores'.
         // So we can synthesize an event here if we want instant feedback, OR just rely on history polling for strict consistency.
         // Let's rely on history polling when status changes or periodic refresh, but we can also optimistically add if type is event.
         if (d.kind === 'event') {
             setEvents(prev => [...prev, { ts: d.ts, type: d.type, details: d.details }]);
         }
      }
      if (d && d.kind === 'scores') {
        setMatchData(prev => {
          const homeScore = Number(d.home ?? prev.homeScore ?? 0);
          const awayScore = Number(d.away ?? prev.awayScore ?? 0);
          return { ...prev, homeScore, awayScore, score: { home: homeScore, away: awayScore } };
        });
      }
      if (d && d.kind === 'odds') {
        const rawH = Number(d.home ?? matchData.odds.home ?? 0);
        const rawA = Number(d.away ?? matchData.odds.away ?? 0);
        if (!(rawH > 0) || !(rawA > 0)) return;
        let h = rawH;
        let a = rawA;
        const prevH = Number(matchData.odds.home || 0);
        const prevA = Number(matchData.odds.away || 0);
        if (prevH > 0 && prevA > 0) {
          const K = 1 / prevH + 1 / prevA;
          const ch = Math.abs(h - prevH);
          const ca = Math.abs(a - prevA);
          const clamp = (v: number) => Math.min(6.0, Math.max(1.2, Number(v.toFixed(2))));
          if (ch >= DELTA_THRESHOLD && ca < DELTA_THRESHOLD) {
            const probH = 1 / h;
            const probA = Math.max(0.01, K - probH);
            a = clamp(1 / probA);
          } else if (ca >= DELTA_THRESHOLD && ch < DELTA_THRESHOLD) {
            const probA = 1 / a;
            const probH = Math.max(0.01, K - probA);
            h = clamp(1 / probH);
          }
        }
        setMatchData(prev => {
          const payout = calculatePayout(prev.wager.amount, prev.wager.multiplier, prev.wager.selectedTeam, { home: h, away: a });
          return { ...prev, odds: { ...prev.odds, home: h, away: a }, wager: { ...prev.wager, payout } };
        });
        const canAppendByTime = ts - (lastAppendTsRef.current || 0) >= APPEND_INTERVAL_MS;
        setLiveSeries(prev => {
          const last = prev[prev.length - 1];
          const deltaOk = !last || (Math.abs(last.home - h) >= DELTA_THRESHOLD || Math.abs(last.away - a) >= DELTA_THRESHOLD);
          if (!canAppendByTime && !deltaOk) return prev;
          const nextT = last ? last.t + 1 : 1;
          const point: LivePoint = { t: nextT, ts, home: h, away: a };
          lastAppendTsRef.current = ts;
          return [...prev.slice(-499), point];
        });
      }
    }, () => { setSseConnected(true); }, () => { setSseConnected(false); }, () => { setSseConnected(false); });
    return () => { if (stop) stop(); setSseConnected(false); };
  }, [useSse, isLive, matchData.matchId]);
  // 轮询视图（后端数据存在时更新 UI；本地模拟时不覆盖比分和赔率）
  useEffect(() => {
    const fid = normalizeId(String(matchData.matchId || ''));
    if (mockOddsMode) { return; }
    if (!fid) { try { console.log('[live/view:tick] skip', { reason: 'empty matchId' }); } catch (e) {} ; return; }
    let alive = true;
    endedRef.current = false;
    prevStatusRef.current = '';
    let intervalId: any = null;
    const fetchHistory = async () => {
      try {
        const res = await apiClient.get('/api/v1/sports/history/odds', { query: { fixture_id: fid, limit: 500, bucket: '1s' }, timeoutMs: 8000 });
        const items = Array.isArray(res?.series) ? res.series : (Array.isArray(res?.items) ? res.items : []);
        if (!alive) return;
        if (items.length) {
          const mapped = items
            .filter((it: any) => Number(it.home || 0) > 0 && Number(it.away || 0) > 0)
            .map((it: any, idx: number) => ({
              t: Number(it.t ?? idx + 1),
              ts: new Date(it.ts).getTime(),
              home: Number(it.home || 0),
              away: Number(it.away || 0),
              period: it.period ? Number(it.period) : undefined,
              clock: it.clock ? Number(it.clock) : undefined
            }));
          setLiveSeries(mapped);
        }
        
        // Fetch events history
        const evRes = await apiClient.get('/api/v1/sports/history/events', { query: { match_id: fid }, timeoutMs: 8000 });
        if (evRes && evRes.ok && Array.isArray(evRes.events)) {
             setEvents(evRes.events);
        }
      } catch {}
    };
    const tick = async () => {
      try {
        const res = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: fid, latest: true, limit: 1 }, timeoutMs: 8000 });
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (!alive || !list.length) return;
        const row = list[0] || {};
        const bps = (n: any) => Number(n || 0);
        const lv = (row.live_odds || row.liveOdds);
        const pv = (row.pre_odds || row.preOdds);
        const hRawDec = Number(lv?.home ?? pv?.home ?? 0);
        const aRawDec = Number(lv?.away ?? pv?.away ?? 0);
        const hRaw = hRawDec > 0 ? hRawDec : Number((bps(row.live_odds_home_bps) || bps(row.odds_home_bps)) / 10000);
        const aRaw = aRawDec > 0 ? aRawDec : Number((bps(row.live_odds_away_bps) || bps(row.odds_away_bps)) / 10000);
        let h = hRaw > 0 ? hRaw : matchData.odds.home;
        let a = aRaw > 0 ? aRaw : matchData.odds.away;
        const prevH = Number(matchData.odds.home || 0);
        const prevA = Number(matchData.odds.away || 0);
        if (prevH > 0 && prevA > 0) {
          const K = 1 / prevH + 1 / prevA;
          const ch = Math.abs(h - prevH);
          const ca = Math.abs(a - prevA);
          const clamp = (v: number) => Math.min(6.0, Math.max(1.2, Number(v.toFixed(2))));
          if (ch >= DELTA_THRESHOLD && ca < DELTA_THRESHOLD) {
            const probH = 1 / h;
            const probA = Math.max(0.01, K - probH);
            a = clamp(1 / probA);
          } else if (ca >= DELTA_THRESHOLD && ch < DELTA_THRESHOLD) {
            const probA = 1 / a;
            const probH = Math.max(0.01, K - probA);
            h = clamp(1 / probH);
          }
        }
        const homeName = String(row?.home_name ?? matchData.teams.home.name);
        const awayName = String(row?.away_name ?? matchData.teams.away.name);
        const rawStatus = String(row?.status ?? '').toLowerCase();
        const status = rawStatus === 'active' ? 'live' : rawStatus;
        try { console.log('[markets/raw:tick]', { fixtureId: fid, status, homeScore: row?.home_score, awayScore: row?.away_score, odds: { home: h, away: a }, simEndsAt: row?.sim_ends_at }); } catch (e) {}
        const isWaiting = ['waiting','scheduled','pre','pending','not_started','upcoming','paused'].includes(status);
        if (isWaiting && !localSimRef.current) {
          setIsLive(false);
          if (intervalId) clearInterval(intervalId);
          alive = false;
          return;
        }
        const isFinal = ['final','finished','ended','complete','settled','closed'].includes(status);
        if (prevStatusRef.current !== 'live' && status === 'live') {
          await fetchHistory();
        }

        // ✅ 前端模拟模式：直接在轮询回调中生成模拟赔率覆盖后端数据
        let finalHomeOdds = h;
        let finalAwayOdds = a;

        // REMOVED SIMULATION LOGIC

        setMatchData(prev => {
          const payout = calculatePayout(prev.wager.amount, prev.wager.multiplier, prev.wager.selectedTeam, { home: finalHomeOdds, away: finalAwayOdds });
          const homeScore = localSimRef.current ? Number(prev.homeScore ?? 0) : Number(row?.home_score ?? prev.homeScore ?? 0);
          const awayScore = localSimRef.current ? Number(prev.awayScore ?? 0) : Number(row?.away_score ?? prev.awayScore ?? 0);
          const simEndsAt = (() => { try { const se = row?.sim_ends_at; return se ? new Date(se).getTime() : prev.simEndsAt; } catch (e) { return prev.simEndsAt; } })();
          return {
            ...prev,
            teams: { 
              home: { 
                code: prev.teams.home.code, 
                name: homeName,
                teamId: prev.teams.home.teamId,
                logo: prev.teams.home.logo
              }, 
              away: { 
                code: prev.teams.away.code, 
                name: awayName,
                teamId: prev.teams.away.teamId,
                logo: prev.teams.away.logo
              } 
            },
            odds: { ...prev.odds, home: finalHomeOdds, away: finalAwayOdds },
            wager: { ...prev.wager, payout },
            kickoffAt: prev.kickoffAt || (status === 'live' ? Date.now() : prev.kickoffAt),
            homeScore,
            awayScore,
            simEndsAt,
            score: { home: homeScore, away: awayScore },
          };
        });
        setIsLive(prev => prev || status === 'live');
        const ts = Date.now();
        const allowAppend = (status === 'live') || localSimRef.current;
        if (allowAppend) {
          const canAppendByTime = ts - (lastAppendTsRef.current || 0) >= APPEND_INTERVAL_MS;
          setLiveSeries(prev => {
            const last = prev[prev.length - 1];
            // ✅ 使用最终赔率（模拟或后端）进行Delta检查
            const deltaOk = !last || (Math.abs(last.home - finalHomeOdds) >= DELTA_THRESHOLD || Math.abs(last.away - finalAwayOdds) >= DELTA_THRESHOLD);
            if (!canAppendByTime && !deltaOk) return prev;
            const nextT = last ? last.t + 1 : 1;
            // ✅ K线数据点使用最终赔率
            const point: LivePoint = { t: nextT, ts, home: finalHomeOdds, away: finalAwayOdds };
            lastAppendTsRef.current = ts;
            return [...prev.slice(-119), point];
          });
        }
        if (isFinal && !endedRef.current) {
          endedRef.current = true;
          setIsLive(false);
          setIsFinalFlag(true);
          if (intervalId) clearInterval(intervalId);
          alive = false;
          return;
        }
        if (lastOddsRef.current && Math.abs(lastOddsRef.current.h - h) < 0.0001 && Math.abs(lastOddsRef.current.a - a) < 0.0001) {
          unchangedCountRef.current += 1;
        } else {
          unchangedCountRef.current = 0;
          lastOddsRef.current = { h, a };
          if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
        }
        // ✅ 仅在非模拟模式下关闭前端模拟（simMode !== 'on' 时消费后端事件/视图）
        if (simMode !== 'on') {
          if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
          if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
        }
        prevStatusRef.current = status;
      } catch (e) {
        // 轮询失败不影响页面，静默忽略
      }
    };
    const baseInterval = sseConnected ? pollViewMs : pollViewMs;
    intervalId = setInterval(tick, baseInterval);
    tick();
    return () => { alive = false; if (intervalId) clearInterval(intervalId); if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; } if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; } if (endCheckTimerRef.current) { clearInterval(endCheckTimerRef.current); endCheckTimerRef.current = null; } setLocalSimActive(false); };
  }, [matchData.matchId, localSimActive]);

  const chartData = [
    { name: matchData.teams.home.code, odds: matchData.odds.home, fill: '#6A4BFF' },
    { name: matchData.teams.away.code, odds: matchData.odds.away, fill: '#00E0A8' }
  ];

  const liveChartData = liveSeries.map(p => ({ t: p.t, ts: p.ts, home: p.home, away: p.away }));

  const [bets, setBets] = useState<BetRecord[]>([]);

  const placeBet = (): BetRecord[] => {
    const sel = matchData.wager.selectedTeam;
    if (!sel || matchData.wager.amount <= 0) {
      return bets;
    }
    const teamObj = sel === 'home' ? matchData.teams.home : matchData.teams.away;
    const oddsSel = sel === 'home' ? matchData.odds.home : matchData.odds.away;
    const record: BetRecord = {
      matchId: matchData.matchId,
      team: sel,
      teamCode: teamObj.code,
      teamName: teamObj.name,
      odds: oddsSel,
      multiplier: matchData.wager.multiplier,
      amount: matchData.wager.amount,
      payout: matchData.wager.payout,
      timestamp: Date.now()
    };
    const next = [...bets, record];
    setBets(next);
    return next;
  };

  // 移除模拟推进；实时图表数据由后端视图轮询追加

  const startLive = () => {
    if (isLive) return;
    setIsLive(true);
    setIsFinalFlag(false);
    liveStartAtRef.current = Date.now();
    setLiveSeries([]);
    setEvents([]);
    setLocalSimActive(true);
    setMatchData(prev => ({
      ...prev,
      kickoffAt: prev.kickoffAt || Date.now(),
      simEndsAt: Date.now() + 60 * 60 * 1000,
      odds: { ...prev.odds, home: 2.65, away: 1.35, liquidation: computeLiquidation(Math.max(2.65, 1.35) * 0.85, prev.wager.multiplier) }
    }));
    // ✅ 前端赔率模拟：通过 NEXT_PUBLIC_SIMULATE_LIVE_ODDS 环境变量控制
    if (simMode === 'on') {
      if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
      // Removed score simulation tick
      if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
      // Removed odds simulation loop
    }
  };

  const stopLive = () => {
    setIsLive(false);
    setIsFinalFlag(false);
    if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
    if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
    if (endCheckTimerRef.current) { clearInterval(endCheckTimerRef.current); endCheckTimerRef.current = null; }
    setLocalSimActive(false);
  };

  const finalizeSimulation = () => { /* 后端驱动：结算由后端状态触发时机，前端不主动结算 */ };

  const resetSimulation = () => {
    stopLive();
    setSettlement(null);
    setMatchData(prev => ({
      ...prev,
      homeScore: 0,
      awayScore: 0,
      score: { home: 0, away: 0 },
      // 不重置后端时间字段，由视图回填
    }));
    setLiveSeries([]);
    setEvents([]);
  };

  const settleBets = () => { const s = settlement; setSettlement(null); return s; };

  return {
    matchData,
    chartData,
    liveChartData,
    isLive,
    isFinal: isFinalFlag,
    settlement,
    localSimActive,
    sseConnected,
    events,
    startLive,
    stopLive,
    finalizeSimulation,
    resetSimulation,
    settleBets,
    updateMultiplier,
    updateWagerAmount,
    selectTeam,
    loadFixtureById,
    bets,
    placeBet,
  };
}
