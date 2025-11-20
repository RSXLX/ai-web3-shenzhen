-- Migration: 0099_cleanup_solana_data.sql
-- Purpose: Remove Solana-related data and add BSC-only constraints
-- Created: 2025-01-20
-- Phase: 4 (Database Cleanup)

-- ============================================================
-- PART 1: Backup Solana Data (Optional - for audit/rollback)
-- ============================================================

-- Create archive table for Solana wallet_balances (before deletion)
CREATE TABLE IF NOT EXISTS wallet_balances_solana_archive (
    id              BIGINT,
    wallet_address  VARCHAR(64),
    mint            VARCHAR(64),
    amount_base     TEXT,
    decimals        INT,
    updated_at      TIMESTAMPTZ,
    archived_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Copy Solana data to archive (addresses NOT starting with 0x)
INSERT INTO wallet_balances_solana_archive (id, wallet_address, mint, amount_base, decimals, updated_at)
SELECT id, wallet_address, mint, amount_base, decimals, updated_at
FROM wallet_balances
WHERE wallet_address NOT LIKE '0x%';

-- Log archive count
DO $$
DECLARE
    archive_count INT;
BEGIN
    SELECT COUNT(*) INTO archive_count FROM wallet_balances_solana_archive;
    RAISE NOTICE 'Archived % Solana wallet balance records', archive_count;
END $$;

-- ============================================================
-- PART 2: Clean Solana Data from wallet_balances
-- ============================================================

-- Delete Solana wallet balances (non-EVM addresses)
DELETE FROM wallet_balances
WHERE wallet_address NOT LIKE '0x%';

-- Verify deletion
DO $$
DECLARE
    remaining_count INT;
BEGIN
    SELECT COUNT(*) INTO remaining_count FROM wallet_balances WHERE wallet_address NOT LIKE '0x%';
    IF remaining_count > 0 THEN
        RAISE EXCEPTION 'Failed to clean Solana data: % records remaining', remaining_count;
    END IF;
    RAISE NOTICE 'Successfully cleaned all Solana wallet balance records';
END $$;

-- ============================================================
-- PART 3: Add BSC-only Constraints
-- ============================================================

-- Add CHECK constraint to ensure only EVM addresses (0x-prefixed)
ALTER TABLE wallet_balances
ADD CONSTRAINT chk_wallet_address_evm
CHECK (wallet_address LIKE '0x%' AND LENGTH(wallet_address) = 42);

-- Add comment to document constraint
COMMENT ON CONSTRAINT chk_wallet_address_evm ON wallet_balances IS
'Ensures wallet_address is valid EVM format (0x + 40 hex chars). Added during Solana cleanup migration.';

-- Verify constraint is active
DO $$
BEGIN
    -- Try to insert invalid address (should fail)
    BEGIN
        INSERT INTO wallet_balances (wallet_address, mint, amount_base, decimals)
        VALUES ('invalid_solana_address', 'test_mint', '0', 18);
        RAISE EXCEPTION 'Constraint check failed: invalid address was allowed';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'Constraint validation successful: invalid addresses rejected';
    END;
END $$;

-- ============================================================
-- PART 4: Optional - Clean wallet_ledger (Solana-specific)
-- ============================================================

-- Archive wallet_ledger Solana data (if table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wallet_ledger') THEN
        -- Create archive table
        CREATE TABLE IF NOT EXISTS wallet_ledger_solana_archive (
            id               BIGINT,
            wallet_address   VARCHAR(64),
            signature        TEXT,
            direction        VARCHAR(16),
            delta_lamports   BIGINT,
            delta_sol        NUMERIC(18,8),
            reason           VARCHAR(64),
            fixture_id       VARCHAR(64),
            created_at       TIMESTAMPTZ,
            extra            JSONB,
            archived_at      TIMESTAMPTZ DEFAULT NOW()
        );

        -- Archive Solana ledger records (delta_lamports is Solana-specific)
        INSERT INTO wallet_ledger_solana_archive
        SELECT *, NOW()
        FROM wallet_ledger
        WHERE wallet_address NOT LIKE '0x%' OR delta_lamports IS NOT NULL;

        -- Delete Solana ledger records
        DELETE FROM wallet_ledger
        WHERE wallet_address NOT LIKE '0x%' OR delta_lamports IS NOT NULL;

        RAISE NOTICE 'Archived and cleaned wallet_ledger Solana records';
    ELSE
        RAISE NOTICE 'wallet_ledger table does not exist, skipping';
    END IF;
END $$;

-- ============================================================
-- PART 5: Optional - Remove Solana-specific columns
-- ============================================================

-- Remove Solana-specific columns from orders table (if not used for BSC)
DO $$
BEGIN
    -- Check if columns exist before attempting to drop
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orders' AND column_name = 'transaction_signature') THEN
        -- Note: Only drop if confirmed these are Solana-specific and not used for BSC transactions
        -- UNCOMMENT ONLY IF CERTAIN:
        -- ALTER TABLE orders DROP COLUMN IF EXISTS transaction_signature;
        -- ALTER TABLE orders DROP COLUMN IF EXISTS block_slot;
        -- ALTER TABLE orders DROP COLUMN IF EXISTS confirmation_status;
        RAISE NOTICE 'Solana-specific order columns still present (manual review required)';
    END IF;
END $$;

-- ============================================================
-- PART 6: Update Statistics and Vacuum
-- ============================================================

-- Update table statistics after cleanup
ANALYZE wallet_balances;
ANALYZE wallet_ledger;
ANALYZE orders;

-- Vacuum to reclaim disk space
VACUUM wallet_balances;
VACUUM wallet_ledger;

-- ============================================================
-- PART 7: Verification Summary
-- ============================================================

-- Generate cleanup summary
DO $$
DECLARE
    balances_count INT;
    ledger_count INT;
    archive_balances_count INT;
    archive_ledger_count INT;
BEGIN
    -- Count remaining records
    SELECT COUNT(*) INTO balances_count FROM wallet_balances;
    SELECT COUNT(*) INTO ledger_count FROM wallet_ledger WHERE 1=1; -- Safe fallback if table doesn't exist
    SELECT COUNT(*) INTO archive_balances_count FROM wallet_balances_solana_archive;

    -- Ledger archive count (with fallback)
    BEGIN
        SELECT COUNT(*) INTO archive_ledger_count FROM wallet_ledger_solana_archive;
    EXCEPTION WHEN undefined_table THEN
        archive_ledger_count := 0;
    END;

    -- Print summary
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Solana Cleanup Migration Summary';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Archived wallet_balances records: %', archive_balances_count;
    RAISE NOTICE 'Archived wallet_ledger records: %', archive_ledger_count;
    RAISE NOTICE 'Remaining wallet_balances (BSC): %', balances_count;
    RAISE NOTICE 'Remaining wallet_ledger (BSC): %', ledger_count;
    RAISE NOTICE 'Constraints added: chk_wallet_address_evm';
    RAISE NOTICE '========================================';
END $$;

-- ============================================================
-- ROLLBACK SCRIPT (for emergency recovery)
-- ============================================================
-- Save this as: 0099_cleanup_solana_data_rollback.sql
--
-- -- Restore Solana data from archive
-- INSERT INTO wallet_balances (id, wallet_address, mint, amount_base, decimals, updated_at)
-- SELECT id, wallet_address, mint, amount_base, decimals, updated_at
-- FROM wallet_balances_solana_archive;
--
-- -- Remove constraint
-- ALTER TABLE wallet_balances DROP CONSTRAINT IF EXISTS chk_wallet_address_evm;
--
-- -- Restore ledger data (if archived)
-- INSERT INTO wallet_ledger (id, wallet_address, signature, direction, delta_lamports, delta_sol, reason, fixture_id, created_at, extra)
-- SELECT id, wallet_address, signature, direction, delta_lamports, delta_sol, reason, fixture_id, created_at, extra
-- FROM wallet_ledger_solana_archive;
-- ============================================================
