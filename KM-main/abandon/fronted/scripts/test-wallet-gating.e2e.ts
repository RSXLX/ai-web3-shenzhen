import { chromium } from 'playwright'

function arg(name: string, def?: string) {
  const a = process.argv
  const i = a.indexOf(`--${name}`)
  if (i >= 0 && a[i + 1] && !a[i + 1].startsWith('--')) return a[i + 1]
  const kv = a.find(s => s.startsWith(`--${name}=`))
  if (kv) return kv.split('=')[1]
  return def
}

async function main() {
  const url = String(arg('url', 'http://localhost:3000'))
  const headed = !!arg('headed')
  const browser = await chromium.launch({ headless: !headed })
  const page = await browser.newPage()
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  try { await page.waitForLoadState('networkidle', { timeout: 10000 }) } catch {}
  const netSol = await page.$('text=Solana Devnet')
  if (netSol) await netSol.click()
  const place = await page.$('text=/Place/i') || await page.$('text=下注')
  if (place) await place.click()
  await page.waitForSelector('text=连接钱包', { timeout: 10000 })
  console.log(JSON.stringify({ step: 'solana_prompt_ok' }))
  await page.keyboard.press('Escape')
  const netEvm = await page.$('text=Ethereum Sepolia')
  if (netEvm) await netEvm.click()
  const place2 = await page.$('text=/Place/i') || await page.$('text=下注')
  if (place2) await place2.click()
  await page.waitForSelector('text=连接钱包', { timeout: 10000 })
  console.log(JSON.stringify({ step: 'evm_prompt_ok' }))
  await browser.close()
}

main()