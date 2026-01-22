export {};

const backendBase = process.env.BACKEND_BASE || "http://localhost:8080";
const frontendBase = process.env.FRONTEND_BASE || "http://localhost:3000";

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

async function main() {
  const body = {
    gateway: "x402",
    market_address: "DEV-MKT",
    selected_team: 1,
    amount: 1,
    multiplier_bps: 10000,
    wallet_address: process.env.WALLET_ADDRESS || "AyWoecj5WdNCVG4HaCyjK9NS1aiaR7FokpkiTPNDgPoa",
    currency: "USDC",
    network: "solana-devnet",
    idempotency_key: `dev-${Date.now()}`,
  };
  console.log("step: create order expect 402");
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