import 'dotenv/config'
import { Client } from 'pg'

function env(key: string, def?: string) {
  const v = process.env[key]
  return (v == null || v === '') ? def : v
}

async function main() {
  const url = env('DATABASE_URL', 'postgresql://postgres:55258864@localhost:5432/kmarket')!
  const client = new Client({ connectionString: url })
  await client.connect()
  const log = (title: string) => console.log(`\n=== ${title} ===`)

  log('columns')
  const cols = await client.query(
    `SELECT column_name, data_type, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_name='markets'
     ORDER BY ordinal_position`
  )
  console.table(cols.rows)

  log('constraints')
  const cons = await client.query(
    `SELECT c.conname, pg_get_constraintdef(c.oid) AS def
     FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid
     WHERE t.relname='markets'`
  )
  console.table(cons.rows)

  log('indexes')
  const idx = await client.query(
    `SELECT indexname, indexdef FROM pg_indexes WHERE tablename='markets'`
  )
  console.table(idx.rows)

  log('sample')
  const sample = await client.query(
    `SELECT id, market_id, title, home_name, away_name, start_time, end_time, close_time,
            status, result, odds_home_bps, odds_away_bps, total_bets, total_volume,
            live_odds_home_bps, live_odds_away_bps, home_score, away_score,
            created_at, updated_at
     FROM markets
     ORDER BY created_at DESC NULLS LAST, id DESC
     LIMIT 10`
  )
  console.table(sample.rows)

  await client.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})