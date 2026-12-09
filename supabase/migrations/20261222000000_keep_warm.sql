-- Vercel's free plan puts the server to sleep when idle; the first visitor then waited ~12 s.
-- A GET every 5 minutes (~8.6k invocations/month, far under the free quota) keeps it awake.
-- The vercel.app address keeps pointing at the same deployment after yadresan.ir is connected.
select cron.unschedule('keep-app-warm') where exists (select 1 from cron.job where jobname = 'keep-app-warm');
select cron.schedule('keep-app-warm', '*/5 * * * *', $$select net.http_get('https://yadresan.vercel.app/login', timeout_milliseconds := 20000)$$);
