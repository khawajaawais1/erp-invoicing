-- =============================================================================
-- 0018 · Manufacturing (Phase 9) — new stock movement types
--   Kept in its own migration: a value added to an enum cannot be used in the same
--   transaction that adds it, and 0019 uses these values.
-- =============================================================================

-- MUST match MOVEMENT_TYPES in packages/shared/src/constants.ts
--   production_in  — finished goods made (and materials put back when an order is reversed)
--   production_out — materials consumed (and finished goods taken back when reversed)
alter type public.stock_movement_type add value if not exists 'production_in';
alter type public.stock_movement_type add value if not exists 'production_out';
