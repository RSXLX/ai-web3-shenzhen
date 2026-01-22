'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSportsBetting } from '@/hooks/useSportsBetting';
import { ProbabilityChart } from '@/components/sports/ProbabilityChart';
import { PlayerStatsTable } from '@/components/sports/PlayerStatsTable';
import { LiveMatchIndicator } from '@/components/sports/LiveMatchIndicator';
import { BetPanel } from '@/components/sports/BetPanel';
import { MatchList } from '@/components/sports/MatchList';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { PaymentSuccessModal } from '@/components/ui/PaymentSuccessModal';
import { ConfirmBetModal } from '@/components/sports/ConfirmBetModal';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams } from 'next/navigation';
import { placeBet as placeBetEvm } from '@/lib/evm';
import { getWalletClient as getEvmWalletClient } from '@/lib/web3';
import UnifiedConnectModal from '@/components/wallet/UnifiedConnectModal';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { apiClient } from '@/lib/apiClient';
import { OptimizedLiveOddsChart } from '@/components/sports/OptimizedLiveOddsChart';
import { Scoreboard } from '@/components/sports/Scoreboard';
import { TeamDetailsSection } from '@/components/sports/TeamDetailsSection';
import type { LiveMatch } from '@/components/sports/LiveMatchCard';

interface SportsBettingClientProps {
  fixtureId?: string;
  isLiveSignal?: boolean;
  onBetSuccess?: () => void;
  hookData?: any;
  preset?: { team?: 'home' | 'away'; amount?: number; multiplier?: number; autoOpen?: boolean };
}

export function SportsBettingClient({ fixtureId, isLiveSignal, onBetSuccess, hookData, preset }: SportsBettingClientProps) {
  const { t } = useSimpleTranslation();
  const {
    matchData,
    chartData,
    liveChartData,
    isLive,
    isFinal,
    startLive,
    stopLive,
    updateMultiplier,
    updateWagerAmount,
    selectTeam,
    loadFixtureById,
    bets,
    placeBet,
    events,
  } = hookData ?? useSportsBetting(fixtureId);

  const uw = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || null;
  const [connectOpen, setConnectOpen] = useState(false);
  
  // Loading state for betting operations
  const [isBetting, setIsBetting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'usdc_onchain' | 'x402'>('usdc_onchain');
  const [paymentNetwork, setPaymentNetwork] = useState<'ethereum-sepolia' | 'bsc-testnet'>('bsc-testnet');
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const startTs = liveChartData.length ? liveChartData[0].ts : matchData.kickoffAt || null;
  const endTs = liveChartData.length ? liveChartData[liveChartData.length - 1].ts : startTs || null;
  const elapsedSec = startTs && endTs ? Math.floor((endTs - startTs) / 1000) : 0;
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');
  
  // Payment success modal state
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successModalData, setSuccessModalData] = useState<{
    transactionSignature?: string;
    amount?: number;
    selectedTeam?: string;
    payout?: number;
    network?: string;
  }>({});
  const [inlineSuccess, setInlineSuccess] = useState(false);
  const successGuardRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof isLiveSignal !== 'boolean') return;
    if (!isLiveSignal && isLive) { stopLive(); return; }
    if (isLiveSignal && !isLive) {
      const fid = fixtureId || matchData.matchId;
      if (!fid) { startLive(); return; }
      (async () => {
        try {
          const rawId = String(fid).replace(/^market_/i, '').replace(/^0+/, '');
          const res = await apiClient.get('/api/v1/markets/raw/by-market-id', { query: { market_id: rawId, latest: true, limit: 1 }, timeoutMs: 6000 });
          const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
          const row = list[0] || {};
          const st = String(row?.status || '').toLowerCase();
          const isFinalNow = ['final','finished','ended','complete','settled','cancelled','closed'].includes(st);
          if (!isFinalNow) startLive(); else stopLive();
        } catch {
          startLive();
        }
      })();
    }
  }, [isLiveSignal]);

  useEffect(() => {
    if (!preset) return;
    if (preset.team === 'home' || preset.team === 'away') {
      selectTeam(preset.team);
    }
    if (typeof preset.amount === 'number' && preset.amount > 0) {
      updateWagerAmount(preset.amount);
    }
    if (typeof preset.multiplier === 'number' && preset.multiplier > 0) {
      updateMultiplier(preset.multiplier);
    }
    if (preset.autoOpen) {
      setShowConfirm(true);
    }
    // run only when preset changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(preset)]);

  const sampleMatches = [
    { id: '101', teams: { home: 'Lakers', away: 'Celtics' }, odds: { home: 1.8, away: 2.1 } },
    { id: '102', teams: { home: 'Jets', away: 'Bills' }, odds: { home: 1.9, away: 1.95 } },
    { id: '103', teams: { home: 'Arsenal', away: 'Chelsea' }, odds: { home: 2.2, away: 1.7 } }
  ];

  return (
    <div className="text-foreground">
      <div className="container mx-auto px-4 py-8 mt-16">
        {/* Content Grid */}
        <Scoreboard />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 min-w-0">
            <OptimizedLiveOddsChart
              homeCode={matchData.teams.home.code}
              awayCode={matchData.teams.away.code}
              data={liveChartData}
              liquidation={matchData.odds.liquidation}
              selectedTeam={matchData.wager.selectedTeam}
              events={events}
            />
            
            <div className="mt-8">
              <TeamDetailsSection match={{
                id: matchData.matchId,
                sport: 'Basketball',
                teams: {
                  home: { 
                    name: matchData.teams.home.name, 
                    score: matchData.homeScore,
                    id: matchData.teams.home.teamId,
                    code: matchData.teams.home.code
                  },
                  away: { 
                    name: matchData.teams.away.name, 
                    score: matchData.awayScore, 
                    id: matchData.teams.away.teamId,
                    code: matchData.teams.away.code
                  }
                },
                status: {
                  isLive: isLive,
                  finished: isFinal,
                  time: isLive ? 'Live' : (isFinal ? 'Final' : 'Scheduled')
                },
                marketUrl: '',
                liveOdds: {
                  home: matchData.odds.home,
                  away: matchData.odds.away
                }
              }} />
            </div>
          </div>

          <div className="lg:col-span-1">
          <BetPanel
              home={{ code: matchData.teams.home.code, name: matchData.teams.home.name, odds: matchData.odds.home, logo: matchData.teams.home.logo }}
              away={{ code: matchData.teams.away.code, name: matchData.teams.away.name, odds: matchData.odds.away, logo: matchData.teams.away.logo }}
              selectedTeam={matchData.wager.selectedTeam}
              amount={matchData.wager.amount}
              multiplier={matchData.wager.multiplier}
              payout={matchData.wager.payout}
              liquidation={matchData.odds.liquidation}
              onSelectTeam={selectTeam}
              onAmountChange={updateWagerAmount}
              onMultiplierChange={updateMultiplier}
              fixtureId={fixtureId}
              isLoading={isBetting}
              onPlaceBet={async () => {
                const requireWallet = (process.env.NEXT_PUBLIC_REQUIRE_WALLET || 'false') === 'true';
                if (!requireWallet) { updateMultiplier(matchData.wager.multiplier); setShowConfirm(true); return; }
                const isEvm = paymentNetwork === 'ethereum-sepolia' || paymentNetwork === 'bsc-testnet';
                const hasActive = !!(paramAddr || uw.activeAddress);
                const okEvm = isEvm ? ((paramAddr && paramAddr.startsWith('0x')) || (uw.activeKind === 'EVM' && (uw.activeAddress || '').startsWith('0x'))) : true;
                if (!hasActive || !okEvm) {
                  if (isEvm) uw.setSelectedKind('EVM');
                  setConnectOpen(true);
                  return;
                }
                updateMultiplier(matchData.wager.multiplier);
                setShowConfirm(true);
              }}
            />
            <div className="mt-3 px-2">
              <p className="text-sm text-muted-foreground mb-2">{t('sports.client.paymentMethod', { network: paymentNetwork as any, currency: 'KMARK' as any })}</p>
            </div>
          </div>
        </div>

        {/* Match list */}
        <></>
        
        {/* Unified Connect Modal for on-demand connect */}
        <UnifiedConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />

        {/* Confirm Bet Modal */}
          <ConfirmBetModal
          open={showConfirm}
          onClose={() => setShowConfirm(false)}
          fixtureId={matchData.matchId}
          teamLabel={matchData.wager.selectedTeam === 'home' ? 'Home' : matchData.wager.selectedTeam === 'away' ? 'Away' : '-'}
          teamName={matchData.wager.selectedTeam === 'home' ? matchData.teams.home.name : matchData.wager.selectedTeam === 'away' ? matchData.teams.away.name : '-'}
          teamCode={matchData.wager.selectedTeam === 'home' ? matchData.teams.home.code : matchData.wager.selectedTeam === 'away' ? matchData.teams.away.code : '-'}
          amount={matchData.wager.amount}
          multiplier={matchData.wager.multiplier}
          oddsSelected={matchData.wager.selectedTeam === 'home' ? matchData.odds.home : matchData.wager.selectedTeam === 'away' ? matchData.odds.away : 0}
          payout={matchData.wager.payout}
          onConfirm={async () => {
            setIsBetting(true);
            try {
              const requireWallet = (process.env.NEXT_PUBLIC_REQUIRE_WALLET || 'false') === 'true';
              if (requireWallet && paymentMethod !== 'x402') {
                const needEvm = (paymentNetwork === 'ethereum-sepolia' || paymentNetwork === 'bsc-testnet') && !((paramAddr && paramAddr.startsWith('0x')) || (uw.activeKind === 'EVM' && (uw.activeAddress || '').startsWith('0x')));
                if (needEvm) {
                  uw.setSelectedKind('EVM');
                  setConnectOpen(true);
                  return;
                }
              }
              let key = idempotencyKey;
              if (!key) {
                const { generateId } = await import('@/lib/utils');
                key = generateId();
                setIdempotencyKey(key);
              }
              if (paymentNetwork === 'bsc-testnet' && paymentMethod === 'usdc_onchain') {
                try { if (typeof window !== 'undefined') localStorage.setItem('unified_network', 'bsc-testnet'); } catch {}
                const wc = getEvmWalletClient();
                if (!wc) throw new Error(t('sports.client.walletRequiredEvm'));
                const toWei = (v: number, d: number) => { const s = String(v); const [i, f=''] = s.split('.'); const frac = (f + '0'.repeat(d)).slice(0,d); return BigInt(i + frac); };
                const amountWei = toWei(matchData.wager.amount, 18);
                const option = matchData.wager.selectedTeam === 'home' ? 0 : 1;
                const currentOdds = BigInt(250);
                const maxSlippage = BigInt(5);
                const marketId = (() => { const n = Number(matchData.matchId); return Number.isFinite(n) ? BigInt(n) : 0n; })();
                const hash = await placeBetEvm({ marketId, amount: amountWei, option: option as 0 | 1, currentOdds, maxSlippage });
                const addrs = await wc.getAddresses();
                const evmAddr = addrs[0] || '';
                try { if (typeof window !== 'undefined' && evmAddr) localStorage.setItem('unified_wallet_address', evmAddr); } catch {}
                const { apiClient } = await import('@/lib/apiClient');
                const selectedTeamNum = matchData.wager.selectedTeam === 'home' ? 1 : 2;
                const multiplierBps = Math.round(matchData.wager.multiplier * 10000);
                const fixtureNumeric = Number(matchData.matchId);
                const marketAddress = matchData.marketAddress || `market_${String(matchData.matchId).replace(/^market_/i,'').replace(/^0+/,'')}`;
                const json = await apiClient.post('/api/v1/compat/positions', {
                  wallet_address: evmAddr || `dev_wallet_${Date.now()}`,
                  fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                  market_address: marketAddress,
                  selected_team: selectedTeamNum,
                  amount: matchData.wager.amount,
                  multiplier_bps: multiplierBps,
                  transaction_signature: String(hash),
                  idempotency_key: key,
                  network: 'bsc-testnet',
                  gateway: 'evm'
                }, { timeoutMs: 10000 });
                if (json?.ok === false) {
                  const { toUserMessage } = await import('@/lib/errors');
                  throw new Error(toUserMessage(json?.code, json?.error));
                }
                setSuccessModalData({
                  transactionSignature: String(hash),
                  amount: matchData.wager.amount,
                  selectedTeam: matchData.wager.selectedTeam === 'home' ? matchData.teams.home.name : matchData.teams.away.name,
                  payout: matchData.wager.payout,
                  network: 'bsc-testnet'
                });
                setShowSuccessModal(true);
              } else if (paymentMethod === 'x402') {
                const { apiClient } = await import('@/lib/apiClient');
                const selectedTeamNum = matchData.wager.selectedTeam === 'home' ? 1 : 2;
                const multiplierBps = Math.round(matchData.wager.multiplier * 10000);
                const oddsHomeBps = Math.round(matchData.odds.home * 10000);
                const oddsAwayBps = Math.round(matchData.odds.away * 10000);
                const fixtureNumeric = Number(matchData.matchId);
                const marketAddress = matchData.marketAddress || `market_${String(matchData.matchId).replace(/^market_/i,'').replace(/^0+/,'')}`;
                let unifiedAddr = paramAddr || uw.activeAddress || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') : null);
                if (!unifiedAddr) unifiedAddr = `dev_wallet_${Date.now()}`;
                try { if (typeof window !== 'undefined') localStorage.setItem('unified_wallet_address', unifiedAddr); } catch {}
                const netPref = uw.activeNetwork || (typeof window !== 'undefined' ? localStorage.getItem('unified_network') : null) || paymentNetwork;
                const json = await apiClient.post('/api/v1/compat/positions', {
                  wallet_address: unifiedAddr || `dev_wallet_${Date.now()}`,
                  fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                  market_address: marketAddress,
                  selected_team: selectedTeamNum,
                  amount: matchData.wager.amount,
                  multiplier_bps: multiplierBps,
                  odds_home_bps: oddsHomeBps,
                  odds_away_bps: oddsAwayBps,
                  currency: 'USDC',
                  idempotency_key: key,
                  gateway: 'x402',
                  network: netPref,
                }, { timeoutMs: 10000 });
                if (json?.ok === false) {
                  const { toUserMessage } = await import('@/lib/errors');
                  throw new Error(toUserMessage(json?.code, json?.error));
                }

                // Short Polling for Async Confirmation
                let orderData = json.data?.order || {};
                let currentStatus = orderData.onchain_status || 'PENDING';
                const orderIdInternal = orderData.id;

                if (orderIdInternal && currentStatus !== 'CONFIRMED') {
                    const pollInterval = 2000;
                    const maxAttempts = 15; // 30s
                    let attempts = 0;
                    
                    while (attempts < maxAttempts) {
                         await new Promise(r => setTimeout(r, pollInterval));
                         const statusRes = await apiClient.get(`/api/v1/orders/${orderIdInternal}`);
                         if (statusRes.ok && statusRes.data) {
                             currentStatus = statusRes.data.onchain_status;
                             if (currentStatus === 'CONFIRMED' || currentStatus === 'FAILED') break;
                         }
                         attempts++;
                    }

                    if (currentStatus === 'FAILED') {
                        throw new Error("Transaction failed on-chain. Please check your history.");
                    }
                    if (currentStatus !== 'CONFIRMED') {
                        throw new Error("Order processing timed out. Please check 'My Bets' history.");
                    }
                }

                if (successGuardRef.current !== key) {
                  successGuardRef.current = key;
                  setInlineSuccess(true);
                  setShowConfirm(false);
                  setTimeout(() => setInlineSuccess(false), 1500);
                }
              }

              // 本地 UI 记录（用于即时反馈）
              placeBet();

              

              // 外部回调：刷新列表/统计
              onBetSuccess?.();
            } catch (e: any) {
              console.error('place bet failed:', e);
              alert(e?.message || t('sports.client.placeFailed'));
            } finally {
              setIsBetting(false);
            }
          }}
        />

        {/* Payment Success Modal */}
        <PaymentSuccessModal
          isOpen={showSuccessModal}
          onClose={() => setShowSuccessModal(false)}
          transactionSignature={successModalData.transactionSignature}
          amount={successModalData.amount}
          selectedTeam={successModalData.selectedTeam}
          payout={successModalData.payout}
          network={successModalData.network}
        />
        {inlineSuccess && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[220] w-[90%] max-w-md">
            <div className="w-full text-center text-sm text-green-600 bg-green-100 border border-green-200 rounded py-2">
              {t('sports.client.betSuccess')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
