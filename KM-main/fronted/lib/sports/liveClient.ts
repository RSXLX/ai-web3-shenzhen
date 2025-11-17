function ensureApiV1(baseUrl: string) {
  const trimmed = baseUrl.replace(/\/$/, '')
  if (/\/api\/v1$/i.test(trimmed)) return trimmed
  return `${trimmed}/api/v1`
}

export function subscribeFixtureStream(
  baseUrl: string,
  fixtureId: string,
  onMessage: (data: any) => void,
  onOpen?: () => void,
  onError?: () => void,
  onClose?: () => void,
) {
  const origin = ensureApiV1(baseUrl)
  const token = (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_API_TOKEN : undefined) || ''
  let stopped = false
  let timer: any = null
  const buildUrl = () => {
    const u = `${origin}/sports/live/stream?market_id=${encodeURIComponent(fixtureId)}`
    return token ? `${u}&token=${encodeURIComponent(token)}` : u
  }
  const connect = () => {
    const tokenExists = !!token
    const es = tokenExists ? new EventSource(buildUrl(), { withCredentials: true } as any) : new EventSource(buildUrl())
    ;(es as any).onopen = () => { try { onOpen && onOpen() } catch (e) {} }
    es.addEventListener('update', (e: any) => {
      try { const d = JSON.parse(e.data); onMessage(d) } catch (e) {}
    })
    es.onerror = () => {
      try { onError && onError() } catch (e) {}
      es.close()
      if (stopped) return
      const wait = timer ? Math.min(30000, (typeof timer.wait === 'number' ? timer.wait * 2 : 2000)) : 2000
      timer = { wait }
      setTimeout(() => { if (!stopped) connect() }, wait)
    }
    return es
  }
  const es = connect()
  return () => { stopped = true; try { es.close(); onClose && onClose() } catch (e) {}; if (timer) { timer = null } }
}
