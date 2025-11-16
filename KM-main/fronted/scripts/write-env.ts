import fs from 'fs'
import path from 'path'
function parseArgs() { const args = process.argv.slice(2); const out: any = {}; for (let i = 0; i < args.length; i += 2) { const k = args[i]; const v = args[i + 1]; if (k && v) out[k.replace(/^--/, '')] = v; } return out; }
function upsertEnv(file: string, kv: Record<string, string>) { let content = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''; const lines = content.split(/\r?\n/).filter(Boolean); const map: Record<string, string> = {}; for (const ln of lines) { const idx = ln.indexOf('='); if (idx > 0) { map[ln.slice(0, idx)] = ln.slice(idx + 1); } }
  for (const k of Object.keys(kv)) { map[k] = kv[k]; }
  const out = Object.keys(map).map(k => `${k}=${map[k]}`).join('\n') + '\n'; fs.writeFileSync(file, out); }
async function main() { const args = parseArgs(); const envPath = path.resolve(process.cwd(), '.env.local'); const kmark = args.kmark || process.env.NEXT_PUBLIC_KMARK_ADDR || ''; const market = args.market || process.env.NEXT_PUBLIC_BSC_MARKET_ADDR || ''; const kv: Record<string, string> = { NEXT_PUBLIC_EVM_NETWORK: 'bsctestnet' };
  if (kmark) kv.NEXT_PUBLIC_KMARK_ADDR = kmark; if (market) kv.NEXT_PUBLIC_BSC_MARKET_ADDR = market; upsertEnv(envPath, kv); console.log('Wrote', envPath); }
main().catch(e => { console.error(e.message || e); process.exit(1); })