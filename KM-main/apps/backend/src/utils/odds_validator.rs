use chrono::{DateTime, Utc, Duration};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use anyhow::{Result, anyhow};

/// 订单类型
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum OrderType {
    Market,  // 市价单：立即按当前赔率成交
    Limit,   // 限价单：等待赔率达到目标价成交
}

impl OrderType {
    pub fn as_str(&self) -> &str {
        match self {
            OrderType::Market => "market",
            OrderType::Limit => "limit",
        }
    }

    pub fn from_str(s: &str) -> Result<Self> {
        match s.to_lowercase().as_str() {
            "market" => Ok(OrderType::Market),
            "limit" => Ok(OrderType::Limit),
            _ => Err(anyhow!("Invalid order type: {}", s)),
        }
    }
}

/// 赔率校验请求
#[derive(Debug, Clone)]
pub struct OddsValidationRequest {
    pub market_id: i64,
    pub option: u8,                    // 0=Home, 1=Away
    pub submitted_odds: f64,           // 用户提交的赔率
    pub submitted_ts: Option<i64>,     // 用户获取赔率的时间戳（毫秒）
    pub order_type: OrderType,
    pub limit_odds: Option<f64>,       // 限价单目标赔率（仅限价单）
}

/// 赔率校验结果
#[derive(Debug, Clone, Serialize)]
pub struct OddsValidationResult {
    pub is_valid: bool,
    pub validated_odds: f64,           // 服务端当前赔率
    pub odds_tick_id: Option<i64>,     // 关联的 tick 记录
    pub odds_tick_ts: Option<DateTime<Utc>>,
    pub deviation_bps: i32,            // 赔率偏差（基点）
    pub rejection_reason: Option<String>,
}

/// 赔率校验服务
pub struct OddsValidator {
    pool: PgPool,
    max_odds_age_sec: i64,       // 赔率有效期（秒）
    max_slippage_bps: i32,       // 最大滑点（基点）
}

impl OddsValidator {
    pub fn new(pool: PgPool) -> Self {
        let max_odds_age_sec = std::env::var("MAX_ODDS_AGE_SEC")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(10);
        
        let max_slippage_bps = std::env::var("MAX_SLIPPAGE_BPS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(10000); // 100% - 禁用滑点检查用于模拟市场测试

        Self {
            pool,
            max_odds_age_sec,
            max_slippage_bps,
        }
    }

    /// 验证赔率有效性
    pub async fn validate(&self, req: &OddsValidationRequest) -> Result<OddsValidationResult> {
        match req.order_type {
            OrderType::Market => self.validate_market_order(req).await,
            OrderType::Limit => self.validate_limit_order(req).await,
        }
    }

    /// 验证市价单
    async fn validate_market_order(&self, req: &OddsValidationRequest) -> Result<OddsValidationResult> {
        // 1. 获取最新赔率
        let latest_tick = self.get_latest_odds_tick(req.market_id).await?;
        
        if latest_tick.is_none() {
            return Ok(OddsValidationResult {
                is_valid: false,
                validated_odds: 0.0,
                odds_tick_id: None,
                odds_tick_ts: None,
                deviation_bps: 0,
                rejection_reason: Some("NO_ODDS_DATA".to_string()),
            });
        }

        let (tick_id, tick_ts, server_home_odds, server_away_odds) = latest_tick.unwrap();
        
        // 2. 选择对应选项的赔率
        // 前端约定：option=1 表示 Home, option=2 表示 Away
        // 同时兼容旧约定：option=0 表示 Home
        let server_odds = if req.option == 1 || req.option == 0 {
            server_home_odds
        } else {
            server_away_odds
        };

        if server_odds <= 0.0 {
            return Ok(OddsValidationResult {
                is_valid: false,
                validated_odds: 0.0,
                odds_tick_id: Some(tick_id),
                odds_tick_ts: Some(tick_ts),
                deviation_bps: 0,
                rejection_reason: Some("INVALID_SERVER_ODDS".to_string()),
            });
        }

        // 3. 验证时间戳 (暂时禁用时间检查)
        let now = Utc::now();
        let _odds_age = (now - tick_ts).num_seconds();
        
        // TODO: 时间限制暂时禁用
        // if odds_age > self.max_odds_age_sec {
        //     return Ok(OddsValidationResult {
        //         is_valid: false,
        //         validated_odds: server_odds,
        //         odds_tick_id: Some(tick_id),
        //         odds_tick_ts: Some(tick_ts),
        //         deviation_bps: 0,
        //         rejection_reason: Some(format!("ODDS_TOO_OLD: {} seconds", odds_age)),
        //     });
        // }

        // 4. 验证用户提交的时间戳（暂时禁用）
        // if let Some(user_ts_ms) = req.submitted_ts {
        //     let user_ts = DateTime::from_timestamp_millis(user_ts_ms)
        //         .ok_or_else(|| anyhow!("Invalid timestamp"))?;
        //     let user_odds_age = (now - user_ts).num_seconds();
        //     
        //     if user_odds_age > self.max_odds_age_sec {
        //         return Ok(OddsValidationResult {
        //             is_valid: false,
        //             validated_odds: server_odds,
        //             odds_tick_id: Some(tick_id),
        //             odds_tick_ts: Some(tick_ts),
        //             deviation_bps: 0,
        //             rejection_reason: Some(format!("USER_ODDS_TOO_OLD: {} seconds", user_odds_age)),
        //         });
        //     }
        // }
        let _ = req.submitted_ts; // 暂时忽略用户时间戳

        // 5. 计算赔率偏差
        let deviation = ((req.submitted_odds - server_odds) / server_odds * 10000.0).abs();
        let deviation_bps = deviation as i32;

        if deviation_bps > self.max_slippage_bps {
            return Ok(OddsValidationResult {
                is_valid: false,
                validated_odds: server_odds,
                odds_tick_id: Some(tick_id),
                odds_tick_ts: Some(tick_ts),
                deviation_bps,
                rejection_reason: Some(format!(
                    "SLIPPAGE_TOO_HIGH: {}bps > {}bps (submitted: {}, server: {})",
                    deviation_bps, self.max_slippage_bps, req.submitted_odds, server_odds
                )),
            });
        }

        // 6. 验证通过
        Ok(OddsValidationResult {
            is_valid: true,
            validated_odds: server_odds,
            odds_tick_id: Some(tick_id),
            odds_tick_ts: Some(tick_ts),
            deviation_bps,
            rejection_reason: None,
        })
    }

    /// 验证限价单
    async fn validate_limit_order(&self, req: &OddsValidationRequest) -> Result<OddsValidationResult> {
        let limit_odds = req.limit_odds.ok_or_else(|| anyhow!("Limit odds required for limit order"))?;

        // 1. 验证限价赔率范围
        if limit_odds < 1.01 || limit_odds > 100.0 {
            return Ok(OddsValidationResult {
                is_valid: false,
                validated_odds: 0.0,
                odds_tick_id: None,
                odds_tick_ts: None,
                deviation_bps: 0,
                rejection_reason: Some(format!("INVALID_LIMIT_ODDS: {} not in [1.01, 100.0]", limit_odds)),
            });
        }

        // 2. 获取当前赔率作为参考
        let latest_tick = self.get_latest_odds_tick(req.market_id).await?;
        
        if let Some((tick_id, tick_ts, server_home_odds, server_away_odds)) = latest_tick {
            let server_odds = if req.option == 0 { server_home_odds } else { server_away_odds };
            
            // 3. 验证限价不能与当前赔率偏差太大（例如不超过50%）
            let deviation = ((limit_odds - server_odds) / server_odds * 100.0).abs();
            if deviation > 50.0 {
                return Ok(OddsValidationResult {
                    is_valid: false,
                    validated_odds: server_odds,
                    odds_tick_id: Some(tick_id),
                    odds_tick_ts: Some(tick_ts),
                    deviation_bps: (deviation * 100.0) as i32,
                    rejection_reason: Some(format!(
                        "LIMIT_ODDS_TOO_FAR: {}% deviation from current odds {}",
                        deviation, server_odds
                    )),
                });
            }

            Ok(OddsValidationResult {
                is_valid: true,
                validated_odds: limit_odds,
                odds_tick_id: Some(tick_id),
                odds_tick_ts: Some(tick_ts),
                deviation_bps: (deviation * 100.0) as i32,
                rejection_reason: None,
            })
        } else {
            // 如果没有赔率数据，仍然允许创建限价单
            Ok(OddsValidationResult {
                is_valid: true,
                validated_odds: limit_odds,
                odds_tick_id: None,
                odds_tick_ts: None,
                deviation_bps: 0,
                rejection_reason: None,
            })
        }
    }

    /// 获取最新赔率数据
    async fn get_latest_odds_tick(&self, market_id: i64) -> Result<Option<(i64, DateTime<Utc>, f64, f64)>> {
        // 先从 markets 表获取 market_id 对应的 match_id
        // 支持两种匹配方式：按数据库id 或 按 market_id 字段
        let match_id: Option<String> = sqlx::query_scalar(
            "SELECT CAST(market_id AS TEXT) FROM markets WHERE id = $1 OR market_id = $1 LIMIT 1"
        )
        .bind(market_id)
        .fetch_optional(&self.pool)
        .await?;

        if match_id.is_none() {
            tracing::warn!("Market {} not found (checked both id and market_id)", market_id);
            return Ok(None);
        }

        let match_id = match_id.unwrap();

        // 查询 odds_ticks 表获取最新赔率
        let row = sqlx::query(
            r#"
            SELECT id, ts, home_odds::DOUBLE PRECISION as home_odds, away_odds::DOUBLE PRECISION as away_odds 
            FROM odds_ticks 
            WHERE match_id = $1 
            ORDER BY ts DESC 
            LIMIT 1
            "#
        )
        .bind(&match_id)
        .fetch_optional(&self.pool)
        .await?;

        if let Some(r) = row {
            use sqlx::Row;
            let id: i64 = r.get("id");
            let ts: DateTime<Utc> = r.get("ts");
            let home_odds: f64 = r.get("home_odds");
            let away_odds: f64 = r.get("away_odds");
            
            Ok(Some((id, ts, home_odds, away_odds)))
        } else {
            tracing::warn!("No odds ticks found for match_id: {}", match_id);
            Ok(None)
        }
    }

    /// 获取平仓赔率（带时效性验证）
    /// 用于 Cash-Out 功能，确保赔率数据新鲜
    /// 
    /// 返回: Ok(Some((home_odds, away_odds, tick_ts))) 或 Err/None
    pub async fn get_cash_out_odds(&self, market_id: i64) -> Result<Option<(f64, f64, DateTime<Utc>)>> {
        let latest_tick = self.get_latest_odds_tick(market_id).await?;
        
        if let Some((_tick_id, tick_ts, home_odds, away_odds)) = latest_tick {
            let now = Utc::now();
            let odds_age = (now - tick_ts).num_seconds();
            
            // 使用与下注相同的时效性配置
            // 注意: 如果 MAX_ODDS_AGE_SEC 为 0 则跳过时效性检查
            if self.max_odds_age_sec > 0 && odds_age > self.max_odds_age_sec {
                tracing::warn!(
                    "Cash-Out odds too old: {} seconds > {} seconds max",
                    odds_age, self.max_odds_age_sec
                );
                return Ok(None);
            }
            
            // 验证赔率合理性 (必须 > 1.0)
            if home_odds <= 1.0 || away_odds <= 1.0 {
                tracing::warn!(
                    "Cash-Out odds invalid: home={}, away={} (must be > 1.0)",
                    home_odds, away_odds
                );
                return Ok(None);
            }
            
            Ok(Some((home_odds, away_odds, tick_ts)))
        } else {
            Ok(None)
        }
    }
}
