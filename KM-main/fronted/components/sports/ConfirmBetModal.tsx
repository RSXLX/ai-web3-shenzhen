"use client";

import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface ConfirmBetModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  fixtureId?: string;
  teamLabel: string; // 'Home' | 'Away'
  teamName: string;
  teamCode: string;
  amount: number;
  multiplier: number;
  oddsSelected: number; // 当前选择队伍的赔率
  payout: number;
}

export function ConfirmBetModal({
  open,
  onClose,
  onConfirm,
  fixtureId,
  teamLabel,
  teamName,
  teamCode,
  amount,
  multiplier,
  oddsSelected,
  payout,
}: ConfirmBetModalProps) {
  const { t } = useSimpleTranslation();
  const [walletInfo, setWalletInfo] = useState<string>('未连接');
  useEffect(() => {
    const kind = typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_kind') || '' : '';
    const client = typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_client') || '' : '';
    const net = typeof window !== 'undefined' ? localStorage.getItem('unified_network') || '' : '';
    const addr = typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') || '' : '';
    const short = addr && addr.length > 10 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
    const display = kind && client && net ? `${kind} · ${client} @ ${net}${short ? ` · ${short}` : ''}` : t('sports.confirm.walletNotConnected');
    setWalletInfo(display);
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('sports.confirm.title')}</DialogTitle>
          <DialogDescription>
            {t('sports.confirm.walletNotConnected')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.fixtureId')}</span>
            <span className="font-medium">{fixtureId ?? '-'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.team')}</span>
            <span className="font-medium">{teamLabel} · {teamName} ({teamCode})</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.walletSource')}</span>
            <span className="font-medium">{walletInfo}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.amount')}</span>
            <span className="font-medium">{amount.toFixed(2)} KMARK</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.odds')}</span>
            <span className="font-medium">{oddsSelected.toFixed(2)}x</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.multiplier')}</span>
            <span className="font-medium">{multiplier.toFixed(2)}x</span>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('sports.confirm.payout')}</span>
            <span className="font-bold text-primary">{payout.toFixed(2)} KMARK</span>
          </div>
        </div>
        <div className="flex gap-2 justify-end mt-4">
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={async () => { await onConfirm(); onClose(); }}>{t('sports.confirm.submit')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}