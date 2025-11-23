import 'dotenv/config'

const ADDRESS = process.env.TEST_WALLET_ADDR || '0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772'
const CHAIN_ID = Number(process.env.TEST_CHAIN_ID || 97)
const BACKEND_BASE_RAW = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '')
const BACKEND_BASE = BACKEND_BASE_RAW.endsWith('/api/v1') ? BACKEND_BASE_RAW : `${BACKEND_BASE_RAW}/api/v1`

async function main() {
  const pk = process.env.TEST_WALLET_PK || ''
  console.log('[simulate] backend =', BACKEND_BASE)
  console.log('[simulate] address =', ADDRESS)
  console.log('[simulate] chainId =', CHAIN_ID)

  // 1) 获取后端 SIWE 挑战
  const qs = new URLSearchParams({ address: ADDRESS, chain_id: String(CHAIN_ID), ts: String(Date.now()) }).toString()
  const nonceResp = await fetch(`${BACKEND_BASE}/auth/siwe/nonce?${qs}`, { cache: 'no-store' })
  const ct = nonceResp.headers.get('content-type') || ''
  const nonceData = ct.includes('application/json') ? await nonceResp.json() : { error: await nonceResp.text() }
  if (!nonceResp.ok) throw new Error(`[nonce] HTTP ${nonceResp.status}: ${typeof nonceData === 'string' ? nonceData : nonceData?.error || 'error'}`)
  const message = (nonceData as any)?.data?.message || (nonceData as any)?.message
  const challengeId = (nonceData as any)?.data?.challenge_id || (nonceData as any)?.challenge_id
  const nonce = (nonceData as any)?.data?.nonce || (nonceData as any)?.nonce
  console.log('[simulate] challenge_id =', challengeId)
  console.log('[simulate] nonce =', nonce)
  // 2) 使用私钥签名（需要 TEST_WALLET_PK）
  if (!pk) {
    console.error('[simulate] TEST_WALLET_PK 未设置，无法完成签名与登录。请在环境变量中提供钱包私钥。')
    console.error('例如：$env:TEST_WALLET_PK="0x..." 或在 .env.local 中设置 TEST_WALLET_PK')
    return
  }
  const { privateKeyToAccount } = await import('viem/accounts')
  const account = privateKeyToAccount(pk as `0x${string}`)
  const derived = account.address
  console.log('[simulate] derived address =', derived)
  if (derived.toLowerCase() !== ADDRESS.toLowerCase()) {
    console.warn('[simulate] 警告：私钥导出的地址与目标地址不一致')
  }
  const signature = await account.signMessage({ message })
  console.log('[simulate] signature =', signature.slice(0, 14) + '...' )

  // 3) 后端校验并返回用户 JWT
  const verifyResp = await fetch(`${BACKEND_BASE}/auth/siwe/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challenge_id: challengeId, address: ADDRESS, signature }),
  })
  const vct = verifyResp.headers.get('content-type') || ''
  const vdata = vct.includes('application/json') ? await verifyResp.json() : { error: await verifyResp.text() }
  if (!verifyResp.ok || !(vdata as any)?.success) throw new Error(`[verify] HTTP ${verifyResp.status}: ${typeof vdata === 'string' ? vdata : vdata?.error || 'error'}`)
  const token = (vdata as any)?.data?.token || (vdata as any)?.token
  console.log('[simulate] user token len =', (token || '').length)

  // 4) 使用 Authorization 调用奖励状态（证明用户态）
  const stResp = await fetch(`${BACKEND_BASE}/rewards/status`, { headers: { Authorization: `Bearer ${token}` } })
  const stct = stResp.headers.get('content-type') || ''
  const stdata = stct.includes('application/json') ? await stResp.json() : { error: await stResp.text() }
  console.log('[simulate] rewards/status:', stResp.status, typeof stdata === 'object' ? (stdata?.data || stdata) : stdata)

  // 5) 可选：发起一次签到
  try {
    const ckResp = await fetch(`${BACKEND_BASE}/rewards/checkin`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({}) })
    const ckct = ckResp.headers.get('content-type') || ''
    const ckdata = ckct.includes('application/json') ? await ckResp.json() : { error: await ckResp.text() }
    console.log('[simulate] rewards/checkin:', ckResp.status, ckdata)
  } catch (e) {
    console.log('[simulate] rewards/checkin failed:', (e as any)?.message || e)
  }
}

main().catch((e) => {
  console.error('[simulate] error:', e?.message || e)
  process.exitCode = 1
})