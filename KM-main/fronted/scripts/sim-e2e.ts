export {};

/*
  E2E simulation test
  Usage:
    npx tsx fronted/scripts/sim-e2e.ts \
      --backend http://127.0.0.1:8080 \
      --email admin@kmarket.local --password admin123 \
      --duration 12 --tick 500 --stepMin 1 --stepMax 2
*/

type View = {
  ok: boolean
  status: string
  homeScore: number
  awayScore: number
  liveOdds: { home: number; away: number }
  preOdds: { home: number; away: number }
  homeTeam: string
  awayTeam: string
}

function arg(name: string, def?: string) {
  const idx = process.argv.findIndex(a => a === `--${name}`)
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1]
  return def
}

async function main() {
  const backend = arg('backend', process.env.BACKEND || 'http://127.0.0.1:8080')!
  const email = arg('email', process.env.ADMIN_EMAIL || 'admin@kmarket.local')!
  const password = arg('password', process.env.ADMIN_PASSWORD || 'admin123')!
  const duration = parseInt(arg('duration', '12')!)
  const tick = parseInt(arg('tick', '500')!)
  const stepMin = parseInt(arg('stepMin', '1')!)
  const stepMax = parseInt(arg('stepMax', '2')!)

  const headers = { 'content-type': 'application/json' }
  const loginResp = await fetch(`${backend}/api/v1/admin/auth/login`, {
    method: 'POST', headers, body: JSON.stringify({ email, password })
  })
  const loginJson: any = await loginResp.json().catch(() => ({}))
  if (!loginResp.ok || !loginJson?.data?.token) {
    console.error('Admin login failed', loginJson)
    process.exit(1)
  }
  const token = loginJson.data.token as string

  const simResp = await fetch(`${backend}/api/v1/admin/nba/simulate-market`, {
    method: 'POST', headers: { ...headers, authorization: `Bearer ${token}` },
    body: JSON.stringify({ duration_secs: duration, tick_ms: tick, step_min: stepMin, step_max: stepMax })
  })
  const simJson: any = await simResp.json().catch(() => ({}))
  if (!simResp.ok || !simJson?.success) {
    console.error('simulate-market failed', simJson)
    process.exit(1)
  }
  const mid = String(simJson.data.market_id)
  const title = simJson.data.title

  let becameLiveAt: string | null = null
  let firstScoreAt: string | null = null
  let oddsChanged = false
  let baseHome = 0, baseAway = 0

  const view0 = await fetch(`${backend}/api/v1/sports/live/view?market_id=${mid}`).then(r => r.json()) as View
  baseHome = view0?.liveOdds?.home || 0
  baseAway = view0?.liveOdds?.away || 0

  for (let i = 0; i < Math.max(20, Math.ceil(duration / 2)); i++) {
    await new Promise(r => setTimeout(r, 1000))
    const v = await fetch(`${backend}/api/v1/sports/live/view?market_id=${mid}`).then(r => r.json()) as View
    if (!becameLiveAt && v?.status === 'live') becameLiveAt = new Date().toISOString()
    if (!firstScoreAt && ((v?.homeScore ?? 0) > 0 || (v?.awayScore ?? 0) > 0)) firstScoreAt = new Date().toISOString()
    if (!oddsChanged && (v?.liveOdds?.home !== baseHome || v?.liveOdds?.away !== baseAway)) oddsChanged = true
    if (becameLiveAt && firstScoreAt && oddsChanged) break
  }

  let finalView: View | null = null
  const deadline = Date.now() + (duration + 15) * 1000
  while (Date.now() < deadline) {
    const v = await fetch(`${backend}/api/v1/sports/live/view?market_id=${mid}`).then(r => r.json()) as View
    if (v?.status === 'final') { finalView = v; break }
    await new Promise(r => setTimeout(r, 1000))
  }

  // Admin markets row（option 名称校验）
  let optionA = '', optionB = ''
  {
    const list = await fetch(`${backend}/api/v1/admin/markets?limit=200&page=1`, {
      headers: { authorization: `Bearer ${token}` }
    }).then(r => r.json()).catch(() => null) as any
    if (list?.data?.items?.length) {
      const row = list.data.items.find((x: any) => String(x.market_id) === mid)
      if (row) { optionA = row.option_a; optionB = row.option_b }
    }
  }

  const summary = {
    market_id: mid,
    title,
    optionA, optionB,
    optionNamesOk: !!(optionA && optionB && optionA !== 'HOME' && optionB !== 'AWAY'),
    becameLiveAt, firstScoreAt, oddsChanged,
    final: finalView ? {
      status: finalView.status,
      homeScore: finalView.homeScore,
      awayScore: finalView.awayScore,
      liveOdds: finalView.liveOdds,
    } : null,
  }
  console.log(JSON.stringify(summary, null, 2))

  // Basic assertions
  const fails: string[] = []
  if (!summary.optionNamesOk) fails.push('optionA/optionB 不是球队名')
  if (!becameLiveAt) fails.push('未进入live')
  if (!firstScoreAt) fails.push('比分未变化（窗口可能过短）')
  if (!oddsChanged) fails.push('赔率未变化（窗口可能过短）')
  if (!finalView) fails.push('未在时限内进入final')
  if (fails.length) {
    console.error('ASSERTIONS FAILED:', fails)
    process.exit(1)
  }
}

main().catch(e => { console.error(e); process.exit(1) })