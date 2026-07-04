const express = require('express');
const cors = require('cors');
const csvParser = require('csv-parser');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const DATA_DIR = path.join(__dirname, '..', 'data');

function loadCSVFile(filePath) {
  return new Promise((resolve) => {
    const rows = [];
    if (!fs.existsSync(filePath)) return resolve([]);
    fs.createReadStream(filePath)
      .pipe(csvParser())
      .on('data', row => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', () => resolve(rows));
  });
}

function loadHosts() {
  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.csv') && !f.toLowerCase().includes('detection'));
  return Promise.all(files.map(f => loadCSVFile(path.join(DATA_DIR, f)))).then(arrs => arrs.flat());
}

function loadDetections() {
  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.csv') && f.toLowerCase().includes('detection'));
  return Promise.all(files.map(f => loadCSVFile(path.join(DATA_DIR, f)))).then(arrs => arrs.flat());
}

function enrichRow(row) {
  const lastSeen = row['Last Seen'] ? new Date(row['Last Seen']) : null;
  const firstSeen = row['First Seen'] ? new Date(row['First Seen']) : null;
  const now = new Date();

  // Determine online status (seen in last 24h)
  const hoursSinceLastSeen = lastSeen ? (now - lastSeen) / (1000 * 60 * 60) : 9999;
  let status = 'Offline';
  if (hoursSinceLastSeen <= 24) status = 'Online';
  else if (hoursSinceLastSeen <= 72) status = 'Stale';

  // Sensor age in days
  const sensorAgeDays = firstSeen ? Math.floor((now - firstSeen) / (1000 * 60 * 60 * 24)) : 0;

  // Parse host groups
  const hostGroups = (row['Host Groups'] || '').split(',').map(s => s.trim()).filter(Boolean);

  // Extract prevention policy name (first line before date)
  const prevPolicy = (row['Prevention Policy'] || '').split('\n')[0].trim();

  return {
    hostname: row['Hostname'] || 'Unknown',
    lastSeen: row['Last Seen'] || '',
    firstSeen: row['First Seen'] || '',
    platform: row['Platform'] || 'Unknown',
    osVersion: row['OS Version'] || 'Unknown',
    type: row['Type'] || 'Unknown',
    localIP: row['Local IP'] || '',
    externalIP: row['External IP'] || '',
    macAddress: row['MAC Address'] || '',
    sensorVersion: row['Sensor Version'] || '',
    hostGroups,
    sensorTags: row['Sensor Tags'] || '',
    lastUser: row['Last Logged In User Account'] || '',
    preventionPolicy: prevPolicy,
    sensorUpdatePolicy: (row['Sensor Update Policy'] || '').split('\n')[0].trim(),
    contentUpdatePolicy: (row['Content Update Policy'] || '').split('\n')[0].trim(),
    hostRetentionPolicy: (row['Host Retention Policy'] || '').split('\n')[0].trim(),
    status,
    hoursSinceLastSeen: Math.round(hoursSinceLastSeen * 10) / 10,
    sensorAgeDays,
  };
}

function computeAnalytics(data) {
  const total = data.length;
  const online = data.filter(d => d.status === 'Online').length;
  const stale = data.filter(d => d.status === 'Stale').length;
  const offline = data.filter(d => d.status === 'Offline').length;

  // Platform breakdown
  const platforms = {};
  data.forEach(d => { platforms[d.platform] = (platforms[d.platform] || 0) + 1; });

  // OS Version breakdown
  const osVersions = {};
  data.forEach(d => { osVersions[d.osVersion] = (osVersions[d.osVersion] || 0) + 1; });

  // Type breakdown (Workstation, Server, etc.)
  const types = {};
  data.forEach(d => { types[d.type] = (types[d.type] || 0) + 1; });

  // Host group breakdown
  const hostGroupCounts = {};
  data.forEach(d => {
    d.hostGroups.forEach(g => { hostGroupCounts[g] = (hostGroupCounts[g] || 0) + 1; });
  });

  // Sensor version breakdown
  const sensorVersions = {};
  data.forEach(d => {
    if (d.sensorVersion) sensorVersions[d.sensorVersion] = (sensorVersions[d.sensorVersion] || 0) + 1;
  });

  // Prevention policy breakdown
  const policies = {};
  data.forEach(d => {
    if (d.preventionPolicy) policies[d.preventionPolicy] = (policies[d.preventionPolicy] || 0) + 1;
  });

  // Onboarding trend (by month of firstSeen)
  const onboardingTrend = {};
  data.forEach(d => {
    if (d.firstSeen) {
      const dt = new Date(d.firstSeen);
      const key = dt.toISOString().slice(0, 7); // YYYY-MM
      onboardingTrend[key] = (onboardingTrend[key] || 0) + 1;
    }
  });
  const onboardingSorted = Object.entries(onboardingTrend)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, count]) => ({ month, count }));

  // Stale endpoints (offline > 7 days)
  const staleEndpoints = data
    .filter(d => d.hoursSinceLastSeen > 168)
    .sort((a, b) => b.hoursSinceLastSeen - a.hoursSinceLastSeen)
    .slice(0, 20)
    .map(d => ({
      hostname: d.hostname,
      lastSeen: d.lastSeen,
      daysSince: Math.round(d.hoursSinceLastSeen / 24),
      type: d.type,
      os: d.osVersion,
    }));

  // Coverage health: online rate
  const coverageRate = total > 0 ? ((online / total) * 100).toFixed(1) : '0.0';

  return {
    total, online, stale, offline,
    platforms, osVersions, types,
    hostGroupCounts, sensorVersions, policies,
    onboardingTrend: onboardingSorted,
    staleEndpoints,
    coverageRate,
  };
}

let cachedData = null;
let cachedDetections = null;

function enrichDetection(row) {
  const detectDate = row['DetectDate_UTC_readable'] ? new Date(row['DetectDate_UTC_readable']) : null;
  const lastUpdate = row['LastUpdate_UTC_readable'] ? new Date(row['LastUpdate_UTC_readable']) : null;
  return {
    detectDate: row['DetectDate_UTC_readable'] || '',
    lastUpdate: row['LastUpdate_UTC_readable'] || '',
    severity: (row['SeverityName'] || 'Unknown').trim(),
    objective: row['Objective'] || '',
    tactic: row['Tactic'] || '',
    technique: row['Technique'] || '',
    name: row['Name'] || '',
    disposition: row['PatternDispositionDescription'] || '',
    status: (row['Status'] || '').trim(),
    resolution: row['Resolution'] || '',
    hostname: row['Hostname'] || '',
    userName: row['UserName'] || '',
    productType: row['ProductType'] || '',
    fileName: row['FileName'] || '',
    falconLink: row['FalconHostLink'] || '',
    month: detectDate ? detectDate.toISOString().slice(0, 7) : '',
  };
}

function computeDetectionAnalytics(detections) {
  const total = detections.length;
  const open = detections.filter(d => d.status !== 'closed').length;
  const closed = detections.filter(d => d.status === 'closed').length;

  const severityCounts = {};
  detections.forEach(d => { severityCounts[d.severity] = (severityCounts[d.severity] || 0) + 1; });

  const tacticCounts = {};
  detections.forEach(d => { if (d.tactic) tacticCounts[d.tactic] = (tacticCounts[d.tactic] || 0) + 1; });

  const techniqueCounts = {};
  detections.forEach(d => { if (d.technique) techniqueCounts[d.technique] = (techniqueCounts[d.technique] || 0) + 1; });

  const nameCounts = {};
  detections.forEach(d => { if (d.name) nameCounts[d.name] = (nameCounts[d.name] || 0) + 1; });

  const dispositionCounts = {};
  detections.forEach(d => { if (d.disposition) dispositionCounts[d.disposition] = (dispositionCounts[d.disposition] || 0) + 1; });

  const hostCounts = {};
  detections.forEach(d => { if (d.hostname) hostCounts[d.hostname] = (hostCounts[d.hostname] || 0) + 1; });
  const topHosts = Object.entries(hostCounts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([h, c]) => ({ hostname: h, count: c }));

  return { total, open, closed, severityCounts, tacticCounts, techniqueCounts, nameCounts, dispositionCounts, topHosts };
}

async function refreshData() {
  const rawHosts = await loadHosts();
  cachedData = rawHosts.map(enrichRow);
  const rawDet = await loadDetections();
  cachedDetections = rawDet.map(enrichDetection);
  console.log(`Loaded ${cachedData.length} endpoints, ${cachedDetections.length} detections`);
}

// API routes
app.get('/api/edr/analytics', async (req, res) => {
  if (!cachedData) await refreshData();
  const hostAnalytics = computeAnalytics(cachedData);
  const detAnalytics = computeDetectionAnalytics(cachedDetections || []);
  res.json({ ...hostAnalytics, detections: detAnalytics });
});

app.get('/api/edr/endpoints', async (req, res) => {
  if (!cachedData) await refreshData();
  res.json({ endpoints: cachedData, total: cachedData.length });
});

app.get('/api/edr/detections', async (req, res) => {
  if (!cachedDetections) await refreshData();
  res.json({ detections: cachedDetections, total: cachedDetections.length });
});

app.post('/api/edr/refresh', async (req, res) => {
  await refreshData();
  res.json({ success: true, endpoints: cachedData.length, detections: cachedDetections.length });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', endpoints: cachedData ? cachedData.length : 0, detections: cachedDetections ? cachedDetections.length : 0 });
});

// Init
refreshData().then(() => {
  const PORT = process.env.PORT || 3002;
  app.listen(PORT, () => {
    console.log(`💻 EDR Dashboard running on port ${PORT}`);
  });
});
