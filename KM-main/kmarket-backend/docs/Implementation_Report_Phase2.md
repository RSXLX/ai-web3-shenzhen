# Phase 2 Implementation Report: Middleware & NonceManager (MVP)

**Status**: Completed  
**Date**: 2025-12-11  
**Author**: AI Assistant

---

## 1. Overview

This report documents the successful implementation of Phase 2 (Middleware Layer) based on the "In-Memory / MVP" architecture plan. The system now possesses the capability to manage Relayer nonces sequentially and process transactions asynchronously via an in-memory queue.

## 2. Implemented Components

### 2.1 Nonce Manager (`src/onchain/nonce_manager.rs`)
*   **Struct**: `InMemoryNonceManager`
*   **Storage**: `Mutex<HashMap<Address, U256>>` (Thread-safe, In-Memory)
*   **Logic**:
    *   `get_next_nonce`: Atomically increments local counter. Automatically syncs from chain on first use.
    *   `sync_from_chain`: Fetches `eth_getTransactionCount` (Pending) from RPC and updates local cache.
*   **Tests**: Unit tests verified atomic increment and sync logic.

### 2.2 Transaction Worker (`src/onchain/tx_worker.rs`)
*   **Struct**: `RelayerTask` (Updated with `nonce` override and `gas_limit` support)
*   **Mechanism**: Tokio `mpsc` channel consumer running in a background task.
*   **Processing Flow**:
    1.  **Nonce Selection**: Uses task-provided nonce (for retries) or fetches next from `NonceManager`.
    2.  **Gas Estimation**: Estimates gas if not provided.
    3.  **Signing**: Uses `LocalWallet` to sign EIP-1559 transactions.
    4.  **Sending**: Broadcasts via `ChainService`.

### 2.3 Chain Provider Abstraction (`src/onchain/types.rs`, `src/onchain/provider_pool.rs`)
*   **Trait**: Renamed `BalanceProvider` to `ChainProvider` and extended with:
    *   `get_transaction_count`
    *   `send_raw_transaction`
    *   `estimate_gas`
    *   `get_gas_price`
*   **Implementation**: `ProviderPool` now implements full transaction capability with failover. `ExplorerClient` implements trait but returns "Not Supported" for write operations (as designed).

### 2.4 Application State Integration (`src/state.rs`)
*   **AppState**: Added `tx_sender` (Channel Sender) and `nonce_manager`.
*   **Initialization**:
    *   Loads Relayer Private Keys from `RELAYER_PKS` env var.
    *   Spawns `run_worker` background task.
    *   Initializes `InMemoryNonceManager`.

---

## 3. Verification & Testing

### 3.1 Unit Tests
*   `onchain::nonce_manager`: Passed. Verified increment and sync behavior.
*   `onchain::chain_service`: Passed. Verified dual-verification logic (unchanged but validated).

### 3.2 Compilation & Build
*   `cargo check`: Passed.
*   `cargo test --lib`: Passed (relevant modules).

### 3.3 Discrepancies & Adjustments
*   **Wallet Loading**: Implemented loading multiple Relayer PKs from `RELAYER_PKS` env var (comma-separated), which was an implementation detail not fully specified in the high-level plan but necessary for the Worker.
*   **Gas Price**: Added `get_gas_price` to `ChainProvider` to support legacy/simple EIP-1559 fee setting.

---

## 4. Next Steps (Phase 3)

With the Middleware layer ready, the system is prepared for Phase 3 (Business Logic):
1.  **Async Order API**: Update `POST /orders` to push tasks to `AppState.tx_sender` instead of executing synchronously.
2.  **Database Tracking**: Implement `orders` table updates (`tx_hash`, `status`) based on Worker results (Worker currently logs; Phase 3 will add DB persistence).
3.  **Frontend Polling**: Implement status query endpoints.

---

**Conclusion**: Phase 2 is complete and stable for MVP single-instance deployment.
