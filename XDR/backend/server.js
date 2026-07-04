require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const { TENANT_ID, CLIENT_ID, CLIENT_SECRET, WORKSPACE_ID, WORKSPACE_ID_SECONDARY } = process.env;

// ─── Auth ────────────────────────────────────────────────────────────────────
let tokenCache = { token: null, expires: 0 };

async function getToken() {
  if (tokenCache.token && Date.now() < tokenCache.expires - 60000) return tokenCache.token;
  const url = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials', client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET, scope: 'https://api.loganalytics.io/.default',
  });
  const r = await axios.post(url, params.toString(), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 20000 });
  tokenCache = { token: r.data.access_token, expires: Date.now() + r.data.expires_in * 1000 };
  return tokenCache.token;
}

async function runKQL(kql, wsOverride) {
  const token = await getToken();
  const wsId = wsOverride || WORKSPACE_ID;
  const url = `https://api.loganalytics.io/v1/workspaces/${wsId}/query`;
  const r = await axios.post(url, { query: kql }, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 120000,
  });
  const tables = r.data.tables || [];
  if (!tables.length) return [];
  const cols = tables[0].columns.map(c => c.name);
  return tables[0].rows.map(row => {
    const obj = {}; cols.forEach((c, i) => { obj[c] = row[i]; }); return obj;
  });
}

// ─── Date helpers ────────────────────────────────────────────────────────────
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const iso = d => d.toISOString().replace('.000Z', 'Z');

function sixMonthRange() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1));
  return { start: iso(start), end: iso(now) };
}

function last30dRange() {
  const now = new Date();
  const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  start.setUTCHours(0, 0, 0, 0);
  return { start: iso(start), end: iso(now) };
}

function prevMonthRange() {
  const now = new Date();
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prev = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - 1, 1));
  return { start: iso(prev), end: iso(first), label: prev.toISOString().slice(0, 7) };
}

function lastNMonthsRanges(n) {
  const now = new Date();
  const firstOfCurrent = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const ranges = [];
  for (let i = n; i >= 0; i--) {
    const s = new Date(Date.UTC(firstOfCurrent.getUTCFullYear(), firstOfCurrent.getUTCMonth() - i, 1));
    const e = i === 0 ? now : new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 1));
    ranges.push({ start: iso(s), end: iso(e), label: MONTHS[s.getUTCMonth()] + ' ' + String(s.getUTCFullYear()).slice(2) });
  }
  return ranges;
}

function classifyValue(val) {
  if (!val) return 'Unclassified';
  const v = val.toLowerCase().trim();
  if (v === 'falsepositive' || v === 'false positive') return 'FalsePositive';
  if (v === 'truepositive' || v === 'true positive') return 'TruePositive';
  if (v === 'benignpositive' || v === 'benign positive' || v === 'benign' || v.includes('expected')) return 'BenignPositive';
  if (v === 'undetermined') return 'Undetermined';
  return 'Unclassified';
}

// ─── Cache ───────────────────────────────────────────────────────────────────
let cache = { data: null, timestamp: 0 };
const CACHE_TTL = 30 * 60 * 1000;

async function fetchAllData() {
  const r6m = sixMonthRange();
  const r30d = last30dRange();
  const pm = prevMonthRange();
  const months6 = lastNMonthsRanges(6);

  const WS1 = WORKSPACE_ID;
  const WS2 = WORKSPACE_ID_SECONDARY;

  console.log(`Fetching Sentinel data from both workspaces`);
  console.log(`  WS1 (primary):   ${WS1}`);
  console.log(`  WS2 (secondary): ${WS2}`);
  const results = {};

  // ── Incidents: query BOTH workspaces, merge, deduplicate by IncidentNumber ──
  const incidentKql6m = `SecurityIncident
| summarize LatestEntry = arg_max(TimeGenerated, *) by IncidentNumber
| where CreatedTime between (datetime(${r6m.start}) .. datetime(${r6m.end}))
| project IncidentNumber, Title, Severity, Status, Classification, ClassificationComment, CreatedTime, ClosedTime, Owner, ProviderName
| sort by CreatedTime desc`;

  const incidentKql30d = `SecurityIncident
| summarize LatestEntry = arg_max(TimeGenerated, *) by IncidentNumber
| where CreatedTime between (datetime(${r30d.start}) .. datetime(${r30d.end}))
| project IncidentNumber, Severity, Status, Classification, ClassificationComment, CreatedTime, ClosedTime`;

  // Fetch from both workspaces in parallel
  const [inc6m_ws1, inc6m_ws2, inc30d_ws1, inc30d_ws2] = await Promise.all([
    runKQL(incidentKql6m, WS1).catch(e => { console.error('  WS1 incidents 6m:', e.message); return []; }),
    runKQL(incidentKql6m, WS2).catch(e => { console.error('  WS2 incidents 6m:', e.message); return []; }),
    runKQL(incidentKql30d, WS1).catch(e => { console.error('  WS1 incidents 30d:', e.message); return []; }),
    runKQL(incidentKql30d, WS2).catch(e => { console.error('  WS2 incidents 30d:', e.message); return []; }),
  ]);

  // Tag with workspace source
  inc6m_ws1.forEach(r => r._ws = 'primary');
  inc6m_ws2.forEach(r => r._ws = 'secondary');
  inc30d_ws1.forEach(r => r._ws = 'primary');
  inc30d_ws2.forEach(r => r._ws = 'secondary');

  // Merge & deduplicate (secondary takes precedence if same IncidentNumber)
  const seen6m = new Map();
  [...inc6m_ws2, ...inc6m_ws1].forEach(r => { if (!seen6m.has(r.IncidentNumber)) seen6m.set(r.IncidentNumber, r); });
  results.incidents = Array.from(seen6m.values()).sort((a, b) => (b.CreatedTime || '').localeCompare(a.CreatedTime || ''));

  const seen30d = new Map();
  [...inc30d_ws2, ...inc30d_ws1].forEach(r => { if (!seen30d.has(r.IncidentNumber)) seen30d.set(r.IncidentNumber, r); });
  results.incidents30d = Array.from(seen30d.values());

  console.log(`  Incidents (6mo): ${results.incidents.length} (WS1: ${inc6m_ws1.length}, WS2: ${inc6m_ws2.length}, merged: ${results.incidents.length})`);
  console.log(`  Incidents (30d): ${results.incidents30d.length} (WS1: ${inc30d_ws1.length}, WS2: ${inc30d_ws2.length}, merged: ${results.incidents30d.length})`);

  // Classification summary
  const classification = { TruePositive: 0, FalsePositive: 0, BenignPositive: 0, Undetermined: 0, Unclassified: 0 };
  results.incidents.forEach(r => { const c = classifyValue(r.Classification || r.ClassificationComment); classification[c] = (classification[c] || 0) + 1; });
  results.classification = classification;

  // ── Ingestion: query BOTH, sum together ──
  // Daily ingestion (prev month) — from both workspaces
  try {
    const kql = `let start = datetime(${pm.start}); let end = datetime(${pm.end});
Usage | where TimeGenerated >= start and TimeGenerated < end
| summarize Ingestion_in_GB = sum(Quantity)/1000 by bin(TimeGenerated, 1d)
| sort by TimeGenerated asc`;
    const [d1, d2] = await Promise.all([
      runKQL(kql, WS1).catch(() => []),
      runKQL(kql, WS2).catch(() => []),
    ]);
    // Merge by date
    const dayMap = {};
    [...d1, ...d2].forEach(r => {
      const d = (r.TimeGenerated || '').slice(0, 10);
      dayMap[d] = (dayMap[d] || 0) + (parseFloat(r.Ingestion_in_GB) || 0);
    });
    results.dailyIngestion = Object.entries(dayMap).sort().map(([d, gb]) => ({ TimeGenerated: d, Ingestion_in_GB: gb }));
    console.log(`  Daily ingestion: ${results.dailyIngestion.length} days (WS1: ${d1.length}, WS2: ${d2.length})`);
  } catch (e) { console.error('  Daily ingestion failed:', e.message); results.dailyIngestion = []; }

  // Ingestion by table (prev month) — from both
  try {
    const kql = `let start = datetime(${pm.start}); let end = datetime(${pm.end});
Usage | where TimeGenerated >= start and TimeGenerated < end
| summarize Ingestion_in_GB = sum(Quantity)/1000 by DataType
| sort by Ingestion_in_GB desc`;
    const [t1, t2] = await Promise.all([
      runKQL(kql, WS1).catch(() => []),
      runKQL(kql, WS2).catch(() => []),
    ]);
    const tableMap = {};
    [...t1, ...t2].forEach(r => { tableMap[r.DataType] = (tableMap[r.DataType] || 0) + (parseFloat(r.Ingestion_in_GB) || 0); });
    results.ingestionByTable = Object.entries(tableMap).sort((a, b) => b[1] - a[1]).map(([dt, gb]) => ({ DataType: dt, Ingestion_in_GB: gb }));
    console.log(`  Ingestion by table: ${results.ingestionByTable.length} types (WS1: ${t1.length}, WS2: ${t2.length})`);
  } catch (e) { console.error('  Ingestion by table failed:', e.message); results.ingestionByTable = []; }

  // Hourly ingestion avg (prev month) — from both
  try {
    const kql = `let start = datetime(${pm.start}); let end = datetime(${pm.end});
Usage | where TimeGenerated >= start and TimeGenerated < end
| summarize Ingestion_in_GB = sum(Quantity)/1000 by bin(TimeGenerated, 1h)
| sort by TimeGenerated asc`;
    const [h1, h2] = await Promise.all([
      runKQL(kql, WS1).catch(() => []),
      runKQL(kql, WS2).catch(() => []),
    ]);
    const hourBuckets = {};
    [...h1, ...h2].forEach(r => {
      const h = new Date(r.TimeGenerated).getUTCHours();
      if (!hourBuckets[h]) hourBuckets[h] = [];
      hourBuckets[h].push(parseFloat(r.Ingestion_in_GB) || 0);
    });
    results.hourlyAvg = [];
    for (let h = 0; h < 24; h++) {
      const vals = hourBuckets[h] || [0];
      results.hourlyAvg.push({ hour: h, label: `${String(h).padStart(2,'0')}:00`, avgGB: Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*1000)/1000 });
    }
    console.log(`  Hourly avg from ${h1.length + h2.length} rows`);
  } catch (e) { console.error('  Hourly failed:', e.message); results.hourlyAvg = []; }

  // Monthly total ingestion (6 months) — from both
  results.monthlyIngestion = [];
  for (const m of months6) {
    try {
      const kql = `let s = datetime(${m.start}); let e = datetime(${m.end});
Usage | where TimeGenerated >= s and TimeGenerated < e
| summarize Ingestion_in_GB = sum(Quantity)/1000`;
      const [r1, r2] = await Promise.all([
        runKQL(kql, WS1).catch(() => []),
        runKQL(kql, WS2).catch(() => []),
      ]);
      const gb1 = r1.length ? parseFloat(r1[0].Ingestion_in_GB) || 0 : 0;
      const gb2 = r2.length ? parseFloat(r2[0].Ingestion_in_GB) || 0 : 0;
      results.monthlyIngestion.push({ month: m.label, gb: Math.round((gb1 + gb2) * 1000) / 1000 });
    } catch (e) { results.monthlyIngestion.push({ month: m.label, gb: 0 }); }
  }
  console.log(`  Monthly ingestion:`, results.monthlyIngestion);

  // ── Heartbeat: SECONDARY workspace only (primary has 0 records) ──
  try {
    const kql = `Heartbeat | where TimeGenerated > ago(30d) | summarize LastSeen = max(TimeGenerated) by Computer`;
    const hb = await runKQL(kql, WS2);
    if (hb.length) {
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      results.heartbeat = { total: hb.length, sending: hb.filter(r => new Date(r.LastSeen) >= cutoff).length, missing: hb.filter(r => new Date(r.LastSeen) < cutoff).length, workspace: 'secondary' };
    } else {
      results.heartbeat = { total: 0, sending: 0, missing: 0, noData: true };
    }
    console.log(`  Heartbeat (WS2): total=${results.heartbeat.total}, sending=${results.heartbeat.sending}, missing=${results.heartbeat.missing}`);
  } catch (e) { console.error('  Heartbeat failed:', e.message); results.heartbeat = { total: 0, sending: 0, missing: 0, noData: true }; }

  // ── Top alerts & breakdowns: use merged incidents ──
  try {
    const titleMap = {};
    results.incidents.forEach(r => { titleMap[r.Title] = (titleMap[r.Title] || 0) + 1; });
    results.topAlerts = Object.entries(titleMap).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, c]) => ({ Title: t, Count: c }));
    console.log(`  Top alerts: ${results.topAlerts.length}`);
  } catch (e) { results.topAlerts = []; }

  try {
    const hc = results.incidents.filter(r => (r.Severity || '').match(/high|critical/i));
    const hcMap = {};
    hc.forEach(r => {
      if (!hcMap[r.Title]) hcMap[r.Title] = { Total: 0, Closed: 0 };
      hcMap[r.Title].Total++;
      if ((r.Status || '').trim() === 'Closed') hcMap[r.Title].Closed++;
    });
    results.highCritBreakdown = Object.entries(hcMap).sort((a, b) => b[1].Total - a[1].Total).slice(0, 20)
      .map(([t, c]) => ({ Title: t, Total: c.Total, Closed: c.Closed, Active: c.Total - c.Closed }));
    console.log(`  High/Crit breakdown: ${results.highCritBreakdown.length}`);
  } catch (e) { results.highCritBreakdown = []; }

  // Severity trend — computed from merged incidents
  results.severityTrend = [];
  for (const m of months6) {
    const mStart = new Date(m.start);
    const mEnd = new Date(m.end);
    const mInc = results.incidents.filter(r => { const d = new Date(r.CreatedTime); return d >= mStart && d < mEnd; });
    const entry = { month: m.label, Informational: 0, Low: 0, Medium: 0, High: 0, Critical: 0, total: mInc.length };
    mInc.forEach(r => { const sev = (r.Severity || '').trim(); if (entry.hasOwnProperty(sev)) entry[sev]++; });
    results.severityTrend.push(entry);
  }
  console.log(`  Severity trend:`, results.severityTrend.map(s => s.month + ':' + s.total));

  // Monthly details — computed from merged incidents
  results.monthlyDetails = [];
  for (const m of months6) {
    const mStart = new Date(m.start);
    const mEnd = new Date(m.end);
    const rows = results.incidents.filter(r => { const d = new Date(r.CreatedTime); return d >= mStart && d < mEnd; });
    const total = rows.length;
    const active = rows.filter(r => (r.Status || '').trim() !== 'Closed').length;
    const resolved = total - active;
    const cls = { TruePositive: 0, FalsePositive: 0, BenignPositive: 0, Undetermined: 0, Unclassified: 0 };
    rows.forEach(r => { const c = classifyValue(r.Classification || r.ClassificationComment); cls[c] = (cls[c] || 0) + 1; });
    const highCrit = rows.filter(r => (r.Severity || '').match(/high|critical/i)).length;
    // Count per workspace
    const ws1Count = rows.filter(r => r._ws === 'primary').length;
    const ws2Count = rows.filter(r => r._ws === 'secondary').length;
    results.monthlyDetails.push({ month: m.label, total, active, resolved, highCrit, classification: cls, ws1Count, ws2Count });
  }
  console.log(`  Monthly details:`, results.monthlyDetails.map(d => d.month + ':' + d.total));

  results.meta = {
    range: '6 months', from: r6m.start.slice(0, 10), to: r6m.end.slice(0, 10),
    fetchedAt: new Date().toISOString(),
    workspaces: { primary: WS1, secondary: WS2 },
    note: 'Incidents merged from both workspaces. Ingestion summed. Heartbeat from secondary only.',
  };
  return results;
}

// ─── Analytics ───────────────────────────────────────────────────────────────
function computeAnalytics(data) {
  const incidents = data.incidents || [];
  const total = incidents.length;
  const active = incidents.filter(r => (r.Status || '').trim() !== 'Closed').length;
  const resolved = total - active;

  // 30-day KPIs
  const inc30d = data.incidents30d || [];
  const total30d = inc30d.length;
  const active30d = inc30d.filter(r => (r.Status || '').trim() !== 'Closed').length;
  const resolved30d = total30d - active30d;
  const sev30d = {};
  inc30d.forEach(r => { const s = (r.Severity||'Unknown').trim(); sev30d[s] = (sev30d[s]||0)+1; });
  const highCrit30d = (sev30d.High || 0) + (sev30d.Critical || 0);
  const mttr30d = inc30d.filter(r => r.ClosedTime && r.CreatedTime)
    .map(r => (new Date(r.ClosedTime) - new Date(r.CreatedTime)) / (1000*60*60)).filter(v => v > 0 && v < 10000);
  const avgMTTR30d = mttr30d.length ? Math.round(mttr30d.reduce((a,b)=>a+b,0)/mttr30d.length*10)/10 : 0;

  const severityCounts = {};
  incidents.forEach(r => { const s = (r.Severity||'Unknown').trim(); severityCounts[s] = (severityCounts[s]||0)+1; });

  const mttrVals = incidents.filter(r => r.ClosedTime && r.CreatedTime)
    .map(r => (new Date(r.ClosedTime) - new Date(r.CreatedTime)) / (1000*60*60)).filter(v => v > 0 && v < 10000);
  const avgMTTR = mttrVals.length ? Math.round(mttrVals.reduce((a,b)=>a+b,0)/mttrVals.length*10)/10 : 0;

  const monthlyMap = {};
  incidents.forEach(r => {
    if (!r.CreatedTime) return;
    const m = r.CreatedTime.slice(0,7);
    if (!monthlyMap[m]) monthlyMap[m] = { total:0, critical:0, high:0, medium:0, low:0, resolved:0 };
    monthlyMap[m].total++;
    const sev = (r.Severity||'').toLowerCase();
    if (sev==='critical') monthlyMap[m].critical++;
    else if (sev==='high') monthlyMap[m].high++;
    else if (sev==='medium') monthlyMap[m].medium++;
    else if (sev==='low') monthlyMap[m].low++;
    if ((r.Status||'').trim() === 'Closed') monthlyMap[m].resolved++;
  });
  const monthlyTrend = Object.entries(monthlyMap).sort((a,b)=>a[0].localeCompare(b[0])).map(([month,c])=>({month,...c}));

  const titleMap = {};
  incidents.forEach(r => { titleMap[r.Title] = (titleMap[r.Title]||0)+1; });
  const topAlerts = Object.entries(titleMap).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([title,count])=>({title,count}));

  const providers = {};
  incidents.forEach(r => { if (r.ProviderName) providers[r.ProviderName] = (providers[r.ProviderName]||0)+1; });

  const dailyVals = (data.dailyIngestion||[]).map(r => parseFloat(r.Ingestion_in_GB)||0);
  const avgDailyGB = dailyVals.length ? Math.round(dailyVals.reduce((a,b)=>a+b,0)/dailyVals.length*1000)/1000 : 0;

  return {
    total, active, resolved, severityCounts,
    total30d, active30d, resolved30d, highCrit30d, avgMTTR30d,
    classification: data.classification || {},
    avgMTTR, monthlyTrend, topAlerts, providers,
    dailyIngestion: (data.dailyIngestion||[]).map(r => ({ date: r.TimeGenerated ? r.TimeGenerated.slice(0,10) : '', gb: Math.round((parseFloat(r.Ingestion_in_GB)||0)*1000)/1000 })),
    ingestionByTable: (data.ingestionByTable||[]).slice(0,15).map(r => ({ table: r.DataType||'', gb: Math.round((parseFloat(r.Ingestion_in_GB)||0)*1000)/1000 })),
    hourlyAvg: data.hourlyAvg || [],
    monthlyIngestion: data.monthlyIngestion || [],
    heartbeat: data.heartbeat || { sending:0, missing:0 },
    topAlertsPrevMonth: (data.topAlerts||[]).map(r => ({ title: r.Title, count: parseInt(r.Count)||0 })),
    highCritBreakdown: (data.highCritBreakdown||[]).map(r => ({ title: r.Title, total: parseInt(r.Total)||0, closed: parseInt(r.Closed)||0, active: parseInt(r.Active)||0 })),
    severityTrend: data.severityTrend || [],
    monthlyDetails: data.monthlyDetails || [],
    avgDailyGB,
    meta: data.meta,
  };
}

// ─── Routes ──────────────────────────────────────────────────────────────────
app.get('/api/xdr/analytics', async (req, res) => {
  try {
    if (!cache.data || Date.now() - cache.timestamp > CACHE_TTL) { cache.data = await fetchAllData(); cache.timestamp = Date.now(); }
    res.json(computeAnalytics(cache.data));
  } catch (e) { console.error('Analytics error:', e.message); res.status(500).json({ error: e.message }); }
});

app.get('/api/xdr/incidents', async (req, res) => {
  try {
    if (!cache.data || Date.now() - cache.timestamp > CACHE_TTL) { cache.data = await fetchAllData(); cache.timestamp = Date.now(); }
    const incidents = (cache.data.incidents||[]).map(r => ({
      id: r.IncidentNumber, title: r.Title, severity: r.Severity, status: r.Status,
      classification: classifyValue(r.Classification||r.ClassificationComment),
      createdTime: r.CreatedTime, closedTime: r.ClosedTime, owner: r.Owner, provider: r.ProviderName,
    }));
    res.json({ incidents, total: incidents.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/xdr/refresh', async (req, res) => {
  try { cache.data = await fetchAllData(); cache.timestamp = Date.now(); res.json({ success: true, incidents: (cache.data.incidents||[]).length }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', cached: !!cache.data, incidents: cache.data ? (cache.data.incidents||[]).length : 0 });
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`🔍 XDR Dashboard running on port ${PORT}`);
  console.log('   Fetching initial Sentinel data (6 months)...');
  fetchAllData().then(d => {
    cache.data = d; cache.timestamp = Date.now();
    console.log(`   ✅ Loaded ${(d.incidents||[]).length} incidents, cache ready`);
  }).catch(e => console.error('   ❌ Initial fetch failed:', e.message));
});
