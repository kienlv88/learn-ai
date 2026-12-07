-- ==========================================================
-- Grant USAGE on schema private to anon so public.self_register_account
-- (SECURITY INVOKER wrapper) can invoke private.self_register_account_internal
-- during unauthenticated self-registration.
-- ==========================================================

grant usage on schema private to anon;
