'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/apiClient';

type Props = {
  fixtureId?: string;
  sseConnected?: boolean;
  onStatusChange?: (st: { backendOnline: boolean; simActive: boolean; isFinal: boolean }) => void;
};

export default function BackendStatusBanner({ fixtureId, sseConnected, onStatusChange }: Props) {
  const [backendOnline, setBackendOnline] = React.useState<boolean>(true);
  const [simActive, setSimActive] = React.useState<boolean>(false);
  const [isFinal, setIsFinal] = React.useState<boolean>(false);
  const [probing, setProbing] = React.useState<boolean>(false);

  const probe = React.useCallback(async () => {
    setProbing(true);
    try {
      let ok = true;
      try {
        // 使用 /api/v1 路由以走 Next.js rewrites，避免 /health 未被前端代理
        const h = await apiClient.get('/api/v1/sports/fixtures', { query: { page: 1, limit: 1 }, timeoutMs: 4000 });
        ok = !!h;
      } catch {
        ok = false;
      }
      setBackendOnline(ok);
      let sim = false;
      let fnl = false;
      if (ok && fixtureId) {
        try {
          const v = await apiClient.get('/api/v1/sports/live/view', { query: { fixture_id: String(fixtureId) }, timeoutMs: 5000 });
          const stRaw = String((v?.status || v?.data?.status || '')).toLowerCase();
          fnl = stRaw === 'final' || stRaw === 'closed';
          const sst: any = (v?.simStartedAt ?? v?.data?.simStartedAt) || null;
          const set: any = (v?.simEndsAt ?? v?.data?.simEndsAt) || null;
          const sTs = sst ? new Date(sst as any).getTime() : 0;
          const eTs = set ? new Date(set as any).getTime() : 0;
          const now = Date.now();
          sim = sTs > 0 && eTs > 0 && now >= sTs && now <= eTs && !fnl;
        } catch {}
      }
      setSimActive(sim);
      setIsFinal(fnl);
      onStatusChange?.({ backendOnline: ok, simActive: sim, isFinal: fnl });
    } finally {
      setProbing(false);
    }
  }, [fixtureId, onStatusChange]);

  React.useEffect(() => {
    let alive = true;
    const run = async () => { if (!alive) return; await probe(); };
    run();
    const t = setInterval(run, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [probe]);

  const Badge = ({ ok, text }: { ok: boolean; text: string }) => (
    <span className={`px-2 py-0.5 rounded text-xs ${ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{text}</span>
  );

  return (
    <div className="w-full mb-2">
      <div className="flex items-center justify-between rounded-md border p-2 bg-muted/30">
        <div className="flex items-center gap-2 text-xs">
          <Badge ok={backendOnline} text={`Backend: ${backendOnline ? 'Online' : 'Offline'}`} />
          {typeof sseConnected === 'boolean' && (
            <Badge ok={!!sseConnected} text={`SSE: ${sseConnected ? 'Connected' : 'Disconnected'}`} />
          )}
          <Badge ok={simActive} text={`Sim: ${simActive ? 'Active' : 'Idle'}`} />
          {isFinal && <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700">Final</span>}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={probe} disabled={probing}>重试</Button>
        </div>
      </div>
    </div>
  );
}