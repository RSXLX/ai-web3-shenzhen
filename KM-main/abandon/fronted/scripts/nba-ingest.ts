import 'dotenv/config'

type Game = {
  gameId: string
  homeTeam: { teamName: string }
  awayTeam: { teamName: string }
  gameTimeUTC?: string
  status?: string
}

const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/$/, '')
const adminToken = process.env.ADMIN_BEARER_TOKEN || ''
const sourceUrl = process.env.NBA_SCOREBOARD_URL || ''

function toIso(v?: string) {
  try { return v ? new Date(v).toISOString() : new Date().toISOString() } catch { return new Date().toISOString() }
}

function mapStatus(s?: string) {
  const v = String(s || '').toLowerCase()
  if (v.includes('final') || v.includes('ended')) return 'settled'
  if (v.includes('live') || v.includes('in')) return 'active'
  return 'pending'
}

async function fetchJson(u: string, init?: RequestInit) {
  const r = await fetch(u, init)
  const ct = r.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await r.json().catch(() => ({})) : await r.text().catch(() => '')
  return { ok: r.ok, status: r.status, body }
}

async function fetchJsonWithRetry(u: string, init: RequestInit | undefined, attempts = 3, delayMs = 1000) {
  let last: any = null
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchJson(u, init)
      if (res.ok) return res
      last = res
    } catch (e) { last = e }
    await new Promise(r => setTimeout(r, delayMs * Math.pow(2, i)))
  }
  return last || { ok: false, status: 0, body: null }
}

async function getMarketInternalId(marketId: string) {
  const u = `${base}/markets/${encodeURIComponent(marketId)}`
  const { ok, body } = await fetchJsonWithRetry(u, undefined, 3, 500)
  const data = ok ? (body?.data ?? body) : null
  return Number(data?.id ?? 0) || 0
}

async function createAdminMarket(payload: any) {
  const u = `${base}/admin/markets`
  const { ok, status, body } = await fetchJsonWithRetry(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(adminToken ? { authorization: `Bearer ${adminToken}` } : {}) },
    body: JSON.stringify(payload),
  }, 3, 500)
  return { ok, status, body }
}

async function updateAdminMarket(id: number, payload: any) {
  const u = `${base}/admin/markets/${id}`
  const { ok, status, body } = await fetchJsonWithRetry(u, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(adminToken ? { authorization: `Bearer ${adminToken}` } : {}) },
    body: JSON.stringify(payload),
  }, 3, 500)
  return { ok, status, body }
}

async function pushLiveScores(marketId: string, home: number, away: number) {
  const u = `${base}/sports/live/scores`
  return fetchJsonWithRetry(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ market_id: marketId, ts: Date.now(), home, away }),
  }, 2, 300)
}

async function pushLiveOdds(marketId: string, home: number, away: number) {
  const u = `${base}/sports/live/odds`
  return fetchJsonWithRetry(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ market_id: marketId, ts: Date.now(), home, away }),
  }, 2, 300)
}

async function viewSync(marketId: string) {
  const u = `${base}/sports/live/view?market_id=${encodeURIComponent(marketId)}`
  return fetchJson(u)
}

function parseArgs() {
  const args = process.argv.slice(2)
  const out: Record<string, any> = { dry: false, limit: 0, pushLive: false, viewSync: false }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--dry-run') out.dry = true
    else if (a === '--push-live') out.pushLive = true
    else if (a === '--view-sync') out.viewSync = true
    else if (a === '--limit') { out.limit = Number(args[i + 1] || '0'); i++ }
    else if (a === '--source') { out.source = String(args[i + 1] || ''); i++ }
  }
  return out
}

async function main() {
  const opts = parseArgs()
  const src = String(opts.source || sourceUrl || '')
  if (!src) { console.log('NBA_SCOREBOARD_URL 未设置，跳过拉取'); return }
  const { ok, body } = await fetchJsonWithRetry(src, undefined, 3, 800)
  if (!ok) { console.log('拉取失败', body); return }
  const games: Game[] = Array.isArray(body?.games) ? body.games : Array.isArray(body?.data) ? body.data : []
  if (!Array.isArray(games) || games.length === 0) { console.log('无比赛数据'); return }
  const list = (opts.limit && opts.limit > 0) ? games.slice(0, opts.limit) : games

  for (const g of list) {
    const marketIdStr = String(g.gameId || '').trim()
    const cleanNumericId = marketIdStr.replace(/\D+/g, '')
    const marketIdNum = Number(cleanNumericId || Date.now())
    const homeName = String(g?.homeTeam?.teamName || '').trim() || 'Home'
    const awayName = String(g?.awayTeam?.teamName || '').trim() || 'Away'
    const teamCodeMap: Record<string, number> = {
      'Lakers': 1610612747,
      'Warriors': 1610612744,
      'Celtics': 1610612738,
      'Bulls': 1610612741,
      'Heat': 1610612748,
    }
    const homeCode = teamCodeMap[homeName] ?? -1
    const awayCode = teamCodeMap[awayName] ?? -1
    const startISO = toIso(g.gameTimeUTC)
    const endISO = new Date(new Date(startISO).getTime() + 2 * 60 * 60 * 1000).toISOString()
    const statusVal = mapStatus(g.status)

    const createPayload: any = {
      market_id: marketIdNum,
      title: `${homeName} vs ${awayName}`,
      description: `${homeName} vs ${awayName}`,
      option_a: homeName,
      option_b: awayName,
      start_time: startISO,
      end_time: endISO,
      status: statusVal,
      home_code: homeCode,
      away_code: awayCode,
      home_name: homeName,
      away_name: awayName,
    }

    if (opts.dry) {
      console.log('DRY create', marketIdStr, createPayload)
      continue
    }

    let internalId = await getMarketInternalId(marketIdStr)
    if (internalId > 0) {
      const updatePayload: any = {
        title: createPayload.title,
        description: createPayload.description,
        start_time: createPayload.start_time,
        end_time: createPayload.end_time,
        status: createPayload.status,
        home_code: homeCode,
        away_code: awayCode,
        home_name: homeName,
        away_name: awayName,
      }
      const res = await updateAdminMarket(internalId, updatePayload)
      console.log('update', marketIdStr, res.status, res.body?.data || res.body)
    } else {
      const res = await createAdminMarket(createPayload)
      console.log('create', marketIdStr, res.status, res.body?.data || res.body)
      if (res.ok) internalId = Number(res.body?.data?.id ?? 0) || internalId
    }

    if (opts.pushLive && statusVal === 'active') {
      await pushLiveScores(marketIdStr, 0, 0)
      await pushLiveOdds(marketIdStr, 1.9, 1.95)
      if (opts.viewSync) {
        const v = await viewSync(marketIdStr)
        console.log('viewSync', marketIdStr, v.status)
      }
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1) })