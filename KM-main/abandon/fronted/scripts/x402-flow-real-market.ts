const backendBase = process.env.BACKEND_BASE || "http://localhost:8080";
const frontendBase = process.env.FRONTEND_BASE || "http://localhost:3000";
const walletAddress = process.env.WALLET_ADDRESS || "AyWoecj5WdNCVG4HaCyjK9NS1aiaR7FokpkiTPNDgPoa";
const marketAddressEnv = process.env.MARKET_ADDRESS || "";
const marketIdEnv = process.env.MARKET_ID || "";
const amountEnv = process.env.AMOUNT || "1";
const currencyEnv = process.env.CURRENCY || "USDC";
const networkEnv = process.env.NETWORK || "solana-devnet";

async function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function postJson(url: string, body: any, headers?: Record<string, string>) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...(headers || {}) }, body: JSON.stringify(body) });
  const ct = res.headers.get("Content-Type") || "";
  const raw = ct.includes("application/json") ? await res.json() : await res.text();
  return { ok: res.ok, status: res.status, raw };
}

async function getJson(url: string, headers?: Record<string, string>) {
  const res = await fetch(url, { method: "GET", headers: { Accept: "application/json", ...(headers || {}) } });
  const ct = res.headers.get("Content-Type") || "";
  const raw = ct.includes("application/json") ? await res.json() : await res.text();
  return { ok: res.ok, status: res.status, raw };
}

async function pickRealMarket(): Promise<{ market_address: string } | null> {
  if (marketAddressEnv) return { market_address: marketAddressEnv };
  const list = await getJson(`${backendBase}/api/v1/markets`);
  if (!list.ok) {
    console.error("fetch markets failed", list.status, list.raw);
    return null;
  }
  const items = Array.isArray(list.raw?.data) ? list.raw.data : Array.isArray(list.raw) ? list.raw : [];
  let picked = items[0];
  if (marketIdEnv) {
    picked = items.find((m: any) => String(m?.market_id) === String(marketIdEnv)) || picked;
  }
  if (!picked) {
    console.error("no market found; please set MARKET_ADDRESS or MARKET_ID");
    return null;
  }
  const addr = picked.market_address || `MKT-${picked.market_id}`;
  return { market_address: addr };
}

async function main() {
  if (!walletAddress) {
    console.error("WALLET_ADDRESS is required");
    process.exit(1);
  }
  const market = await pickRealMarket();
  if (!market) process.exit(1);
  const amount = Number(amountEnv);
  const currency = String(currencyEnv);
  const network = String(networkEnv);
  const body = {
    gateway: "x402",
    market_address: market.market_address,
    selected_team: 1,
    amount,
    multiplier_bps: 10000,
    wallet_address: walletAddress,
    currency,
    network,
    idempotency_key: `real-${Date.now()}`,
  };
  console.log("step: create order expect 402", body);
  const r1 = await postJson(`${backendBase}/api/v1/compat/positions`, body);
  if (r1.ok) {
    console.log("order created", r1.raw);
    return;
  }
  if (r1.status !== 402) {
    console.error("unexpected status", r1.status, r1.raw);
    process.exit(1);
  }
  console.log("step: create intent");
  const intentRes = await postJson(`${frontendBase}/api/payments/x402/intents`, { amount: body.amount, currency: body.currency, network: body.network, wallet_address: body.wallet_address });
  if (!intentRes.ok) {
    console.error("intent create failed", intentRes.status, intentRes.raw);
    process.exit(1);
  }
  const intentId = intentRes.raw.intent_id || intentRes.raw?.data?.intent_id;
  console.log("intent id", intentId);
  const started = Date.now();
  let succeeded = false;
  console.log("step: poll status");
  while (Date.now() - started < 60000) {
    await sleep(2000);
    const stRes = await getJson(`${frontendBase}/api/payments/x402/status?intent_id=${encodeURIComponent(intentId)}`);
    const status = stRes.raw.status || stRes.raw?.data?.status || "pending";
    console.log("status", status);
    if (status === "succeeded") { succeeded = true; break; }
    if (status === "failed" || status === "canceled" || status === "cancelled") {
      console.error("payment failed", status);
      process.exit(1);
    }
  }
  if (!succeeded) {
    console.error("timeout pending");
    process.exit(1);
  }
  console.log("step: retry order with X-PAYMENT");
  const r2 = await postJson(`${backendBase}/api/v1/compat/positions`, body, { "X-PAYMENT": intentId });
  if (!r2.ok) {
    console.error("retry failed", r2.status, r2.raw);
    process.exit(1);
  }
  console.log("order created", r2.raw);
}

main().catch((e) => { console.error(e); process.exit(1); });