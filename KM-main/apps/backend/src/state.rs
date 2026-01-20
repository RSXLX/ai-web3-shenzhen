use std::time::Duration;

use anyhow::Result;
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;

use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock, mpsc};
use tokio::task::JoinHandle;
use crate::onchain::chain_service::ChainService;
use crate::onchain::provider_pool::{ProviderPool, NodeConfig};
use crate::onchain::explorer_client::{ExplorerClient, ExplorerConfig};
use crate::onchain::nonce_manager::{InMemoryNonceManager, NonceProvider};
use crate::onchain::tx_worker::{RelayerTask, run_worker};
use ethers::signers::{LocalWallet, Signer};
use std::str::FromStr;

use std::time::Instant;

/// Global application state with database connection
#[derive(Clone)]
pub struct AppState {
    pub db_pool: PgPool,
    pub live_channels: Arc<RwLock<HashMap<String, broadcast::Sender<String>>>>,
    pub sim_handles: Arc<RwLock<HashMap<String, JoinHandle<()>>>>,
    pub onchain_lock: Arc<tokio::sync::Mutex<()>>,
    pub chain_service: Arc<ChainService>,
    pub tx_sender: mpsc::Sender<RelayerTask>,
    pub nonce_manager: Arc<dyn NonceProvider>,
    pub rate_limiter: Arc<tokio::sync::Mutex<HashMap<String, Vec<Instant>>>>,
}

impl AppState {
    /// Initialize database pool reflecting required pool sizes and timeouts
    pub async fn new() -> Result<Self> {
        dotenv::dotenv().ok();
        let raw_url = std::env::var("DATABASE_URL")?;
        let url = apply_sslmode_to_url(&raw_url);

        let pool = connect_with_retry(&url, 5).await?;

        // Run migrations to ensure views/columns exist
        static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");
        let _ = MIGRATOR.run(&pool).await;

    // Set per-session statement timeout for 60s according to spec
    sqlx::query("SET statement_timeout = 60000")
        .execute(&pool)
        .await?;

    // Align sequences in case seeds set fixed IDs
    align_sequences(&pool).await?;

    // Ensure positions view exists (defensive against migration cache)
        ensure_market_columns(&pool).await?;
        ensure_default_admin(&pool).await?;
        ensure_rewards_tables(&pool).await?;

        // Init ChainService
        let rpc_url = std::env::var("RPC_URL").unwrap_or_else(|_| "http://localhost:8545".to_string());
        let backup_url = std::env::var("RPC_BACKUP_URL").ok();
        
        let mut node_configs = vec![NodeConfig { url: rpc_url, priority: 0 }];
        if let Some(url) = backup_url {
            node_configs.push(NodeConfig { url, priority: 1 });
        }
        
        let provider_pool = Arc::new(ProviderPool::new(node_configs).map_err(|e| anyhow::anyhow!("Provider pool init failed: {}", e))?);
        
        let explorer_url = std::env::var("EXPLORER_API_URL").ok();
        let explorer_key = std::env::var("EXPLORER_API_KEY").unwrap_or_default();
        
        let explorer: Option<Arc<dyn crate::onchain::types::ChainProvider>> = if let Some(url) = explorer_url {
             Some(Arc::new(ExplorerClient::new(ExplorerConfig {
                 api_url: url,
                 api_key: explorer_key,
             })))
        } else {
             tracing::warn!("Explorer API URL not set, running in single verification mode");
             None
        };
        
        let chain_service = Arc::new(ChainService::new(provider_pool, explorer));

        // Init Nonce Manager
        let nonce_manager = Arc::new(InMemoryNonceManager::new(chain_service.clone()));

        // Init Channel
        let (tx_sender, rx) = mpsc::channel(1000);

        // Init Wallets
        let mut wallets = HashMap::new();
        if let Ok(pks) = std::env::var("RELAYER_PKS") {
            let chain_id_str = std::env::var("CHAIN_ID").unwrap_or_else(|_| "31337".to_string());
            let chain_id = chain_id_str.parse::<u64>().unwrap_or(31337);
            
            for pk in pks.split(',') {
                let pk = pk.trim();
                if pk.is_empty() { continue; }
                match LocalWallet::from_str(pk) {
                    Ok(wallet) => {
                        let wallet = wallet.with_chain_id(chain_id);
                        let addr = wallet.address();
                        wallets.insert(addr, wallet);
                        tracing::info!("Loaded Relayer Wallet: {:?}", addr);
                    },
                    Err(e) => {
                        tracing::warn!("Invalid Relayer PK in env: {}", e);
                    }
                }
            }
        }
        
        // Spawn Worker
        let nm = nonce_manager.clone();
        let cs = chain_service.clone();
        let worker_pool = pool.clone();
        tokio::spawn(async move {
            run_worker(rx, nm, cs, wallets, worker_pool).await;
        });

        Ok(Self { 
            db_pool: pool, 
            live_channels: Arc::new(RwLock::new(HashMap::new())), 
            sim_handles: Arc::new(RwLock::new(HashMap::new())), 
            onchain_lock: Arc::new(tokio::sync::Mutex::new(())), 
            chain_service,
            tx_sender,
            nonce_manager,
            rate_limiter: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
        })
    }
}

/// Append appropriate sslmode to DSN. Default: require for non-localhost, prefer for localhost.
pub fn apply_sslmode_to_url(dsn: &str) -> String {
    let has_param = dsn.contains('?');
    let mut new_dsn = dsn.to_string();
    
    // 强制设置 lc_messages 为 C 以避免非 UTF-8 错误
    if !dsn.contains("lc_messages=") {
        if has_param {
            new_dsn.push_str("&options=-c%20lc_messages=C");
        } else {
            new_dsn.push_str("?options=-c%20lc_messages=C");
        }
    }

    let has_ssl = new_dsn.contains("sslmode=");
    if has_ssl { return new_dsn; }

    let is_local = new_dsn.contains("localhost") || new_dsn.contains("127.0.0.1");
    let ssl = if is_local { "sslmode=prefer" } else { "sslmode=require" };
    
    if new_dsn.contains('?') {
        format!("{}&{}", new_dsn, ssl)
    } else {
        format!("{}?{}", new_dsn, ssl)
    }
}

/// Compute exponential backoff delays (ms) for retrying connects.
pub fn compute_backoff_delays(max_retries: u32) -> Vec<u64> {
    let mut delays = Vec::new();
    let mut base = 200u64; // 200ms
    for _ in 0..max_retries { delays.push(base); base = (base * 2).min(5_000); }
    delays
}

/// Connect with retry and backoff.
pub async fn connect_with_retry(url: &str, max_retries: u32) -> Result<PgPool> {
    let delays = compute_backoff_delays(max_retries);
    let mut last_err: Option<anyhow::Error> = None;
    for (i, delay) in delays.iter().enumerate() {
        tracing::info!(target: "kmarket_backend", "DB connect attempt {} to {}", i + 1, url);
        match PgPoolOptions::new()
            .min_connections(1)
            .max_connections(10)
            .acquire_timeout(Duration::from_secs(20))
            .idle_timeout(Duration::from_secs(600))
            .connect(url)
            .await
        {
            Ok(pool) => return Ok(pool),
            Err(e) => {
                last_err = Some(anyhow::Error::from(e));
                tracing::warn!(target: "kmarket_backend", "DB connect failed (attempt {}): {}", i + 1, last_err.as_ref().unwrap());
                tokio::time::sleep(Duration::from_millis(*delay)).await;
            }
        }
        if i == delays.len() - 1 { break; }
    }
    Err(last_err.unwrap_or_else(|| anyhow::anyhow!("connect failed")))
}

/// Heartbeat: returns true if `SELECT 1` succeeds.
pub async fn heartbeat(pool: &PgPool) -> bool {
    sqlx::query("SELECT 1")
        .execute(pool)
        .await
        .is_ok()
}

async fn align_sequences(pool: &PgPool) -> Result<()> {
    sqlx::query("SELECT setval(pg_get_serial_sequence('users','id'), COALESCE((SELECT MAX(id) FROM users), 0) + 1, false)")
        .execute(pool).await?;
    sqlx::query("SELECT setval(pg_get_serial_sequence('markets','id'), COALESCE((SELECT MAX(id) FROM markets), 0) + 1, false)")
        .execute(pool).await?;
    sqlx::query("SELECT setval(pg_get_serial_sequence('orders','id'), COALESCE((SELECT MAX(id) FROM orders), 0) + 1, false)")
        .execute(pool).await?;
    sqlx::query("SELECT setval(pg_get_serial_sequence('order_audits','id'), COALESCE((SELECT MAX(id) FROM order_audits), 0) + 1, false)")
        .execute(pool).await?;
    Ok(())
}

#[allow(dead_code)]
async fn ensure_positions_view(pool: &PgPool) -> Result<()> {
    let exists: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM pg_views WHERE viewname = 'positions_v'")
        .fetch_one(pool)
        .await?;
    if exists.0 == 0 {
        sqlx::query(
            r#"
            CREATE VIEW positions_v AS
            SELECT
                o.id AS id,
                o.user_id AS user_id,
                o.market_id AS market_id,
                u.address AS wallet_address,
                m.market_address AS market_address,
                NULL::TEXT AS bet_address,
                o.id AS nonce,
                'OPEN'::TEXT AS position_type,
                CASE WHEN o.option = 0 THEN 1 ELSE 2 END AS selected_team,
                o.amount::NUMERIC AS amount,
                ROUND(o.odds * 10000)::INT AS multiplier_bps,
                NULL::INT AS odds_home_bps,
                NULL::INT AS odds_away_bps,
                NULL::NUMERIC AS payout_expected,
                CASE o.status WHEN 'placed' THEN 1 WHEN 'cancelled' THEN 4 WHEN 'settled' THEN 2 ELSE 1 END AS status,
                FALSE AS is_claimed,
                0::NUMERIC AS pnl,
                0::NUMERIC AS fee_paid,
                NULL::NUMERIC AS close_price,
                NULL::NUMERIC AS close_pnl,
                o.created_at AS timestamp,
                o.created_at AS created_at,
                o.updated_at AS updated_at,
                NULL::TIMESTAMPTZ AS closed_at,
                NULL::TEXT AS transaction_signature,
                NULL::BIGINT AS block_slot,
                'pending'::TEXT AS confirmation_status
            FROM orders o
            JOIN users u ON u.id = o.user_id
            JOIN markets m ON m.id = o.market_id;
            "#
        )
        .execute(pool)
        .await?;
    }
    Ok(())
}

#[allow(dead_code)]
async fn ensure_sports_fixtures_view(pool: &PgPool) -> Result<()> {
    // Always recreate to ensure column alignment with frontend expectations
    // Drop then create to avoid column rename conflicts on CREATE OR REPLACE
    let _ = sqlx::query("DROP VIEW IF EXISTS sports_fixtures_v;").execute(pool).await;
    let _ = sqlx::query(
        r#"
        CREATE VIEW sports_fixtures_v AS
        SELECT
            m.market_id,
            COALESCE(m.title, 'Fixture') AS title,
            CASE
                WHEN m.title ILIKE '%NBA%' THEN 'NBA'
                WHEN m.title ILIKE '%NFL%' THEN 'NFL'
                WHEN m.title ILIKE '%Premier%' OR m.title ILIKE '%EPL%' THEN 'Premier League'
                WHEN m.title ILIKE '%MLB%' THEN 'MLB'
                WHEN m.title ILIKE '%UCL%' OR m.title ILIKE '%UEFA%' THEN 'UCL'
                WHEN m.title ILIKE '%Tennis%' THEN 'Tennis'
                ELSE 'Sports'
            END AS sport,
            CASE
                WHEN m.title ILIKE '%EPL%' OR m.title ILIKE '%Premier%' THEN 'EPL'
                WHEN m.title ILIKE '%UEFA%' OR m.title ILIKE '%UCL%' THEN 'UEFA Champions League'
                ELSE NULL
            END AS league,
            COALESCE(m.home_name, 'Home') AS home_team,
            COALESCE(m.away_name, 'Away') AS away_team,
            COALESCE(m.start_time, NOW()) AS kickoff_time,
            CASE
                WHEN m.status = 'active' AND NOW() BETWEEN COALESCE(m.start_time, NOW() - INTERVAL '1 hour') AND COALESCE(m.end_time, NOW() + INTERVAL '1 hour') THEN 'live'
                WHEN m.status = 'active' AND (m.start_time IS NULL OR NOW() < m.start_time) THEN 'pre'
                WHEN m.status = 'pending' THEN 'pre'
                WHEN m.status IN ('settled','cancelled') OR m.resolved_at IS NOT NULL THEN 'final'
                ELSE 'pre'
            END AS status,
            jsonb_build_object('home', COALESCE(m.odds_home_bps, 0) / 10000.0, 'away', COALESCE(m.odds_away_bps, 0) / 10000.0) AS pre_odds,
            jsonb_build_object(
                'home', COALESCE(m.live_odds_home_dec, (COALESCE(m.live_odds_home_bps, m.odds_home_bps, 0) / 10000.0)),
                'away', COALESCE(m.live_odds_away_dec, (COALESCE(m.live_odds_away_bps, m.odds_away_bps, 0) / 10000.0))
            ) AS live_odds,
            COALESCE(m.home_score, 0) AS home_score,
            COALESCE(m.away_score, 0) AS away_score,
            m.market_address AS market_address,
            m.game_status_text AS game_status_text,
            m.period AS period,
            m.clock_seconds AS clock_seconds,
            COALESCE(m.home_tricode, nh.abbreviation) AS home_tricode,
            COALESCE(m.away_tricode, na.abbreviation) AS away_tricode,
            CASE WHEN COALESCE(m.period, 0) > 4 THEN true ELSE false END AS is_overtime,
            COALESCE(m.is_neutral, false) AS is_neutral,
            m.leaders AS leaders,
            m.periods AS periods,
            m.sim_started_at AS sim_started_at,
            m.sim_ends_at AS sim_ends_at
        FROM markets m
        LEFT JOIN nba_teams nh ON nh.team_id = m.home_code
        LEFT JOIN nba_teams na ON na.team_id = m.away_code
        WHERE m.status IN ('active','pending','settled','cancelled');
        "#
    )
    .execute(pool)
    .await;
    Ok(())
}

async fn ensure_market_columns(pool: &PgPool) -> Result<()> {
    // Defensive: add missing columns required by compat outputs
    let stmts = [
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS market_address VARCHAR(128)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS home_code INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS away_code INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS home_name VARCHAR(128)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS away_name VARCHAR(128)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS game_status_text VARCHAR(64)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS period INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS clock_seconds INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS home_tricode VARCHAR(16)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS away_tricode VARCHAR(16)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS is_neutral BOOLEAN DEFAULT false",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS leaders JSONB",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS periods JSONB",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS close_time TIMESTAMPTZ",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS state INT DEFAULT 1",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS result INT DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS odds_home_bps INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS odds_away_bps INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_home_bps INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_away_bps INT",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_home_dec NUMERIC(6,2)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_away_dec NUMERIC(6,2)",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_updated_at TIMESTAMPTZ",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS max_exposure NUMERIC(38,18) DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS current_exposure NUMERIC(38,18) DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS total_volume NUMERIC(38,18) DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS total_bets INT DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS home_score INT DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS away_score INT DEFAULT 0",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS sim_started_at TIMESTAMPTZ",
        "ALTER TABLE markets ADD COLUMN IF NOT EXISTS sim_ends_at TIMESTAMPTZ",
    ];
    for s in stmts.iter() {
        let _ = sqlx::query(s).execute(pool).await;
    }
    // Initialize close_time from end_time if empty
    let _ = sqlx::query("UPDATE markets SET close_time = end_time WHERE close_time IS NULL AND end_time IS NOT NULL").execute(pool).await;
    // Ensure index on markets(market_id) for numeric lookups
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_markets_market_id ON markets(market_id)").execute(pool).await;
    Ok(())
}

async fn ensure_rewards_tables(pool: &PgPool) -> Result<()> {
    let _ = sqlx::query(
        r#"CREATE TABLE IF NOT EXISTS daily_checkins (
            id BIGSERIAL PRIMARY KEY,
            address VARCHAR(128) NOT NULL,
            date_utc DATE NOT NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'checked',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ,
            UNIQUE(address, date_utc)
        )"#
    ).execute(pool).await;

    let _ = sqlx::query("ALTER TABLE daily_checkins ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ").execute(pool).await;

    let _ = sqlx::query(
        r#"CREATE TABLE IF NOT EXISTS claims (
            id BIGSERIAL PRIMARY KEY,
            checkin_id BIGINT,
            address VARCHAR(128) NOT NULL,
            amount_wei NUMERIC(78,0) NOT NULL,
            network VARCHAR(32) NOT NULL,
            tx_hash VARCHAR(128),
            status VARCHAR(32) NOT NULL DEFAULT 'pending',
            error TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ
        )"#
    ).execute(pool).await;

    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_daily_checkins_addr_date ON daily_checkins(address, date_utc)").execute(pool).await;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_claims_addr_created ON claims(address, created_at)").execute(pool).await;
    Ok(())
}

async fn ensure_default_admin(pool: &PgPool) -> Result<()> {
    // Create a default admin user if none exists
    let exists: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM admin_users")
        .fetch_one(pool)
        .await?;
    if exists.0 == 0 {
        // Generate argon2 hash for default password "admin123"
        use argon2::{Argon2, password_hash::{SaltString, PasswordHasher}};
        use rand::rngs::OsRng;
        let salt = SaltString::generate(&mut OsRng);
        let argon2 = Argon2::default();
        let password = "admin123";
        let password_hash = argon2.hash_password(password.as_bytes(), &salt)
            .map(|ph| ph.to_string())
            .unwrap_or_else(|_| "".to_string());

        let _ = sqlx::query(
            "INSERT INTO admin_users (email, password_hash, salt, status) VALUES ($1, $2, $3, 'active')"
        )
        .bind("admin@kmarket.local")
        .bind(password_hash)
        .bind(salt.to_string())
        .execute(pool)
        .await;
        tracing::info!(target: "kmarket_backend", "Default admin user created: admin@kmarket.local / admin123");
    }
    Ok(())
}

