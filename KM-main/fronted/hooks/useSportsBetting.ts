import { useEffect, useRef, useState } from 'react';
import apiClient from '@/lib/apiClient';

import { computeLiquidation, calculatePayout, SelectedTeam } from '@/lib/sports/odds';
import { subscribeFixtureStream } from '@/lib/sports/liveClient';

export interface Team {
  code: string;
  name: string;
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
export interface MatchEvent { ts: number; type: string }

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
  const computeLiveOddsFromScore = ({ home, away, remainRatio, last, jumpSign }: { home: number; away: number; remainRatio: number; last: { home: number; away: number }; jumpSign?: number }): { home: number; away: number } => {
    const d = toNumber(home, 0) - toNumber(away, 0);
    const gamma = cfg.gamma;
    const eps = 0.02;
    let p = 1 / (1 + Math.exp(-gamma * d));
    const t = Math.min(1, Math.max(0, remainRatio));
    const pow = Math.max(0.001, 1 - t);
    const num = Math.pow(p, pow);
    const den = num + Math.pow(1 - p, pow);
    p = Math.min(1 - eps, Math.max(eps, num / den));
    if (jumpSign) p = Math.min(1 - eps, Math.max(eps, p + cfg.jump * Math.sign(jumpSign)));
    const sigma = cfg.noise * (0.4 + 0.6 * (1 - t));
    const noise = (Math.random() - 0.5) * 2 * sigma;
    let qHome = Math.min(1 - eps, Math.max(eps, p + noise));
    let qAway = 1 - qHome;
    const v = cfg.vigorish;
    let h = Math.min(6.0, Math.max(1.2, v / qHome));
    let a = Math.min(6.0, Math.max(1.2, v / qAway));
    if (last && last.home && last.away) {
      h = cfg.alpha * h + (1 - cfg.alpha) * last.home;
      a = cfg.alpha * a + (1 - cfg.alpha) * last.away;
    }
    h = Number(h.toFixed(2));
    a = Number(a.toFixed(2));
    return { home: h, away: a };
  };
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
      home: 0,
      away: 0,
      liquidation: 0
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
  const [localSimActive, setLocalSimActive] = useState<boolean>(false);
  const simMode = (process.env.NEXT_PUBLIC_SIMULATE_LIVE_ODDS ?? 'on').toLowerCase();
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

  const abbr = (name: string) => {
    const letters = name.split(/\s+/).map(w => w[0] || '').join('').toUpperCase();
    return letters.slice(0, 3) || name.slice(0, 3).toUpperCase();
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
      const fxRaw = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: fid, latest: true, limit: 1 }, timeoutMs: 8000 });
      const list = Array.isArray(fxRaw?.data) ? fxRaw.data : (Array.isArray(fxRaw) ? fxRaw : []);
      if (!list.length) throw new Error('fixture_not_found');
      const row = list[0] || {};
      const bps = (n: any) => Number(n || 0);
      const num = (n: any, d = 0) => {
        const x = Number(n);
        return Number.isFinite(x) ? x : d;
      };
      const preHome = bps(row.odds_home_bps) / 10000;
      const preAway = bps(row.odds_away_bps) / 10000;
      const liveHome = bps(row.live_odds_home_bps) / 10000;
      const liveAway = bps(row.live_odds_away_bps) / 10000;
      const homeOdds = (liveHome > 0 ? liveHome : (preHome > 0 ? preHome : matchData.odds.home));
      const awayOdds = (liveAway > 0 ? liveAway : (preAway > 0 ? preAway : matchData.odds.away));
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
      setMatchData(prev => ({
        ...prev,
        matchId: fixtureId,
        marketAddress: `market_${tail}`,
        teams: {
          home: { code: abbr(String(row.home_name ?? 'HOME')), name: String(row.home_name ?? 'Home') },
          away: { code: abbr(String(row.away_name ?? 'AWAY')), name: String(row.away_name ?? 'Away') },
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
    if (!fid) return;
    let stop = false;
    (async () => {
      try {
        const res = await apiClient.get('/api/v1/odds_ticks/history', { query: { match_id: fid, limit: 500 }, timeoutMs: 8000 });
        const items = Array.isArray(res?.series) ? res.series : (Array.isArray(res?.items) ? res.items : []);
        if (stop) return;
        if (items.length) {
          const mapped = items.map((it: any, idx: number) => ({ t: Number(it.t ?? idx + 1), ts: new Date(it.ts).getTime(), home: Number(it.home || 0), away: Number(it.away || 0) }));
          setLiveSeries(mapped);
        }
      } catch {}
    })();
    return () => { stop = true; };
  }, [matchData.matchId]);

  

  // SSE 订阅（有后端事件时停止本地模拟）
  useEffect(() => {
    const fid = normalizeId(String(matchData.matchId || ''));
    if (!isLive || !fid) return;
    const unsub = subscribeFixtureStream('', fid, (evt: any) => {
      if (!evt || evt.kind === undefined) return;
      if (evt.kind === 'scores') {
        const hs = Number(evt.home || 0);
        const as = Number(evt.away || 0);
        setMatchData(prev => ({ ...prev, homeScore: hs, awayScore: as, score: { home: hs, away: as } }));
        if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
        if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
        setLocalSimActive(false);
      } else if (evt.kind === 'odds') {
        const h = typeof evt.home === 'number' ? evt.home : Number(evt.home || 0);
        const a = typeof evt.away === 'number' ? evt.away : Number(evt.away || 0);
        setMatchData(prev => ({ ...prev, odds: { ...prev.odds, home: h, away: a } }));
        setLiveSeries(prev => {
          const ts = Date.now();
          const lastT = prev.length ? prev[prev.length - 1].t : 0;
          return [...prev.slice(-119), { t: lastT + 1, ts, home: h, away: a }];
        });
        if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
        if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
        setLocalSimActive(false);
      } else if (evt.kind === 'event') {
        const ts = typeof evt.ts === 'number' ? evt.ts : Date.now();
        const t = String(evt.type || '').trim() || 'event';
        setEvents(prev => {
          const next = [{ ts, type: t }, ...prev];
          return next.slice(0, 20);
        });
      }
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [isLive, matchData.matchId]);
  // 轮询视图（后端数据存在时更新 UI；本地模拟时不覆盖比分）
  useEffect(() => {
    const fid = normalizeId(String(matchData.matchId || ''));
    if (!fid) { try { console.log('[live/view:tick] skip', { reason: 'empty matchId' }); } catch (e) {} ; return; }
    let alive = true;
    const tick = async () => {
      try {
        const res = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: fid, latest: true, limit: 1 }, timeoutMs: 8000 });
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (!alive || !list.length) return;
        const row = list[0] || {};
        const bps = (n: any) => Number(n || 0);
        const h = Number((bps(row.live_odds_home_bps) || bps(row.odds_home_bps)) / 10000 || matchData.odds.home);
        const a = Number((bps(row.live_odds_away_bps) || bps(row.odds_away_bps)) / 10000 || matchData.odds.away);
        const homeName = String(row?.home_name ?? matchData.teams.home.name);
        const awayName = String(row?.away_name ?? matchData.teams.away.name);
        const rawStatus = String(row?.status ?? '').toLowerCase();
        const status = rawStatus === 'active' ? 'live' : rawStatus;
        try { console.log('[markets/raw:tick]', { fixtureId: fid, status, homeScore: row?.home_score, awayScore: row?.away_score, odds: { home: h, away: a }, simEndsAt: row?.sim_ends_at }); } catch (e) {}
        setMatchData(prev => {
          const payout = calculatePayout(prev.wager.amount, prev.wager.multiplier, prev.wager.selectedTeam, { home: h, away: a });
          const homeScore = localSimRef.current ? Number(prev.homeScore ?? 0) : Number(row?.home_score ?? prev.homeScore ?? 0);
          const awayScore = localSimRef.current ? Number(prev.awayScore ?? 0) : Number(row?.away_score ?? prev.awayScore ?? 0);
          const simEndsAt = (() => { try { const se = row?.sim_ends_at; return se ? new Date(se).getTime() : prev.simEndsAt; } catch (e) { return prev.simEndsAt; } })();
          return {
            ...prev,
            teams: { home: { code: abbr(homeName), name: homeName }, away: { code: abbr(awayName), name: awayName } },
            odds: { ...prev.odds, home: h, away: a },
            wager: { ...prev.wager, payout },
            kickoffAt: prev.kickoffAt || (status === 'live' ? Date.now() : prev.kickoffAt),
            homeScore,
            awayScore,
            simEndsAt,
            score: { home: homeScore, away: awayScore },
          };
        });
        if (status === 'live') { setIsLive(true); } else { setIsLive(false); }
        const ts = Date.now();
        setLiveSeries(prev => {
          const lastT = prev.length ? prev[prev.length - 1].t : 0;
          const point: LivePoint = { t: lastT + 1, ts, home: h, away: a };
          return [...prev.slice(-119), point];
        });
        if (lastOddsRef.current && Math.abs(lastOddsRef.current.h - h) < 0.0001 && Math.abs(lastOddsRef.current.a - a) < 0.0001) {
          unchangedCountRef.current += 1;
        } else {
          unchangedCountRef.current = 0;
          lastOddsRef.current = { h, a };
          if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
        }
        // 关闭前端本地赔率模拟（仅消费后端事件/视图）
        if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; }
        // 关闭前端本地比分模拟（仅消费后端事件/视图）
        if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; }
      } catch (e) {
        // 轮询失败不影响页面，静默忽略
      }
    };
    const id = setInterval(tick, 1000);
    tick();
    return () => { alive = false; clearInterval(id); if (devSimTimerRef.current) { clearInterval(devSimTimerRef.current); devSimTimerRef.current = null; } if (simulateScoresTimerRef.current) { clearInterval(simulateScoresTimerRef.current); simulateScoresTimerRef.current = null; } if (endCheckTimerRef.current) { clearInterval(endCheckTimerRef.current); endCheckTimerRef.current = null; } setLocalSimActive(false); };
  }, [matchData.matchId]);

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

  // 移除模拟推进；实时图表数据在 SSE 'odds' 更新时追加

  const startLive = () => {
    if (isLive) return;
    setIsLive(true);
    liveStartAtRef.current = Date.now();
    // 后端驱动：不设置 simEndsAt，不启动本地模拟定时器
    setLiveSeries([]);
    setEvents([]);
  };

  const stopLive = () => {
    setIsLive(false);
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
    settlement,
    localSimActive,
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
