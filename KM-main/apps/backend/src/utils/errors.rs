use thiserror::Error;

#[derive(Debug, Error)]
pub enum DataAccessError {
    #[error("invalid argument: {0}")]
    InvalidArgument(String),
    #[error("duplicate key: {0}")]
    DuplicateKey(String),
    #[error("referential integrity violation: {0}")]
    ReferentialIntegrity(String),
    #[error("constraint violation: {0}")]
    ConstraintViolation(String),
    #[error("not null violation: {0}")]
    NotNullViolation(String),
    #[error("concurrency conflict on {0}")]
    ConcurrencyConflict(String),
    #[error("database error: {0}")]
    Database(String),
}

pub fn translate_sqlx_error(e: sqlx::Error) -> DataAccessError {
    match e {
        sqlx::Error::Database(db_err) => {
            // Map common PostgreSQL SQLSTATE codes
            match db_err.code().as_deref() {
                Some("23505") => DataAccessError::DuplicateKey(db_err.message().to_string()),
                Some("23503") => DataAccessError::ReferentialIntegrity(db_err.message().to_string()),
                Some("23514") => DataAccessError::ConstraintViolation(db_err.message().to_string()),
                Some("23502") => DataAccessError::NotNullViolation(db_err.message().to_string()),
                Some("40001") => DataAccessError::ConcurrencyConflict(db_err.message().to_string()),
                _ => DataAccessError::Database(db_err.message().to_string()),
            }
        }
        other => DataAccessError::Database(other.to_string()),
    }
}

// ============================================
// API 错误码体系
// ============================================

use actix_web::http::StatusCode;
use serde::Serialize;

/// API 业务错误码枚举
#[derive(Debug, Clone, Copy)]
pub enum ApiErrorCode {
    // 用户相关 (1xxx)
    UserNotFound,
    InvalidAddress,
    NotAuthenticated,
    NotOrderOwner,
    
    // 订单相关 (2xxx)
    OrderNotFound,
    InvalidOrderStatus,
    AlreadyClaimed,
    NoProfit,
    
    // 资金相关 (3xxx)
    InsufficientFunds,
    InvalidAmount,
    
    // 赔率相关 (4xxx)
    OddsValidationFailed,
    OddsExpired,
    InvalidOdds,
    
    // 市场相关 (5xxx)
    MarketNotFound,
    MarketClosed,
    
    // 签名相关 (6xxx)
    InvalidSignature,
    SignatureExpired,
    SignatureMismatch,
    
    // 通用错误 (9xxx)
    InvalidArgs,
    InternalError,
    ServiceUnavailable,
}

impl ApiErrorCode {
    /// 返回错误码字符串
    pub fn code(&self) -> &'static str {
        match self {
            // 用户相关
            Self::UserNotFound => "USER_NOT_FOUND",
            Self::InvalidAddress => "INVALID_ADDRESS",
            Self::NotAuthenticated => "NOT_AUTHENTICATED",
            Self::NotOrderOwner => "NOT_ORDER_OWNER",
            
            // 订单相关
            Self::OrderNotFound => "ORDER_NOT_FOUND",
            Self::InvalidOrderStatus => "INVALID_ORDER_STATUS",
            Self::AlreadyClaimed => "ALREADY_CLAIMED",
            Self::NoProfit => "NO_PROFIT",
            
            // 资金相关
            Self::InsufficientFunds => "INSUFFICIENT_FUNDS",
            Self::InvalidAmount => "INVALID_AMOUNT",
            
            // 赔率相关
            Self::OddsValidationFailed => "ODDS_VALIDATION_FAILED",
            Self::OddsExpired => "ODDS_EXPIRED",
            Self::InvalidOdds => "INVALID_ODDS",
            
            // 市场相关
            Self::MarketNotFound => "MARKET_NOT_FOUND",
            Self::MarketClosed => "MARKET_CLOSED",
            
            // 签名相关
            Self::InvalidSignature => "INVALID_SIGNATURE",
            Self::SignatureExpired => "SIGNATURE_EXPIRED",
            Self::SignatureMismatch => "SIGNATURE_MISMATCH",
            
            // 通用错误
            Self::InvalidArgs => "INVALID_ARGS",
            Self::InternalError => "INTERNAL_ERROR",
            Self::ServiceUnavailable => "SERVICE_UNAVAILABLE",
        }
    }
    
    /// 返回用户友好的错误消息
    pub fn message(&self) -> &'static str {
        match self {
            // 用户相关
            Self::UserNotFound => "用户不存在",
            Self::InvalidAddress => "无效的钱包地址",
            Self::NotAuthenticated => "请先登录",
            Self::NotOrderOwner => "您不是该订单的拥有者",
            
            // 订单相关
            Self::OrderNotFound => "订单不存在",
            Self::InvalidOrderStatus => "订单状态无效",
            Self::AlreadyClaimed => "奖励已领取",
            Self::NoProfit => "没有可领取的收益",
            
            // 资金相关
            Self::InsufficientFunds => "余额不足",
            Self::InvalidAmount => "金额无效",
            
            // 赔率相关
            Self::OddsValidationFailed => "赔率验证失败，请刷新后重试",
            Self::OddsExpired => "赔率已过期，请刷新后重试",
            Self::InvalidOdds => "无效的赔率",
            
            // 市场相关
            Self::MarketNotFound => "市场不存在",
            Self::MarketClosed => "市场已关闭",
            
            // 签名相关
            Self::InvalidSignature => "签名无效",
            Self::SignatureExpired => "签名已过期",
            Self::SignatureMismatch => "签名地址不匹配",
            
            // 通用错误
            Self::InvalidArgs => "参数错误",
            Self::InternalError => "服务器内部错误",
            Self::ServiceUnavailable => "服务暂时不可用",
        }
    }
    
    /// 返回对应的 HTTP 状态码
    pub fn http_status(&self) -> StatusCode {
        match self {
            // 400 Bad Request
            Self::InvalidAddress | Self::InvalidAmount | Self::InvalidOdds |
            Self::InvalidArgs | Self::InvalidOrderStatus => StatusCode::BAD_REQUEST,
            
            // 401 Unauthorized
            Self::NotAuthenticated | Self::InvalidSignature | 
            Self::SignatureExpired | Self::SignatureMismatch => StatusCode::UNAUTHORIZED,
            
            // 403 Forbidden
            Self::NotOrderOwner => StatusCode::FORBIDDEN,
            
            // 404 Not Found
            Self::UserNotFound | Self::OrderNotFound | Self::MarketNotFound => StatusCode::NOT_FOUND,
            
            // 409 Conflict
            Self::AlreadyClaimed | Self::MarketClosed => StatusCode::CONFLICT,
            
            // 422 Unprocessable Entity
            Self::InsufficientFunds | Self::NoProfit | 
            Self::OddsValidationFailed | Self::OddsExpired => StatusCode::UNPROCESSABLE_ENTITY,
            
            // 500 Internal Server Error
            Self::InternalError => StatusCode::INTERNAL_SERVER_ERROR,
            
            // 503 Service Unavailable
            Self::ServiceUnavailable => StatusCode::SERVICE_UNAVAILABLE,
        }
    }
}

/// API 错误响应结构
#[derive(Debug, Serialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
    pub details: Option<String>,
}

impl ApiError {
    pub fn new(error_code: ApiErrorCode) -> Self {
        Self {
            code: error_code.code().to_string(),
            message: error_code.message().to_string(),
            details: None,
        }
    }
    
    pub fn with_details(error_code: ApiErrorCode, details: &str) -> Self {
        Self {
            code: error_code.code().to_string(),
            message: error_code.message().to_string(),
            details: Some(details.to_string()),
        }
    }
}