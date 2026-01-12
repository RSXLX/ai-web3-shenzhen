//! 赔率Tick数据模型 - 系统统一标准
//!
//! 此模块定义了系统中表示单个赔率时刻的核心数据结构
//! 对应数据库表: public.odds_ticks

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 赔率数据来源
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OddsTickSource {
    /// 系统模拟生成（测试用）
    Sim,
    /// SSE实时推送（Python nba-service）
    Sse,
    /// TheRundown API
    TheRundown,
    /// NBA官方API
    NbaApi,
    /// ESPN API
    Espn,
    /// 管理员手动设置
    Manual,
}

impl Default for OddsTickSource {
    fn default() -> Self {
        Self::Sse
    }
}

impl std::fmt::Display for OddsTickSource {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let s = match self {
            Self::Sim => "sim",
            Self::Sse => "sse",
            Self::TheRundown => "therundown",
            Self::NbaApi => "nba_api",
            Self::Espn => "espn",
            Self::Manual => "manual",
        };
        write!(f, "{}", s)
    }
}

impl From<&str> for OddsTickSource {
    fn from(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "sim" | "simulation" => Self::Sim,
            "sse" => Self::Sse,
            "therundown" => Self::TheRundown,
            "nba_api" | "nba" => Self::NbaApi,
            "espn" => Self::Espn,
            "manual" => Self::Manual,
            _ => Self::Sse,
        }
    }
}

impl From<Option<String>> for OddsTickSource {
    fn from(opt: Option<String>) -> Self {
        match opt {
            Some(s) => Self::from(s.as_str()),
            None => Self::default(),
        }
    }
}

/// 赔率Tick数据模型
///
/// 对应数据库表 `public.odds_ticks`
/// 用于存储每个时刻的赔率快照，支持历史查询和图表展示
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OddsTick {
    /// 数据库自增ID（插入时为None）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<i64>,

    /// 比赛/市场ID（必填）
    /// 与 markets.market_id 关联
    pub match_id: String,

    /// 时间戳（必填）
    pub ts: DateTime<Utc>,

    /// 主队/选项A赔率（欧洲盘小数格式）
    /// 范围: 1.01 ~ 100.00
    pub home_odds: f64,

    /// 客队/选项B赔率
    pub away_odds: f64,

    /// 平局赔率（可选，足球等支持平局的运动）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub draw_odds: Option<f64>,

    /// 清算价格（可选，用于风控）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub liquidation: Option<f64>,

    /// 比赛节次（1-4常规，5+加时）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub period: Option<i32>,

    /// 比赛时钟（秒）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clock_seconds: Option<i32>,

    /// 数据来源
    #[serde(default)]
    pub source: OddsTickSource,

    /// 运动类型代码（nba, nfl, soccer等）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sport_code: Option<String>,

    /// 扩展元数据（JSON格式）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<serde_json::Value>,
}

impl OddsTick {
    /// 创建新的赔率Tick（用于模拟生成）
    pub fn new_sim(match_id: impl Into<String>, home_odds: f64, away_odds: f64) -> Self {
        Self {
            id: None,
            match_id: match_id.into(),
            ts: Utc::now(),
            home_odds,
            away_odds,
            draw_odds: None,
            liquidation: None,
            period: None,
            clock_seconds: None,
            source: OddsTickSource::Sim,
            sport_code: None,
            meta: None,
        }
    }

    /// 创建带有完整参数的赔率Tick
    pub fn new(
        match_id: impl Into<String>,
        home_odds: f64,
        away_odds: f64,
        source: OddsTickSource,
    ) -> Self {
        Self {
            id: None,
            match_id: match_id.into(),
            ts: Utc::now(),
            home_odds,
            away_odds,
            draw_odds: None,
            liquidation: None,
            period: None,
            clock_seconds: None,
            source,
            sport_code: None,
            meta: None,
        }
    }

    /// 设置比赛节次和时钟
    pub fn with_period(mut self, period: i32, clock_seconds: i32) -> Self {
        self.period = Some(period);
        self.clock_seconds = Some(clock_seconds);
        self
    }

    /// 设置平局赔率
    pub fn with_draw(mut self, draw_odds: f64) -> Self {
        self.draw_odds = Some(draw_odds);
        self
    }

    /// 设置运动类型
    pub fn with_sport(mut self, sport_code: impl Into<String>) -> Self {
        self.sport_code = Some(sport_code.into());
        self
    }

    /// 设置元数据
    pub fn with_meta(mut self, meta: serde_json::Value) -> Self {
        self.meta = Some(meta);
        self
    }

    /// 验证赔率是否合法（>= 1.01）
    pub fn is_valid(&self) -> bool {
        self.home_odds >= 1.01 && self.away_odds >= 1.01
    }

    /// 计算隐含概率之和（用于检测赔率合理性）
    /// 正常范围: 1.00 ~ 1.10 (含博彩公司利润)
    pub fn implied_probability_sum(&self) -> f64 {
        let home_prob = 1.0 / self.home_odds;
        let away_prob = 1.0 / self.away_odds;
        let draw_prob = self.draw_odds.map(|o| 1.0 / o).unwrap_or(0.0);
        home_prob + away_prob + draw_prob
    }
}

/// 数据库行查询结果（用于sqlx::query_as）
#[derive(Debug, FromRow)]
pub struct OddsTickRow {
    pub id: i64,
    pub match_id: String,
    pub ts: DateTime<Utc>,
    pub home_odds: f64,
    pub away_odds: f64,
    pub draw_odds: Option<f64>,
    pub liquidation: Option<f64>,
    pub period: Option<i32>,
    pub clock_seconds: Option<i32>,
    pub source: Option<String>,
    pub sport_code: Option<String>,
    pub meta: Option<serde_json::Value>,
}

impl From<OddsTickRow> for OddsTick {
    fn from(row: OddsTickRow) -> Self {
        Self {
            id: Some(row.id),
            match_id: row.match_id,
            ts: row.ts,
            home_odds: row.home_odds,
            away_odds: row.away_odds,
            draw_odds: row.draw_odds,
            liquidation: row.liquidation,
            period: row.period,
            clock_seconds: row.clock_seconds,
            source: OddsTickSource::from(row.source),
            sport_code: row.sport_code,
            meta: row.meta,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_odds_tick_creation() {
        let tick = OddsTick::new_sim("12345", 1.85, 2.12);
        assert!(tick.is_valid());
        assert_eq!(tick.source, OddsTickSource::Sim);
    }

    #[test]
    fn test_odds_tick_validation() {
        let invalid = OddsTick::new_sim("12345", 0.5, 2.0);
        assert!(!invalid.is_valid());

        let valid = OddsTick::new_sim("12345", 1.5, 2.5);
        assert!(valid.is_valid());
    }

    #[test]
    fn test_implied_probability() {
        let tick = OddsTick::new_sim("12345", 2.0, 2.0);
        let prob_sum = tick.implied_probability_sum();
        // 2 * (1/2.0) = 1.0
        assert!((prob_sum - 1.0).abs() < 0.001);
    }

    #[test]
    fn test_source_parsing() {
        assert_eq!(OddsTickSource::from("sim"), OddsTickSource::Sim);
        assert_eq!(OddsTickSource::from("therundown"), OddsTickSource::TheRundown);
        assert_eq!(OddsTickSource::from("unknown"), OddsTickSource::Sse);
    }
}
