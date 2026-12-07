process.loadEnvFile('.env.local');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/rpc';
// Use the REST API directly (same keys as the app's admin client)
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const res = await fetch(`${BASE}/rest/v1/ilmu_logs?at=gte.${new Date(Date.now() - 48*3600*1000).toISOString()}&select=feature,model,guard_reason,latency_ms,fallback&order=at.desc&limit=1000`, {
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
});
const rows = await res.json();
console.log('rows in last 48h:', rows.length);
// group by feature + outcome
const byFeature = {};
for (const r of rows) {
  const outcome = r.guard_reason ?? 'ok';
  const k = `${r.feature} | ${r.model} | ${outcome}`;
  byFeature[k] = (byFeature[k] ?? 0) + 1;
}
for (const [k, v] of Object.entries(byFeature).sort((a,b) => b[1]-a[1])) {
  console.log(`${String(v).padStart(4)}  ${k}`);
}
