process.loadEnvFile('.env.local');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
// latency stats + count "error"/"budget" rows specifically
const res = await fetch(`${BASE}/rest/v1/ilmu_logs?at=gte.${new Date(Date.now() - 48*3600*1000).toISOString()}&select=feature,guard_reason,latency_ms,fallback&limit=1000`, {
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
});
const rows = await res.json();
const errors = rows.filter(r => r.guard_reason === 'error');
const budget = rows.filter(r => r.guard_reason === 'budget');
const ok = rows.filter(r => !r.guard_reason);
const avg = (a) => a.length ? Math.round(a.reduce((s, r) => s + r.latency_ms, 0) / a.length) : 0;
console.log('total rows:', rows.length);
console.log('ok rows:', ok.length, '| avg latency:', avg(ok), 'ms');
console.log('error rows:', errors.length, '| avg latency:', avg(errors), 'ms');
console.log('budget rows:', budget.length);
// per the PDF: total = ok + rejected-dupes; compute the honest fallback rate:
const featureRows = {};
for (const r of rows) featureRows[r.feature] = (featureRows[r.feature] ?? 0) + 1;
console.log('per feature totals:', featureRows);
// the /ai "43%" was fallback rows / total rows. Fallback rows = guard_reason !== null:
const fb = rows.filter(r => r.guard_reason !== null).length;
console.log('fallback=true rows:', fb, '=', Math.round(fb / rows.length * 100), '% of rows');
// BUT: does the app write 2 rows per rejection? Check phrase.ts logic vs data: count
// pairs with identical ms. Estimate dedup: group by (feature, latency_ms, at-second)
const seen = new Set(); let dupes = 0;
for (const r of rows) {
  const k = `${r.feature}:${r.latency_ms}:${Math.floor(new Date(r.at).getTime() / 1000)}`;
  if (seen.has(k)) dupes++;
  seen.add(k);
}
console.log('likely double-logged rejections (dedup est):', dupes, '→ honest call count ≈', rows.length - dupes);
