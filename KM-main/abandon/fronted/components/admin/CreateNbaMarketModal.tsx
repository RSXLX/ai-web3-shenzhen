'use client';
import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { adminApi } from '@/lib/api'

type Props = {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
}

export default function CreateNbaMarketModal({ open, onClose, onSuccess }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    market_id: '',
    title: '',
    option_a: '',
    option_b: '',
    home_name: '',
    away_name: '',
    home_code: '',
    away_code: '',
    home_tricode: '',
    away_tricode: '',
    league: 'NBA',
    start_time: '',
    end_time: '',
    status: 'pending',
    game_status_text: '',
    period: '',
    clock_seconds: '',
    is_neutral: false as boolean,
    leaders: '',
    periods: '',
    pre_odds_home: '',
    pre_odds_away: '',
    live_odds_home: '',
    live_odds_away: '',
    onchain: true as boolean,
    note: '',
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      console.group('Admin/Create NBA Market')
      console.time('create-nba-total')
      console.log('Step 1: Validate JSON fields')
      let leadersJson: any | undefined = undefined
      let periodsJson: any | undefined = undefined
      if (form.leaders) { try { leadersJson = JSON.parse(form.leaders) } catch { setError('leaders JSON 解析失败'); setLoading(false); return } }
      if (form.periods) { try { periodsJson = JSON.parse(form.periods) } catch { setError('periods JSON 解析失败'); setLoading(false); return } }
      const manualPayload = {
        market_id: form.market_id ? Number(form.market_id) : undefined,
        title: form.title,
        description: '',
        option_a: form.option_a,
        option_b: form.option_b,
        home_name: form.home_name || undefined,
        away_name: form.away_name || undefined,
        home_code: form.home_code ? Number(form.home_code) : undefined,
        away_code: form.away_code ? Number(form.away_code) : undefined,
        home_tricode: form.home_tricode || undefined,
        away_tricode: form.away_tricode || undefined,
        league: form.league,
        start_time: new Date(form.start_time).toISOString(),
        end_time: form.end_time ? new Date(form.end_time).toISOString() : undefined,
        status: form.status,
        game_status_text: form.game_status_text || undefined,
        period: form.period ? Number(form.period) : undefined,
        clock_seconds: form.clock_seconds ? Number(form.clock_seconds) : undefined,
        is_neutral: !!form.is_neutral,
        leaders: leadersJson,
        periods: periodsJson,
        pre_odds_home: form.pre_odds_home ? Number(form.pre_odds_home) : undefined,
        pre_odds_away: form.pre_odds_away ? Number(form.pre_odds_away) : undefined,
        live_odds_home: form.live_odds_home ? Number(form.live_odds_home) : undefined,
        live_odds_away: form.live_odds_away ? Number(form.live_odds_away) : undefined,
        onchain: form.onchain,
        note: form.note || undefined,
      }
      console.log('Step 2: Create local market (manual)', manualPayload)
      const manualResp = await adminApi.markets.createNbaMarketManual(manualPayload)
      console.log('Local market created', manualResp)

      console.log('Step 3: Onchain flag', { onchain: form.onchain })
      console.log('Onchain creation is delegated to backend when onchain=true')
      console.timeEnd('create-nba-total')
      console.groupEnd()
      setLoading(false)
      onClose()
      onSuccess && onSuccess()
    } catch (e: any) {
      console.error('Create NBA market failed', e)
      setLoading(false)
      setError(String(e?.message || e))
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50">
      <form onSubmit={submit} className="bg-card text-card-foreground border border-border rounded-lg p-6 w-full max-w-4xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4">新建NBA市场</h3>

        <table className="w-full text-sm">
          <tbody>
            <tr>
              <td className="p-2 w-1/4"><Label>市场ID</Label></td>
              <td className="p-2"><Input value={form.market_id} onChange={e=>setForm({...form, market_id: e.target.value})} placeholder="可选" /></td>
              <td className="p-2 w-1/4"><Label>联赛</Label></td>
              <td className="p-2"><Input value={form.league} onChange={e=>setForm({...form, league: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>标题</Label></td>
              <td className="p-2" colSpan={3}><Input value={form.title} onChange={e=>setForm({...form, title: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>主队(Option A)</Label></td>
              <td className="p-2"><Input value={form.option_a} onChange={e=>setForm({...form, option_a: e.target.value})} /></td>
              <td className="p-2"><Label>客队(Option B)</Label></td>
              <td className="p-2"><Input value={form.option_b} onChange={e=>setForm({...form, option_b: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>主队名称</Label></td>
              <td className="p-2"><Input value={form.home_name} onChange={e=>setForm({...form, home_name: e.target.value})} /></td>
              <td className="p-2"><Label>客队名称</Label></td>
              <td className="p-2"><Input value={form.away_name} onChange={e=>setForm({...form, away_name: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>主队ID</Label></td>
              <td className="p-2"><Input value={form.home_code} onChange={e=>setForm({...form, home_code: e.target.value})} /></td>
              <td className="p-2"><Label>客队ID</Label></td>
              <td className="p-2"><Input value={form.away_code} onChange={e=>setForm({...form, away_code: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>主队缩写</Label></td>
              <td className="p-2"><Input value={form.home_tricode} onChange={e=>setForm({...form, home_tricode: e.target.value})} /></td>
              <td className="p-2"><Label>客队缩写</Label></td>
              <td className="p-2"><Input value={form.away_tricode} onChange={e=>setForm({...form, away_tricode: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>开始时间</Label></td>
              <td className="p-2"><Input type="datetime-local" value={form.start_time} onChange={e=>setForm({...form, start_time: e.target.value})} /></td>
              <td className="p-2"><Label>结束时间</Label></td>
              <td className="p-2"><Input type="datetime-local" value={form.end_time} onChange={e=>setForm({...form, end_time: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>状态</Label></td>
              <td className="p-2">
                <Select value={form.status} onValueChange={(v)=>setForm({...form, status: v})}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="选择状态" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">pending</SelectItem>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="settled">settled</SelectItem>
                    <SelectItem value="cancelled">cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </td>
              <td className="p-2"><Label>中立场地</Label></td>
              <td className="p-2"><input type="checkbox" checked={form.is_neutral} onChange={e=>setForm({...form, is_neutral: e.target.checked})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>状态文案</Label></td>
              <td className="p-2"><Input value={form.game_status_text} onChange={e=>setForm({...form, game_status_text: e.target.value})} /></td>
              <td className="p-2"><Label>节次</Label></td>
              <td className="p-2"><Input value={form.period} onChange={e=>setForm({...form, period: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>时钟(秒)</Label></td>
              <td className="p-2"><Input value={form.clock_seconds} onChange={e=>setForm({...form, clock_seconds: e.target.value})} /></td>
              <td className="p-2"><Label>备注</Label></td>
              <td className="p-2"><Input value={form.note} onChange={e=>setForm({...form, note: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2 align-top"><Label>领袖(leaders JSON)</Label></td>
              <td className="p-2" colSpan={3}><Textarea className="text-sm" rows={4} value={form.leaders} onChange={e=>setForm({...form, leaders: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2 align-top"><Label>分节比分(periods JSON)</Label></td>
              <td className="p-2" colSpan={3}><Textarea className="text-sm" rows={4} value={form.periods} onChange={e=>setForm({...form, periods: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>预设赔率(home)</Label></td>
              <td className="p-2"><Input value={form.pre_odds_home} onChange={e=>setForm({...form, pre_odds_home: e.target.value})} /></td>
              <td className="p-2"><Label>预设赔率(away)</Label></td>
              <td className="p-2"><Input value={form.pre_odds_away} onChange={e=>setForm({...form, pre_odds_away: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>实时赔率(home)</Label></td>
              <td className="p-2"><Input value={form.live_odds_home} onChange={e=>setForm({...form, live_odds_home: e.target.value})} /></td>
              <td className="p-2"><Label>实时赔率(away)</Label></td>
              <td className="p-2"><Input value={form.live_odds_away} onChange={e=>setForm({...form, live_odds_away: e.target.value})} /></td>
            </tr>
            <tr>
              <td className="p-2"><Label>创建后同步上链</Label></td>
              <td className="p-2"><input type="checkbox" checked={form.onchain} onChange={e=>setForm({...form, onchain: e.target.checked})} /></td>
              <td className="p-2"></td>
              <td className="p-2"></td>
            </tr>
          </tbody>
        </table>

        {error && <div className="text-red-500 text-sm mt-2">{error}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>取消</Button>
          <Button type="submit" disabled={loading}>{loading ? '提交中...' : '提交'}</Button>
        </div>
      </form>
    </div>
  )
}
