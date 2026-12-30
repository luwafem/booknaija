// netlify/functions/ads-nightly.cjs
// Scheduled: 0 1 * * * UTC = 02:00 WAT.
// 1) Finalize expired campaigns, 2) roll ad_events into ad_stats_daily for the
// last 2 days + today, 3) prune raw events older than 90 days.
// Uses the job_runs partial unique index as a run lock (Netlify schedule itself
// is the only trigger; no spoofable header check).
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const JOB_NAME = 'ads-nightly';
const STALE_LOCK_MINUTES = 15;
const RAW_EVENT_RETENTION_DAYS = 90;

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

exports.handler = async () => {
  const now = new Date();
  const nowIso = now.toISOString();
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MINUTES * 60 * 1000).toISOString();

  // Clear stale locks left behind by a crashed run.
  await supabase
    .from('job_runs')
    .delete()
    .eq('job_name', JOB_NAME)
    .eq('status', 'running')
    .lt('started_at', staleBefore);

  const { data: lockRow, error: lockErr } = await supabase
    .from('job_runs')
    .insert({ job_name: JOB_NAME, status: 'running', started_at: nowIso })
    .select('id')
    .single();

  if (lockErr) {
    if (lockErr.code === '23505') {
      return reply(200, { ok: true, skipped: true, reason: 'already_running' });
    }
    console.error('ads-nightly: could not acquire lock:', lockErr.message);
    return reply(500, { ok: false, error: 'lock_failed' });
  }

  const lockId = lockRow.id;
  const details = {};
  try {
    // 1) Finalize expired campaigns
    const { data: ended, error: endErr } = await supabase
      .from('ad_campaigns')
      .update({ status: 'ended', ended_at: nowIso })
      .in('status', ['active', 'approved'])
      .not('ends_at', 'is', null)
      .lte('ends_at', nowIso)
      .select('id');
    if (endErr) throw new Error(`finalize expired: ${endErr.message}`);
    details.expired_finalized = Array.isArray(ended) ? ended.length : 0;

    // 2) Roll up events for the last 2 days + today (UTC)
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const from = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
    const { data: rolled, error: rollErr } = await supabase.rpc('rollup_ad_stats', {
      p_from: isoDay(from),
      p_to: isoDay(today),
    });
    if (rollErr) throw new Error(`rollup: ${rollErr.message}`);
    details.rollup_from = isoDay(from);
    details.rollup_to = isoDay(today);
    details.rollup_rows = rolled;

    // 3) Prune raw events older than 90 days
    const cutoff = isoDay(new Date(today.getTime() - RAW_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000));
    const { error: pruneErr, count } = await supabase
      .from('ad_events')
      .delete({ count: 'exact' })
      .lt('event_day', cutoff);
    if (pruneErr) throw new Error(`prune: ${pruneErr.message}`);
    details.pruned_before = cutoff;
    details.pruned_events = count || 0;

    await supabase
      .from('job_runs')
      .update({ status: 'success', finished_at: new Date().toISOString(), details })
      .eq('id', lockId);

    return reply(200, { ok: true, ...details });
  } catch (err) {
    console.error('ads-nightly error:', err.message);
    await supabase
      .from('job_runs')
      .update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        details,
        error: String(err.message || err).slice(0, 1000),
      })
      .eq('id', lockId);
    return reply(500, { ok: false, error: err.message });
  }
};
