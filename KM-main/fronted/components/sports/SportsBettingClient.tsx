'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSportsBetting } from '@/hooks/useSportsBetting';
import { OddsChart } from '@/components/sports/OddsChart';
import { LiveOddsChart } from '@/components/sports/LiveOddsChart';
import { LiveMatchIndicator } from '@/components/sports/LiveMatchIndicator';
import { BetPanel } from '@/components/sports/BetPanel';
import { MatchList } from '@/components/sports/MatchList';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { PaymentSuccessModal } from '@/components/ui/PaymentSuccessModal';
import { ConfirmBetModal } from '@/components/sports/ConfirmBetModal';
import { useWallet } from '@solana/wallet-adapter-react';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams } from 'next/navigation';
import { sendWithLedger } from '@/lib/solana-ledger';
import { sendSplTokenTransferWithLedger } from '@/lib/solana-ledger';
import { placeBet as placeBetEvm } from '@/lib/evm';
import { getWalletClient as getEvmWalletClient } from '@/lib/web3';
import { getSolPriceUsd, usdcToLamportsBySolPrice } from '@/lib/rates';
import { Transaction, TransactionInstruction, PublicKey } from '@solana/web3.js';
import UnifiedConnectModal from '@/components/wallet/UnifiedConnectModal';
import { useSimpleTranslation } from '@/lib/i18n-simple';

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
    startLive,
    stopLive,
    updateMultiplier,
    updateWagerAmount,
    selectTeam,
    loadFixtureById,
    bets,
    placeBet,
  } = hookData ?? useSportsBetting(fixtureId);

  const wallet = useWallet();
  const uw = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || null;
  const [connectOpen, setConnectOpen] = useState(false);
  
  // Loading state for betting operations
  const [isBetting, setIsBetting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'usdc_onchain' | 'x402'>('usdc_onchain');
  const [paymentNetwork, setPaymentNetwork] = useState<'solana-devnet' | 'ethereum-sepolia' | 'bsc-testnet'>('bsc-testnet');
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
    if (typeof isLiveSignal === 'boolean') {
      if (isLiveSignal && !isLive) startLive();
      if (!isLiveSignal && isLive) stopLive();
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            {isLive ? (
              <LiveOddsChart
                homeCode={matchData.teams.home.code}
                awayCode={matchData.teams.away.code}
                data={liveChartData}
                liquidation={matchData.odds.liquidation}
                selectedTeam={matchData.wager.selectedTeam}
              />
            ) : (
              <OddsChart
                homeCode={matchData.teams.home.code}
                awayCode={matchData.teams.away.code}
                odds={matchData.odds}
                selectedTeam={matchData.wager.selectedTeam}
              />
            )}
          </div>

          <div className="lg:col-span-1">
          <BetPanel
              home={{ code: matchData.teams.home.code, name: matchData.teams.home.name, odds: matchData.odds.home }}
              away={{ code: matchData.teams.away.code, name: matchData.teams.away.name, odds: matchData.odds.away }}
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
                const isSolana = paymentNetwork === 'solana-devnet';
                const isEvm = paymentNetwork === 'ethereum-sepolia' || paymentNetwork === 'bsc-testnet';
                const hasActive = !!(paramAddr || uw.activeAddress || wallet.publicKey?.toBase58());
                const okSol = isSolana ? !!(paramAddr || wallet.publicKey) : true;
                const okEvm = isEvm ? ((paramAddr && paramAddr.startsWith('0x')) || (uw.activeKind === 'EVM' && (uw.activeAddress || '').startsWith('0x'))) : true;
                if (!hasActive || !okSol || !okEvm) {
                  if (isSolana) uw.setSelectedKind('Solana'); else if (isEvm) uw.setSelectedKind('EVM');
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
                const needSol = paymentNetwork === 'solana-devnet' && !wallet.publicKey;
                const needEvm = (paymentNetwork === 'ethereum-sepolia' || paymentNetwork === 'bsc-testnet') && !((paramAddr && paramAddr.startsWith('0x')) || (uw.activeKind === 'EVM' && (uw.activeAddress || '').startsWith('0x')));
                if (needSol || needEvm) {
                  uw.setSelectedKind(needSol ? 'Solana' : 'EVM');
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
                const unifiedAddr = paramAddr || uw.activeAddress || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') : null) || wallet.publicKey?.toBase58() || null;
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
                if (successGuardRef.current !== key) {
                  successGuardRef.current = key;
                  setInlineSuccess(true);
                  setShowConfirm(false);
                  setTimeout(() => setInlineSuccess(false), 1500);
                }
              } else {
                const disableLedger = (process.env.NEXT_PUBLIC_DISABLE_LEDGER || 'false') === 'true';
                let signature = `dev_${Date.now()}`;
                let walletAddr = paramAddr || uw.activeAddress || wallet.publicKey?.toBase58() || `dev_wallet_${Date.now()}`;
                if (!disableLedger && wallet.publicKey) {
                  const platform = new PublicKey(String(process.env.NEXT_PUBLIC_PLATFORM_SOL_ADDRESS));
                  const usdcMintStr = String(process.env.NEXT_PUBLIC_USDC_MINT || '');
                  if (!usdcMintStr) throw new Error('USDC mint not configured');
                  const usdcMint = new PublicKey(usdcMintStr);
                  // 若使用 SOL 价格折算 USDC
                  const useSolPrice = (process.env.NEXT_PUBLIC_BET_USE_SOL_PRICE || 'false') === 'true';
                  let usdcTokens = matchData.wager.amount;
                  if (useSolPrice) {
                    const usd = await getSolPriceUsd();
                    usdcTokens = matchData.wager.amount * usd;
                  }
                  const memo = { type: 'bet', matchId: matchData.matchId, team: matchData.wager.selectedTeam, amount_usdc: usdcTokens, ts: Date.now() };
                  const res = await sendSplTokenTransferWithLedger(
                    { publicKey: wallet.publicKey!, sendTransaction: wallet.sendTransaction },
                    usdcMint,
                    platform,
                    usdcTokens,
                    undefined,
                    memo,
                    { reason: 'bet', fixtureId: matchData.matchId }
                  );
                  signature = res.signature;
                  walletAddr = wallet.publicKey!.toBase58();
                }

                // 调用后端开仓，写入数据库
                const selectedTeamNum = matchData.wager.selectedTeam === 'home' ? 1 : 2;
                const multiplierBps = Math.round(matchData.wager.multiplier * 10000);
                const oddsHomeBps = Math.round(matchData.odds.home * 10000);
                const oddsAwayBps = Math.round(matchData.odds.away * 10000);
                const fixtureNumeric = Number(matchData.matchId);
                const marketAddress = matchData.marketAddress || `market_${String(matchData.matchId).replace(/^market_/i,'').replace(/^0+/,'')}`;
                const { apiClient } = await import('@/lib/apiClient');
                const json = await apiClient.post('/api/v1/compat/positions', {
                  wallet_address: walletAddr,
                  fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                  market_address: marketAddress,
                  selected_team: selectedTeamNum,
                  amount: matchData.wager.amount,
                  multiplier_bps: multiplierBps,
                  odds_home_bps: oddsHomeBps,
                  odds_away_bps: oddsAwayBps,
                  transaction_signature: signature,
                  idempotency_key: idempotencyKey,
                }, { timeoutMs: 10000 });
                if (json?.ok === false) {
                  const { toUserMessage } = await import('@/lib/errors');
                  throw new Error(toUserMessage(json?.code, json?.error));
                }
                setSuccessModalData({
                  transactionSignature: signature,
                  amount: matchData.wager.amount,
                  selectedTeam: matchData.wager.selectedTeam === 'home'
                    ? matchData.teams.home.name
                    : matchData.teams.away.name,
                  payout: matchData.wager.payout,
                  network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet'
                });
                setShowSuccessModal(true);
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
