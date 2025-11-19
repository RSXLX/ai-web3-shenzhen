'use client';

import React, { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { 
  TrendingUp, 
  TrendingDown, 
  Clock,
  DollarSign,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { formatDateTime, formatKMARK } from '@/lib/utils';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface BetInfo {
  id: string;
  matchId: string;
  fixtureId: string;
  homeTeam: string;
  awayTeam: string;
  selectedTeam: string;
  teamName: string;
  odds: number;
  amount: number;
  multiplier: number;
  expectedPayout: number;
  type: string;
  status: 'confirmed' | 'pending' | 'settled';
  timestamp: string;
  transactionSignature?: string;
  pnl?: number;
}

interface MyBetProps {
  className?: string;
  fixtureId?: string;
  refreshTrigger?: number; // 用于触发刷新
}

function lamportsToSol(lamports: number): number {
  return lamports / 1_000_000_000;
}


export function MyBet({ fixtureId, className, refreshTrigger }: MyBetProps) {
  const wallet = useWallet();
  const uw = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || null;
  const { t } = useSimpleTranslation();
  const [bets, setBets] = useState<BetInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedBets, setExpandedBets] = useState<Set<string>>(new Set());

  const [hydrated, setHydrated] = useState(false);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const r = uw.resolveAddress();
      const addr = paramAddr || r.address || uw.activeAddress || uw.address || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') : null) || wallet.publicKey?.toBase58() || null;
      setResolvedAddress(addr);
    } catch {
      setResolvedAddress(null);
    }
  }, [hydrated, wallet.publicKey, uw.activeAddress, uw.address, paramAddr]);

  // 获取用户的投注记录
  const fetchUserBets = async () => {
    const resolved = uw.resolveAddress();
    const addr = paramAddr || resolved.address || uw.activeAddress || uw.address || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') : null) || wallet.publicKey?.toBase58();
    if (!addr) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const { apiClient } = await import('@/lib/apiClient');
      const query: Record<string, string> = { status: 'current' };

      // 如果提供了fixtureId，则添加到查询参数中以限制结果为当前比赛
      if (fixtureId) {
        query.fixture_id = String(fixtureId);
      }

      const data = await apiClient.get(`/api/v1/compat/users/${encodeURIComponent(addr)}/positions`, {
        query,
        timeoutMs: 10000
      });
      
      if (!data || data.ok === false) {
        // 如果API失败，使用模拟数据进行测试
        console.warn('API failed, using mock data:', data?.error);
        const mockBets = generateMockBets();
        setBets(mockBets);
        return;
      }

      // 转换数据格式
      const formattedBets: BetInfo[] = ((data.bets ?? data.positions) || []).map((bet: any) => {
        // 计算赔率
        let odds = 1.85; // 默认赔率
        if (bet.odds_home_bps && bet.odds_away_bps) {
          odds = bet.selected_team === 1 
            ? bet.odds_home_bps / 10000 
            : bet.odds_away_bps / 10000;
        } else if (bet.odds_home_bps && bet.selected_team === 1) {
          odds = bet.odds_home_bps / 10000;
        } else if (bet.odds_away_bps && bet.selected_team === 2) {
          odds = bet.odds_away_bps / 10000;
        }

        // 计算预期赔付
        const multiplier = bet.multiplier_bps ? bet.multiplier_bps / 10000 : 1;
        const expectedPayout = typeof bet.payout_expected === 'string'
          ? parseFloat(bet.payout_expected)
          : (bet.payout_expected ?? (bet.amount * odds * multiplier));

        // 确定队伍名称
        const homeTeam = bet.home_name || bet.market?.home_team;
        const awayTeam = bet.away_name || bet.market?.away_team;
        const teamName = bet.selected_team === 1 ? homeTeam : awayTeam;

        return {
          id: bet.id || bet.bet_address || `bet_${Date.now()}_${Math.random()}`,
          matchId: bet.fixture_id || bet.matchId || 'unknown',
          fixtureId: bet.fixture_id || bet.matchId || 'unknown',
          homeTeam,
          awayTeam,
          selectedTeam: bet.selected_team === 1 ? 'home' : 'away',
          teamName,
          odds,
          amount: bet.amount || 0,
          multiplier,
          expectedPayout,
          type: bet.position_type || 'OPEN',
          status: bet.confirmation_status === 'confirmed' ? 'confirmed' : 
                  bet.status === 1 ? 'confirmed' : 'pending',
          timestamp: bet.created_at || bet.timestamp || new Date().toISOString(),
          transactionSignature: bet.transaction_signature || bet.signature,
          pnl: bet.pnl || 0
        };
      });

      // 进一步过滤，确保只显示当前比赛的投注（以防后端未正确过滤）
      let filteredBets = formattedBets;
      if (fixtureId) {
        filteredBets = formattedBets.filter(bet => 
          bet.fixtureId === fixtureId || 
          bet.matchId === fixtureId || 
          bet.id === fixtureId
        );
      }

      setBets(filteredBets);
    } catch (err: any) {
      setError(err.message);
      console.error('获取投注记录失败:', err);
      
      // 如果出错，使用模拟数据
      const mockBets = generateMockBets();
      setBets(mockBets);
    } finally {
      setLoading(false);
    }
  };

  // 生成模拟投注数据
  const generateMockBets = (): BetInfo[] => {
    return [
      {
        id: 'nba-lal-bos-001',
        matchId: 'nba-lal-bos-001',
        fixtureId: 'nba-lal-bos-001',
        homeTeam: 'Lakers',
        awayTeam: 'Celtics',
        selectedTeam: 'home',
        teamName: 'Lakers',
        odds: 1.85,
        amount: 5000, // 0.000005 SOL in lamports
        multiplier: 2.0,
        expectedPayout: 18500, // 5000 * 1.85 * 2.0
        type: 'OPEN',
        status: 'confirmed',
        timestamp: '2025/10/30 10:52:45',
        transactionSignature: '34Cdz3u1TR...',
        pnl: 0
      }
    ];
  };

  useEffect(() => {
    if (!hydrated || !resolvedAddress) return;
    fetchUserBets();
  }, [hydrated, resolvedAddress, wallet.publicKey, uw.activeAddress, paramAddr, fixtureId, refreshTrigger]);

  const toggleBetExpansion = (betId: string) => {
    const newExpanded = new Set(expandedBets);
    if (newExpanded.has(betId)) {
      newExpanded.delete(betId);
    } else {
      newExpanded.add(betId);
    }
    setExpandedBets(newExpanded);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <Badge variant="default" className="bg-green-100 text-green-800">{t('sports.mybet.status.confirmed')}</Badge>;
      case 'pending':
        return <Badge variant="secondary">{t('sports.mybet.status.pending')}</Badge>;
      case 'settled':
        return <Badge variant="outline">{t('sports.mybet.status.settled')}</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (!hydrated || !resolvedAddress) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.mybet.title')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 text-center">
          <p className="text-muted-foreground">{t('sports.mybet.connectHint')}</p>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.mybet.title')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 text-center">
          <p className="text-muted-foreground">{t('sports.mybet.loading')}</p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.mybet.title')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 text-center">
          <p className="text-red-500">{t('sports.mybet.errorPrefix')} {error}</p>
          <Button 
            variant="outline" 
            size="sm" 
            className="mt-2"
            onClick={fetchUserBets}
          >
            {t('sports.mybet.retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (bets.length === 0) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.mybet.title')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 text-center">
          <Clock className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">
            {fixtureId ? t('sports.mybet.emptyFixture') : t('sports.mybet.emptyAll')}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-lg flex items-center">
          <DollarSign className="w-5 h-5 mr-2" />
          {t('sports.mybet.title')} ({bets.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <div className="space-y-3">
          {bets.map((bet) => (
            <div key={bet.id} className="border rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex-1">
                  <h4 className="font-medium text-sm">
                    {bet.homeTeam} {t('sports.mybet.vs')} {bet.awayTeam}
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(bet.timestamp)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(bet.status)}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleBetExpansion(bet.id)}
                    className="p-1"
                  >
                    {expandedBets.has(bet.id) ? 
                      <ChevronUp className="w-4 h-4" /> : 
                      <ChevronDown className="w-4 h-4" />
                    }
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">{t('sports.mybet.amount')}</span>
                  <p>{formatKMARK(bet.amount)}</p>
                </div>
              </div>

              {expandedBets.has(bet.id) && (
                <>
                  <Separator className="my-2" />
                  <div className="space-y-2 text-xs">
                    <h5 className="font-medium">{t('sports.mybet.section.title')}</h5>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-muted-foreground">{t('sports.mybet.section.odds')}</span>
                        <p className="font-medium">{bet.odds.toFixed(2)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('sports.mybet.section.expectedPayout')}</span>
                        <p className="font-medium">{formatKMARK(bet.expectedPayout)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('sports.mybet.section.type')}</span>
                        <p className="font-medium">{bet.type}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{t('sports.mybet.section.team')}</span>
                        <p className="font-medium">{bet.teamName}</p>
                      </div>
                    </div>
                    
                    {bet.pnl !== undefined && bet.pnl !== 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">{t('sports.mybet.section.pnl')}</span>
                        <span className={`font-medium flex items-center ${bet.pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {bet.pnl >= 0 ? <TrendingUp className="w-3 h-3 mr-1" /> : <TrendingDown className="w-3 h-3 mr-1" />}
                          {formatKMARK(lamportsToSol(bet.pnl))}
                        </span>
                      </div>
                    )}
                    
                    {bet.transactionSignature && (
                      <div>
                        <span className="text-muted-foreground">{t('sports.mybet.section.signature')}</span>
                        <p className="font-mono text-xs break-all">
                          {bet.transactionSignature.slice(0, 20)}...
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}