-- =============================================================================
-- 0020 · Operations role — enum value only (used by 0021; a new enum value can't be
--        used in the transaction that adds it).
-- =============================================================================

-- MUST match ORG_ROLES in packages/shared/src/roles.ts
alter type public.org_role add value if not exists 'operations' after 'accountant';
