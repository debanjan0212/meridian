-- Run once by hand in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Run it before deploying the code that reads passes.mode whenever PAYMENTS_MODE is not off.
--
-- Records whether each pass was paid in Cashfree sandbox (test) or live mode. The server only honours
-- passes whose mode matches PAYMENTS_MODE, so test passes stop counting when the site goes live.
--
-- Passes that already exist are marked sandbox, because live payments have not been switched on yet.
-- If any were paid live, mark them first, for example:
--   update public.passes set mode = 'live' where order_id in ('mrd_...');

alter table public.passes
  add column if not exists mode text not null default 'sandbox' check (mode in ('sandbox', 'live'));

-- Every new pass must say its mode; the server sets it.
alter table public.passes alter column mode drop default;
