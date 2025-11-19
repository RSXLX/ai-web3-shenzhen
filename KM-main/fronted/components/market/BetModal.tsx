'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { X, TrendingUp, TrendingDown, Clock, Users, ExternalLink } from 'lucide-react';
import { Market } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency, formatTimeLeft, formatPercentage, formatDateTime } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { ConfirmBetModal } from '@/components/sports/ConfirmBetModal';
import { PaymentSuccessModal } from '@/components/ui/PaymentSuccessModal';
import { useWallet } from '@solana/wallet-adapter-react';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams } from 'next/navigation';
import { PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { sendSplTokenTransferWithLedger, sendSolTransferWithLedger } from '@/lib/solana-ledger';
import { getSolPriceUsd, usdcToLamportsBySolPrice } from '@/lib/rates';
import { placeBet as placeBetEvm } from '@/lib/evm';
import { getWalletClient as getEvmWalletClient } from '@/lib/web3';

interface BetModalProps {
  isOpen: boolean;
  onClose: () => void;
  market: Market;
  selectedOutcome: 'yes' | 'no';
  onBet: (betData: { marketId: string; outcome: 'yes' | 'no'; amount: string }) => void;
}

export function BetModal({ isOpen, onClose, market, selectedOutcome, onBet }: BetModalProps) {
  const { t } = useSimpleTranslation();
  const wallet = useWallet();
  const uw = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || null;
  const [betAmount, setBetAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [inlineSuccess, setInlineSuccess] = useState(false);
  const [successModalData, setSuccessModalData] = useState<{
    transactionSignature?: string;
    amount?: number;
    selectedTeam?: string;
    payout?: number;
    network?: string;
  }>({});
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'usdc_onchain' | 'x402'>('usdc_onchain');
  const [paymentToken, setPaymentToken] = useState<'USDC' | 'SOL'>('USDC');
  const [paymentNetwork, setPaymentNetwork] = useState<'solana-devnet' | 'ethereum-sepolia' | 'bsc-testnet'>('solana-devnet');

  const successGuardRef = useRef<string | null>(null);

  const currentPrice = selectedOutcome === 'yes' ? market.probability : (1 - market.probability);
  const potentialReturn = betAmount ? (parseFloat(betAmount) / currentPrice) : 0;
  const profit = potentialReturn - parseFloat(betAmount || '0');

  const minAmount = useMemo(() => Number(process.env.NEXT_PUBLIC_BET_MIN || '0.01'), []);
  const maxAmount = useMemo(() => Number(process.env.NEXT_PUBLIC_BET_MAX || '1000'), []);
  const requireWallet = useMemo(() => (process.env.NEXT_PUBLIC_REQUIRE_WALLET || 'false') === 'true', []);
  const disableLedger = useMemo(() => (process.env.NEXT_PUBLIC_DISABLE_LEDGER || 'false') === 'true', []);
  const usdcMint = useMemo(() => process.env.NEXT_PUBLIC_USDC_MINT || '', []);

  function validateAmount(v: string): string | null {
    if (!v || v.trim().length === 0) return '请输入金额';
    const n = Number(v);
    if (!Number.isFinite(n)) return '金额必须为数字';
    if (n < minAmount) return `最低金额为 ${minAmount}`;
    if (n > maxAmount) return `最高金额为 ${maxAmount}`;
    const parts = v.split('.');
    if (parts[1] && parts[1].length > 2) return '最多保留两位小数';
    return null;
  }

  useEffect(() => {
    const err = validateAmount(betAmount);
    setAmountError(err);
  }, [betAmount]);

  useEffect(() => {
    // 查询 USDC 余额（若配置了 USDC_MINT 且钱包已连接）
    (async () => {
      try {
        if (!isOpen || !wallet.publicKey || !usdcMint) {
          setUsdcBalance(null);
          return;
        }
        setCheckingBalance(true);
        const { apiClient } = await import('@/lib/apiClient');
        const json = await apiClient.get('/api/wallet/balance', {
          query: { address: wallet.publicKey.toBase58(), mints: usdcMint },
          timeoutMs: 5000,
        });
        const mintInfo = (json?.balances || []).find((b: any) => b.mint === usdcMint);
        if (mintInfo) {
          const n = Number(mintInfo.amount) / Math.pow(10, Number(mintInfo.decimals || 6));
          setUsdcBalance(n);
        } else {
          setUsdcBalance(0);
        }
      } catch (e) {
        setUsdcBalance(null);
      } finally {
        setCheckingBalance(false);
      }
    })();
  }, [isOpen, wallet.publicKey, usdcMint]);

  const handleBet = async () => {
    const err = validateAmount(betAmount);
    if (err) {
      setAmountError(err);
      return;
    }
    if (requireWallet && paymentNetwork === 'solana-devnet' && !wallet.publicKey) {
      alert('请先连接钱包');
      return;
    }
    const amt = Number(betAmount);
    if (paymentNetwork === 'solana-devnet' && usdcBalance != null && usdcBalance < amt) {
      alert('USDC 余额不足');
      return;
    }
    setShowConfirm(true);
    if (!idempotencyKey) {
      const { generateId } = await import('@/lib/utils');
      setIdempotencyKey(generateId());
    }
  };

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-end"
          onClick={handleOverlayClick}
        >
          <motion.div
            initial={{ x: 400 }}
            animate={{ x: 0 }}
            exit={{ x: 400 }}
            className="w-96 h-full bg-background shadow-xl overflow-y-auto "
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 bg-background  p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-foreground">{t('bet.placeBet')}</h2>
                <Button variant="ghost" size="icon" onClick={onClose}>
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </div>

            {/* Market Info */}
            <div className="p-6 ">
              <div className="relative h-32 rounded-lg overflow-hidden mb-4">
                <img
                  src={market.imageUrl}
                  alt={market.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black bg-opacity-40 flex items-end">
                  <div className="p-4 text-white">
                    <h3 className="font-semibold line-clamp-2">{market.title}</h3>
                  </div>
                </div>
              </div>

              {/* Market Stats */}
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-foreground">
                    {formatCurrency(market.totalVolume, '')}
                  </div>
                  <div className="text-sm text-muted-foreground">{t('bet.volume')}</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground flex items-center justify-center">
                    <Users className="w-5 h-5 mr-1" />
                    {market.participants}
                  </div>
                  <div className="text-sm text-muted-foreground">Participants</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground flex items-center justify-center">
                    <Clock className="w-5 h-5 mr-1" />
                    {formatTimeLeft(market.endDate).split(' ')[0]}
                  </div>
                  <div className="text-sm text-muted-foreground">Time Left</div>
                </div>
              </div>
            </div>

            {/* Bet Selection */}
            <div className="p-6 ">
              <h3 className="font-medium mb-4 text-foreground">Select Outcome</h3>
              <div className="grid grid-cols-2 gap-3">
                <div 
                  className={`p-4 rounded-lg  cursor-pointer transition-all ${
                    selectedOutcome === 'yes' 
                      ? ' bg-green-500/10' 
                      : 'hover:bg-accent'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <TrendingUp className="w-5 h-5 text-green-600" />
                      <span className="font-medium">YES</span>
                    </div>
                    <span className="text-green-600 font-bold">
                      {formatPercentage(market.probability)}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Price: ${currentPrice.toFixed(3)}
                  </div>
                </div>

                <div 
                  className={`p-4 rounded-lg  cursor-pointer transition-all ${
                    selectedOutcome === 'no' 
                      ? ' bg-red-500/10' 
                      : 'hover:bg-accent'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <TrendingDown className="w-5 h-5 text-red-600" />
                      <span className="font-medium">NO</span>
                    </div>
                    <span className="text-red-600 font-bold">
                      {formatPercentage(1 - market.probability)}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Price: ${(1 - currentPrice).toFixed(3)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bet Amount */}
            <div className="p-6 ">
              <h3 className="font-medium mb-4 text-foreground">{t('bet.amount')}</h3>
              <div className="space-y-4">
                <div>
                  <Input
                    type="number"
                    placeholder="Enter amount in KMARK"
                    value={betAmount}
                    onChange={(e) => setBetAmount(e.target.value)}
                    className="text-lg"
                    min={minAmount}
                    max={maxAmount}
                    step={0.01}
                  />
                  {amountError && (
                    <p className="text-xs text-red-600 mt-1">{amountError}</p>
                  )}
                  {checkingBalance && (
                    <p className="text-xs text-muted-foreground mt-1">正在检查余额...</p>
                  )}
                  {usdcBalance != null && (
                    <p className="text-xs text-muted-foreground mt-1">可用余额：{formatCurrency(usdcBalance)}</p>
                  )}
                </div>

                {/* Quick Amount Buttons */}
                <div className="grid grid-cols-4 gap-2">
                  {[10, 25, 50, 100].map((amount) => (
                    <Button
                      key={amount}
                      variant="outline"
                      size="sm"
                      onClick={() => setBetAmount(amount.toString())}
                    >
                      ${amount}
                    </Button>
                  ))}
                </div>
                <div className="space-y-2">
                  <h4 className="text-sm text-muted-foreground">支付方式</h4>
                  <div className="flex gap-2">
                    <Button variant={paymentMethod === 'usdc_onchain' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentMethod('usdc_onchain')}>USDC 链上</Button>
                    <Button variant={paymentMethod === 'x402' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentMethod('x402')}>x402</Button>
                  </div>
                  <div className="mt-2">
                    <h4 className="text-sm text-muted-foreground">网络</h4>
                    <div className="flex gap-2">
                      <Button variant={paymentNetwork === 'solana-devnet' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentNetwork('solana-devnet')}>Solana Devnet</Button>
                      <Button variant={paymentNetwork === 'ethereum-sepolia' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentNetwork('ethereum-sepolia')}>Ethereum Sepolia</Button>
                      <Button variant={paymentNetwork === 'bsc-testnet' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentNetwork('bsc-testnet')}>BSC Testnet</Button>
                    </div>
                  </div>
                  {paymentMethod === 'usdc_onchain' && (
                    <div className="mt-2">
                      <h4 className="text-sm text-muted-foreground">支付币种</h4>
                      <div className="flex gap-2">
                        <Button variant={paymentToken === 'USDC' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentToken('USDC')}>USDC</Button>
                        <Button variant={paymentToken === 'SOL' ? 'default' : 'outline'} size="sm" onClick={() => setPaymentToken('SOL')}>SOL</Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Expected Returns */}
            {betAmount && parseFloat(betAmount) > 0 && (
              <div className="p-6  bg-muted/30">
                <h3 className="font-medium mb-4 text-foreground">{t('bet.expectedReturn')}</h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Your bet:</span>
                    <span className="font-medium text-foreground">{formatCurrency(parseFloat(betAmount))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Potential return:</span>
                    <span className="font-medium text-foreground">{formatCurrency(potentialReturn)}</span>
                  </div>
                  <div className="flex justify-between pt-3">
                    <span className="text-muted-foreground">Potential profit:</span>
                    <span className={`font-bold ${profit > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(profit)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Market Details */}
            <div className="p-6 bg-muted/30">
              <h3 className="font-medium mb-4 text-foreground">Market Details</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Description:</span>
                  <p className="mt-1 text-foreground">{market.description}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">End Date:</span>
                  <p className="mt-1 text-foreground">{formatDateTime(market.endDate)}</p>
                </div>
                {market.sourceUrl && (
                  <div>
                    <span className="text-muted-foreground">Source:</span>
                    <a 
                      href={market.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex items-center text-primary hover:text-primary/80"
                    >
                      View source <ExternalLink className="w-3 h-3 ml-1" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="sticky bottom-0 bg-background  p-6">
              <Button
                onClick={handleBet}
                disabled={!!amountError || !betAmount || parseFloat(betAmount) <= 0 || isLoading}
                className="w-full"
                size="lg"
              >
                {isLoading ? 'Placing Bet...' : `Place ${selectedOutcome.toUpperCase()} Bet`}
              </Button>
              <p className="text-xs text-muted-foreground text-center mt-2">
                预测市场存在风险，请谨慎参与；下注即表示同意服务条款
              </p>
            </div>
            {/* Confirm Bet Modal */}
            <ConfirmBetModal
              open={showConfirm}
              onClose={() => setShowConfirm(false)}
              fixtureId={market.id}
              teamLabel={selectedOutcome === 'yes' ? 'YES' : 'NO'}
              teamName={market.title}
              teamCode={selectedOutcome === 'yes' ? 'Y' : 'N'}
              amount={Number(betAmount || 0)}
              multiplier={1}
              oddsSelected={selectedOutcome === 'yes' ? (1 / currentPrice) : (1 / (1 - currentPrice))}
              payout={potentialReturn}
              onConfirm={async () => {
                setIsLoading(true);
                try {
                  if (paymentNetwork !== 'solana-devnet' && paymentMethod === 'usdc_onchain') {
                    try { if (typeof window !== 'undefined') localStorage.setItem('unified_network', paymentNetwork); } catch {}
                    const wc = getEvmWalletClient();
                    if (!wc) throw new Error('请安装或打开 EVM 钱包');
                    const parseAmount = (v: string, decimals: number) => {
                      const [i, f = ''] = String(v).split('.');
                      const frac = (f + '0'.repeat(decimals)).slice(0, decimals);
                      return BigInt(i + frac);
                    };
                    const amount = parseAmount(betAmount, 18);
                    const option = selectedOutcome === 'yes' ? 0 : 1;
                    const odds = Math.max(1, Math.floor((1 / currentPrice) * 1e18));
                    const currentOdds = BigInt(odds);
                    const maxSlippage = 10000000000000000n;
                    const marketId = (() => {
                      const n = Number(market.id);
                      return Number.isFinite(n) ? BigInt(n) : BigInt(0);
                    })();
                    const hash = await placeBetEvm({ marketId, amount, option: option as 0 | 1, currentOdds, maxSlippage });
                    const addrs = await wc.getAddresses();
                    const evmAddr = addrs[0] || '';
                    const { apiClient } = await import('@/lib/apiClient');
                    const selectedTeamNum = selectedOutcome === 'yes' ? 1 : 2;
                    const multiplierBps = Math.round(1 * 10000);
                    const fixtureNumeric = Number(market.id);
                    const marketAddress = Number.isFinite(fixtureNumeric) ? `market_${fixtureNumeric}` : `market_${market.id}`;
                    const json = await apiClient.post('/api/v1/compat/positions', {
                      wallet_address: evmAddr || `dev_wallet_${Date.now()}`,
                      fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                      market_address: marketAddress,
                      selected_team: selectedTeamNum,
                      amount: Number(betAmount),
                      multiplier_bps: multiplierBps,
                      transaction_signature: String(hash),
                      idempotency_key: idempotencyKey,
                      network: paymentNetwork,
                      gateway: 'evm'
                    }, { timeoutMs: 10000 });
                    if (json?.ok === false) {
                      const { toUserMessage } = await import('@/lib/errors');
                      throw new Error(toUserMessage(json?.code, json?.error));
                    }
                    try { await onBet?.({ marketId: market.id, outcome: selectedOutcome, amount: betAmount }); } catch {}
                    setSuccessModalData({
                      transactionSignature: String(hash),
                      amount: Number(betAmount),
                      selectedTeam: selectedOutcome.toUpperCase(),
                      payout: potentialReturn,
                      network: paymentNetwork
                    });
                    setShowSuccessModal(true);
              } else if (paymentMethod === 'x402') {
                const { apiClient } = await import('@/lib/apiClient');
                const selectedTeamNum = selectedOutcome === 'yes' ? 1 : 2;
                const multiplierBps = Math.round(1 * 10000);
                const fixtureNumeric = Number(market.id);
                const marketAddress = Number.isFinite(fixtureNumeric) ? `market_${fixtureNumeric}` : `market_${market.id}`;
                const unifiedAddr = paramAddr || uw.activeAddress || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') : null) || wallet.publicKey?.toBase58() || null;
                const netPref = uw.activeNetwork || (typeof window !== 'undefined' ? localStorage.getItem('unified_network') : null) || paymentNetwork;
                const json = await apiClient.post('/api/v1/compat/positions', {
                  wallet_address: unifiedAddr || wallet.publicKey?.toBase58() || `dev_wallet_${Date.now()}`,
                  fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                  market_address: marketAddress,
                  selected_team: selectedTeamNum,
                  amount: Number(betAmount),
                  multiplier_bps: multiplierBps,
                  currency: 'USDC',
                  idempotency_key: idempotencyKey,
                  gateway: 'x402',
                  network: netPref,
                }, { timeoutMs: 10000 });
                    if (json?.ok === false) {
                      const { toUserMessage } = await import('@/lib/errors');
                      throw new Error(toUserMessage(json?.code, json?.error));
                    }
                    try { await onBet?.({ marketId: market.id, outcome: selectedOutcome, amount: betAmount }); } catch {}
                    if (successGuardRef.current !== idempotencyKey) {
                      successGuardRef.current = idempotencyKey || null;
                      setInlineSuccess(true);
                      setShowConfirm(false);
                      setTimeout(() => {
                        setInlineSuccess(false);
                        onClose();
                      }, 1500);
                    }
                } else {
                  let signature = `dev_${Date.now()}`;
                  let walletAddr = (paramAddr || uw.activeAddress || wallet.publicKey?.toBase58() || `dev_wallet_${Date.now()}`);
                    if (!disableLedger && wallet.publicKey) {
                      const platform = new PublicKey(String(process.env.NEXT_PUBLIC_PLATFORM_SOL_ADDRESS));
                      const usdcMintStr = String(process.env.NEXT_PUBLIC_USDC_MINT || '');
                      if (!usdcMintStr) throw new Error('USDC mint not configured');
                      const usdcMint = new PublicKey(usdcMintStr);
                      if (paymentToken === 'USDC') {
                        const usdcTokens = Number(betAmount);
                        const memo = { type: 'bet', marketId: market.id, outcome: selectedOutcome, amount_usdc: usdcTokens, ts: Date.now() };
                        const res = await sendSplTokenTransferWithLedger(
                          { publicKey: wallet.publicKey!, sendTransaction: wallet.sendTransaction },
                          usdcMint,
                          platform,
                          usdcTokens,
                          undefined,
                          memo,
                          { reason: 'bet' }
                        );
                        signature = res.signature;
                      } else {
                        const usd = await getSolPriceUsd();
                        const lamports = usdcToLamportsBySolPrice(Number(betAmount), usd);
                        const memoPayload = { type: 'bet', marketId: market.id, outcome: selectedOutcome, amount_usdc: Number(betAmount), ts: Date.now() };
                        const res = await sendSolTransferWithLedger(
                          { publicKey: wallet.publicKey!, sendTransaction: wallet.sendTransaction },
                          platform,
                          lamports,
                          memoPayload,
                          { reason: 'bet' }
                        );
                        signature = res.signature;
                      }
                      walletAddr = wallet.publicKey!.toBase58();
                    }

                    const selectedTeamNum = selectedOutcome === 'yes' ? 1 : 2;
                    const multiplierBps = Math.round(1 * 10000);
                    const fixtureNumeric = Number(market.id);
                    const marketAddress = Number.isFinite(fixtureNumeric) ? `market_${fixtureNumeric}` : `market_${market.id}`;
                    const { apiClient } = await import('@/lib/apiClient');
                    const json = await apiClient.post('/api/v1/compat/positions', {
                      wallet_address: walletAddr,
                      fixture_id: Number.isFinite(fixtureNumeric) ? fixtureNumeric : undefined,
                      market_address: marketAddress,
                      selected_team: selectedTeamNum,
                      amount: Number(betAmount),
                      multiplier_bps: multiplierBps,
                      transaction_signature: signature,
                      idempotency_key: idempotencyKey,
                    }, { timeoutMs: 10000 });
                    if (json?.ok === false) {
                      const { toUserMessage } = await import('@/lib/errors');
                      throw new Error(toUserMessage(json?.code, json?.error));
                    }
                    try { await onBet?.({ marketId: market.id, outcome: selectedOutcome, amount: betAmount }); } catch {}
                    setSuccessModalData({
                      transactionSignature: signature,
                      amount: Number(betAmount),
                      selectedTeam: selectedOutcome.toUpperCase(),
                      payout: potentialReturn,
                      network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet'
                    });
                    setShowSuccessModal(true);
                  }
                } catch (e: any) {
                  console.error('Place market bet failed:', e);
                  alert(e?.message || '下单失败');
                } finally {
                  setIsLoading(false);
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
              <div className="absolute bottom-24 left-0 w-full px-6">
                <div className="w-full text-center text-sm text-green-600 bg-green-100 border border-green-200 rounded py-2">
                  下注成功
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
