//! Centralized environment variable configuration
//!
//! This module provides unified access to environment variables,
//! ensuring consistent naming and fallback behavior across the codebase.

use std::env;

/// Get the KMARK token contract address.
///
/// Checks environment variables in order:
/// 1. TOKEN_ADDRESS (preferred, backend-specific)
/// 2. KMARK_TOKEN_ADDRESS (legacy)
/// 3. NEXT_PUBLIC_BSC_TOKEN_ADDRESS (frontend compatibility)
///
/// Returns `None` if none of the above are set.
pub fn get_token_address() -> Option<String> {
    env::var("TOKEN_ADDRESS")
        .or_else(|_| env::var("KMARK_TOKEN_ADDRESS"))
        .or_else(|_| env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
        .ok()
}

/// Get the KMARK token contract address, or return an error message.
///
/// This is a convenience wrapper for contexts where a missing token address
/// should produce a specific error.
pub fn require_token_address() -> Result<String, &'static str> {
    get_token_address().ok_or("TOKEN_ADDRESS environment variable not set")
}

/// Get the prediction market contract address.
///
/// Checks: CONTRACT_ADDRESS
pub fn get_contract_address() -> Option<String> {
    env::var("CONTRACT_ADDRESS").ok()
}

/// Get the prediction market contract address, or return an error message.
pub fn require_contract_address() -> Result<String, &'static str> {
    get_contract_address().ok_or("CONTRACT_ADDRESS environment variable not set")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn test_get_token_address_priority() {
        // Clean up any existing vars
        env::remove_var("TOKEN_ADDRESS");
        env::remove_var("KMARK_TOKEN_ADDRESS");
        env::remove_var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS");

        // Test fallback chain
        assert!(get_token_address().is_none());

        env::set_var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS", "0xNEXT");
        assert_eq!(get_token_address(), Some("0xNEXT".to_string()));

        env::set_var("KMARK_TOKEN_ADDRESS", "0xKMARK");
        assert_eq!(get_token_address(), Some("0xKMARK".to_string()));

        env::set_var("TOKEN_ADDRESS", "0xTOKEN");
        assert_eq!(get_token_address(), Some("0xTOKEN".to_string()));

        // Clean up
        env::remove_var("TOKEN_ADDRESS");
        env::remove_var("KMARK_TOKEN_ADDRESS");
        env::remove_var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS");
    }
}
