const API = '';
let charts = [];
let allEndpoints = [];
let allDetections = [];
let analytics = null;

const C = { cr:'#ef4444', am:'#f59e0b', gn:'#22c55e', bl:'#3b82f6', pu:'#8b5cf6', dm:'#64748b' };
const sopt = {responsive:true,maintainAspectRatio:false,layout:{padding:{top:20,bottom:5}},
  plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,weight:'bold',family:'DM Mono'},padding:14,boxWidth:10}}},
  scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},
          y:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}}}};

function neonBar(color){return{backgroundColor:color+'cc',borderColor:color,borderWidth:1,borderRadius:4,hoverBackgroundColor:color}}
function neonLine(color){return{borderColor:color,backgroundColor:color+'15',borderWidth:2.5,pointBackgroundColor:color,pointBorderColor:'#fff',pointRadius:4,tension:.3,fill:true}}

function destroyCharts(){charts.forEach(c=>{try{c.destroy()}catch(e){}});charts=[];}
function mk(id,cfg){const cv=document.getElementById(id);if(!cv)return null;const c=new Chart(cv,cfg);charts.push(c);return c;}

function fmtMonth(m){if(!m)return m;const[y,mo]=m.split('-');const mn=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return(mn[parseInt(mo)-1]||mo)+' '+y.slice(2);}

function go(p,b){
  document.querySelectorAll('.pg').forEach(x=>x.classList.remove('on'));
  document.getElementById('pg-'+p).classList.add('on');
  document.querySelectorAll('.ni').forEach(x=>x.classList.remove('on'));
  if(b)b.classList.add('on');
  if(p==='dashboard')renderDashboard();
  if(p==='endpoints')renderEndpoints();
  if(p==='detections')renderDetections();
  if(p==='policies')renderPolicies();
}

function toggleTheme(){
  const t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
  document.documentElement.setAttribute('data-theme',t);
  document.querySelector('.tbtn').textContent=t==='dark'?'🌙':'☀️';
  const pg=document.querySelector('.pg.on');
  if(pg.id==='pg-dashboard')renderDashboard();
}

async function refreshData(btn){
  if(btn){btn.disabled=true;btn.textContent='⏳ Loading...';}
  try{
    const[aRes,eRes,dRes]=await Promise.all([fetch(API+'/api/edr/analytics'),fetch(API+'/api/edr/endpoints'),fetch(API+'/api/edr/detections')]);
    analytics=await aRes.json();
    const ed=await eRes.json();
    allEndpoints=ed.endpoints||[];
    const dd=await dRes.json();
    allDetections=dd.detections||[];
    document.getElementById('metaInfo').textContent='Customer: Demo | Endpoints: '+analytics.total+' | Detections: '+(analytics.detections?.total||0)+' | Updated: '+new Date().toLocaleString();
    renderDashboard();
  }catch(e){console.error(e);document.getElementById('metaInfo').textContent='Error loading data';}
  if(btn){btn.disabled=false;btn.textContent='🔄 Refresh';}
}

function renderDashboard(){
  if(!analytics)return;
  destroyCharts();
  const a=analytics;
  const el=document.getElementById('pg-dashboard');

  let h='<div class="kg">';
  h+='<div class="kc"><div class="kl">Total Endpoints</div><div class="kv" style="color:var(--text)">'+a.total+'</div></div>';
  h+='<div class="kc"><div class="kl">Online (24h)</div><div class="kv" style="color:var(--green)">'+a.online+'</div></div>';
  h+='<div class="kc"><div class="kl">Stale (24-72h)</div><div class="kv" style="color:var(--amber)">'+a.stale+'</div></div>';
  h+='<div class="kc"><div class="kl">Offline (>72h)</div><div class="kv" style="color:var(--red)">'+a.offline+'</div></div>';
  h+='<div class="kc"><div class="kl">Coverage Rate</div><div class="kv" style="color:var(--blue)">'+a.coverageRate+'%</div></div>';
  h+='</div>';

  // Detection KPIs
  const det=a.detections||{};
  if(det.total>0){
    h+='<div class="kg" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">';
    h+='<div class="kc"><div class="kl">Total Detections</div><div class="kv" style="color:var(--red)">'+(det.total||0)+'</div></div>';
    h+='<div class="kc"><div class="kl">Open</div><div class="kv" style="color:var(--amber)">'+(det.open||0)+'</div></div>';
    h+='<div class="kc"><div class="kl">Closed</div><div class="kv" style="color:var(--green)">'+(det.closed||0)+'</div></div>';
    h+='</div>';
  }

  h+='<div class="section-title">📊 Endpoint Overview</div>';
  h+='<div class="dg">';
  h+='<div class="card"><div class="card-t">Endpoint Status Distribution</div><div class="cc"><canvas id="chStatus"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Platform Breakdown</div><div class="cc"><canvas id="chPlatform"></canvas></div></div>';
  h+='</div>';

  h+='<div class="dg">';
  h+='<div class="card"><div class="card-t">Endpoint Type Distribution</div><div class="cc"><canvas id="chType"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Host Group Distribution</div><div class="cc"><canvas id="chGroups"></canvas></div></div>';
  h+='</div>';

  h+='<div class="dg">';
  h+='<div class="card"><div class="card-t">Sensor Onboarding Trend</div><div class="cc"><canvas id="chOnboard"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Sensor Version Distribution</div><div class="cc"><canvas id="chSensor"></canvas></div></div>';
  h+='</div>';

  if(a.staleEndpoints&&a.staleEndpoints.length){
    h+='<div class="section-title">⚠️ Stale Endpoints (Offline >7 days)</div>';
    h+='<div class="card"><div id="tblStale"></div></div>';
  }

  // Detection charts
  if(det.total>0){
    h+='<div class="section-title">🚨 Detection Analytics</div>';
    h+='<div class="dg">';
    h+='<div class="card"><div class="card-t">Detection Severity</div><div class="cc"><canvas id="chDetSev"></canvas></div></div>';
    h+='<div class="card"><div class="card-t">Tactics & Techniques</div><div class="cc"><canvas id="chDetTactic"></canvas></div></div>';
    h+='</div>';
    h+='<div class="dg">';
    h+='<div class="card"><div class="card-t">Detection Names</div><div id="tblDetNames"></div></div>';
    h+='<div class="card"><div class="card-t">Top Hosts by Detections</div><div id="tblDetHosts"></div></div>';
    h+='</div>';
  }

  el.innerHTML=h;

  // Status donut
  mk('chStatus',{type:'doughnut',data:{labels:['Online','Stale','Offline'],datasets:[{data:[a.online,a.stale,a.offline],backgroundColor:[C.gn+'cc',C.am+'cc',C.cr+'cc'],borderColor:[C.gn,C.am,C.cr],borderWidth:1}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,family:'DM Mono'},padding:14,boxWidth:10}}}}});

  // Platform
  const pLabels=Object.keys(a.platforms),pData=Object.values(a.platforms);
  mk('chPlatform',{type:'bar',data:{labels:pLabels,datasets:[{label:'Endpoints',data:pData,...neonBar(C.bl)}]},options:sopt});

  // Type
  const tLabels=Object.keys(a.types),tData=Object.values(a.types);
  mk('chType',{type:'bar',data:{labels:tLabels,datasets:[{label:'Count',data:tData,...neonBar(C.pu)}]},options:sopt});

  // Host groups (horizontal bar)
  const gEntries=Object.entries(a.hostGroupCounts).sort((a,b)=>b[1]-a[1]).slice(0,10);
  mk('chGroups',{type:'bar',data:{labels:gEntries.map(e=>e[0]),datasets:[{label:'Endpoints',data:gEntries.map(e=>e[1]),...neonBar(C.am)}]},
    options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',layout:{padding:{top:10,bottom:5}},
      plugins:{legend:{display:false}},
      scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},
              y:{ticks:{color:'#888',font:{size:10,family:'DM Mono'},autoSkip:false},grid:{display:false}}}}});

  // Onboarding trend
  mk('chOnboard',{type:'line',data:{labels:a.onboardingTrend.map(t=>fmtMonth(t.month)),datasets:[{label:'New Endpoints',data:a.onboardingTrend.map(t=>t.count),...neonLine(C.gn)}]},options:sopt});

  // Sensor versions (horizontal bar)
  const svEntries=Object.entries(a.sensorVersions).sort((a,b)=>b[1]-a[1]).slice(0,8);
  mk('chSensor',{type:'bar',data:{labels:svEntries.map(e=>e[0]),datasets:[{label:'Count',data:svEntries.map(e=>e[1]),...neonBar(C.dm)}]},
    options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',layout:{padding:{top:10,bottom:5}},
      plugins:{legend:{display:false}},
      scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},
              y:{ticks:{color:'#888',font:{size:10,family:'DM Mono'},autoSkip:false},grid:{display:false}}}}});

  // Stale table
  if(a.staleEndpoints&&a.staleEndpoints.length){
    const tbl=document.getElementById('tblStale');
    let th='<table class="dt"><thead><tr><th>Hostname</th><th>Last Seen</th><th>Days Offline</th><th>Type</th><th>OS</th></tr></thead><tbody>';
    a.staleEndpoints.forEach(s=>{
      th+='<tr><td>'+s.hostname+'</td><td>'+new Date(s.lastSeen).toLocaleDateString()+'</td><td style="color:var(--red);font-weight:600">'+s.daysSince+'</td><td>'+s.type+'</td><td>'+s.os+'</td></tr>';
    });
    th+='</tbody></table>';
    tbl.innerHTML=th;
  }

  // Detection charts
  if(det.total>0){
    // Severity donut
    const ds=det.severityCounts||{};
    const dsLabels=Object.keys(ds),dsData=Object.values(ds);
    const dsColors=dsLabels.map(l=>{const lc=l.toLowerCase();if(lc==='critical')return C.cr+'cc';if(lc==='high')return C.am+'cc';if(lc==='medium')return C.bl+'cc';return C.gn+'cc';});
    mk('chDetSev',{type:'doughnut',data:{labels:dsLabels,datasets:[{data:dsData,backgroundColor:dsColors,borderWidth:1}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,family:'DM Mono'},padding:14,boxWidth:10}}}}});

    // Tactics bar
    const tc=det.tacticCounts||{};
    const techc=det.techniqueCounts||{};
    const allTT=[...Object.entries(tc).map(([k,v])=>({label:k+' (Tactic)',count:v})),...Object.entries(techc).map(([k,v])=>({label:k+' (Technique)',count:v}))].sort((a,b)=>b.count-a.count);
    mk('chDetTactic',{type:'bar',data:{labels:allTT.map(t=>t.label),datasets:[{label:'Count',data:allTT.map(t=>t.count),...neonBar(C.pu)}]},
      options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',layout:{padding:{top:10,bottom:5}},
        plugins:{legend:{display:false}},
        scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},
                y:{ticks:{color:'#888',font:{size:10,family:'DM Mono'},autoSkip:false},grid:{display:false}}}}});

    // Detection names table
    const nc=det.nameCounts||{};
    const ncEntries=Object.entries(nc).sort((a,b)=>b[1]-a[1]);
    if(ncEntries.length){
      let nh='<table class="dt"><thead><tr><th>Detection Name</th><th>Count</th></tr></thead><tbody>';
      ncEntries.forEach(([n,c])=>{nh+='<tr><td style="color:var(--text)">'+n+'</td><td>'+c+'</td></tr>';});
      nh+='</tbody></table>';
      document.getElementById('tblDetNames').innerHTML=nh;
    }

    // Top hosts table
    const th2=det.topHosts||[];
    if(th2.length){
      let hh='<table class="dt"><thead><tr><th>Hostname</th><th>Detections</th></tr></thead><tbody>';
      th2.forEach(r=>{hh+='<tr><td style="color:var(--text)">'+r.hostname+'</td><td style="color:var(--red);font-weight:600">'+r.count+'</td></tr>';});
      hh+='</tbody></table>';
      document.getElementById('tblDetHosts').innerHTML=hh;
    }
  }
}

function renderEndpoints(){
  if(!allEndpoints.length){document.getElementById('pg-endpoints').innerHTML='<p style="color:var(--text-dim)">No data</p>';return;}
  const el=document.getElementById('pg-endpoints');
  let h='<div style="margin-bottom:16px;display:flex;gap:12px;align-items:center">';
  h+='<input class="search-box" id="epSearch" placeholder="Search hostname, IP, OS..." oninput="filterEndpoints()">';
  h+='<select id="epStatusFilter" class="search-box" style="width:140px" onchange="filterEndpoints()"><option value="">All Status</option><option value="Online">Online</option><option value="Stale">Stale</option><option value="Offline">Offline</option></select>';
  h+='<span id="epCount" style="font-size:11px;color:var(--text-dim)"></span>';
  h+='</div>';
  h+='<div class="card"><div id="epTable"></div></div>';
  el.innerHTML=h;
  filterEndpoints();
}

function filterEndpoints(){
  const q=(document.getElementById('epSearch')?.value||'').toLowerCase();
  const sf=document.getElementById('epStatusFilter')?.value||'';
  let filtered=allEndpoints;
  if(q)filtered=filtered.filter(e=>(e.hostname+' '+e.localIP+' '+e.externalIP+' '+e.osVersion+' '+e.lastUser+' '+e.sensorVersion).toLowerCase().includes(q));
  if(sf)filtered=filtered.filter(e=>e.status===sf);
  document.getElementById('epCount').textContent=filtered.length+' of '+allEndpoints.length+' endpoints';

  const tbl=document.getElementById('epTable');
  let h='<table class="dt"><thead><tr><th>Hostname</th><th>Status</th><th>Platform</th><th>OS</th><th>Type</th><th>Sensor</th><th>Host Groups</th><th>Last Seen</th><th>Last User</th></tr></thead><tbody>';
  filtered.slice(0,200).forEach(e=>{
    const bc=e.status==='Online'?'badge-online':e.status==='Stale'?'badge-stale':'badge-offline';
    h+='<tr>';
    h+='<td style="color:var(--text);font-weight:500">'+e.hostname+'</td>';
    h+='<td><span class="badge '+bc+'">'+e.status+'</span></td>';
    h+='<td>'+e.platform+'</td>';
    h+='<td>'+e.osVersion+'</td>';
    h+='<td>'+e.type+'</td>';
    h+='<td style="font-size:10px">'+e.sensorVersion+'</td>';
    h+='<td style="font-size:10px">'+e.hostGroups.join(', ')+'</td>';
    h+='<td style="font-size:10px">'+new Date(e.lastSeen).toLocaleString()+'</td>';
    h+='<td style="font-size:10px">'+e.lastUser+'</td>';
    h+='</tr>';
  });
  if(filtered.length>200)h+='<tr><td colspan="9" style="text-align:center;color:var(--text-dim)">Showing 200 of '+filtered.length+'</td></tr>';
  h+='</tbody></table>';
  tbl.innerHTML=h;
}

function renderPolicies(){
  if(!analytics)return;
  const el=document.getElementById('pg-policies');
  const a=analytics;

  let h='<div class="section-title">🛡️ Prevention Policies</div>';
  h+='<div class="card"><div id="policyTable"></div></div>';

  h+='<div class="section-title" style="margin-top:24px">📊 Policy Coverage</div>';
  h+='<div class="dg">';
  h+='<div class="card"><div class="card-t">Prevention Policy Distribution</div><div class="cc"><canvas id="chPolicy"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">OS Version Coverage</div><div class="cc"><canvas id="chOS"></canvas></div></div>';
  h+='</div>';
  el.innerHTML=h;

  // Policy table
  const pEntries=Object.entries(a.policies).sort((a,b)=>b[1]-a[1]);
  const ptbl=document.getElementById('policyTable');
  let th='<table class="dt"><thead><tr><th>Prevention Policy</th><th>Endpoints</th><th>Coverage</th></tr></thead><tbody>';
  pEntries.forEach(([name,count])=>{
    const pct=((count/a.total)*100).toFixed(1);
    th+='<tr><td style="color:var(--text)">'+name+'</td><td>'+count+'</td><td>'+pct+'%</td></tr>';
  });
  th+='</tbody></table>';
  ptbl.innerHTML=th;

  destroyCharts();
  mk('chPolicy',{type:'doughnut',data:{labels:pEntries.map(e=>e[0]),datasets:[{data:pEntries.map(e=>e[1]),
    backgroundColor:[C.gn+'cc',C.bl+'cc',C.am+'cc',C.pu+'cc',C.cr+'cc',C.dm+'cc'],borderWidth:1}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,family:'DM Mono'},padding:14,boxWidth:10}}}}});

  const osEntries=Object.entries(a.osVersions).sort((a,b)=>b[1]-a[1]).slice(0,8);
  mk('chOS',{type:'bar',data:{labels:osEntries.map(e=>e[0]),datasets:[{label:'Endpoints',data:osEntries.map(e=>e[1]),...neonBar(C.bl)}]},options:sopt});
}

function renderDetections(){
  if(!allDetections.length){document.getElementById('pg-detections').innerHTML='<p style="color:var(--text-dim)">No detections data</p>';return;}
  const el=document.getElementById('pg-detections');
  let h='<div style="margin-bottom:16px;display:flex;gap:12px;align-items:center">';
  h+='<input class="search-box" id="detSearch" placeholder="Search hostname, name, tactic..." oninput="filterDet()">';
  h+='<select id="detSevFilter" class="search-box" style="width:140px" onchange="filterDet()"><option value="">All Severity</option><option value="Critical">Critical</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select>';
  h+='<select id="detStatFilter" class="search-box" style="width:140px" onchange="filterDet()"><option value="">All Status</option><option value="in_progress">In Progress</option><option value="closed">Closed</option></select>';
  h+='<span id="detCount" style="font-size:11px;color:var(--text-dim)"></span>';
  h+='</div><div class="card"><div id="detTable"></div></div>';
  el.innerHTML=h;
  filterDet();
}
function filterDet(){
  const q=(document.getElementById('detSearch')?.value||'').toLowerCase();
  const sf=document.getElementById('detSevFilter')?.value||'';
  const stf=document.getElementById('detStatFilter')?.value||'';
  let f=allDetections;
  if(q)f=f.filter(e=>(e.hostname+' '+e.name+' '+e.tactic+' '+e.technique+' '+e.fileName+' '+e.userName).toLowerCase().includes(q));
  if(sf)f=f.filter(e=>e.severity===sf);
  if(stf)f=f.filter(e=>e.status===stf);
  document.getElementById('detCount').textContent=f.length+' of '+allDetections.length+' detections';
  const tbl=document.getElementById('detTable');
  let h='<table class="dt"><thead><tr><th>Date</th><th>Severity</th><th>Name</th><th>Tactic</th><th>Technique</th><th>Hostname</th><th>File</th><th>Status</th><th>Disposition</th></tr></thead><tbody>';
  f.slice(0,200).forEach(e=>{
    const sc=e.severity==='Critical'?'badge-critical':e.severity==='High'?'badge-high':e.severity==='Medium'?'badge-medium':'badge-low';
    const stc=e.status==='closed'?'badge-online':'badge-offline';
    h+='<tr>';
    h+='<td style="font-size:10px">'+new Date(e.detectDate).toLocaleString()+'</td>';
    h+='<td><span class="badge '+sc+'">'+e.severity+'</span></td>';
    h+='<td style="color:var(--text)">'+e.name+'</td>';
    h+='<td style="font-size:10px">'+e.tactic+'</td>';
    h+='<td style="font-size:10px">'+e.technique+'</td>';
    h+='<td style="font-size:10px">'+e.hostname+'</td>';
    h+='<td style="font-size:10px;color:var(--text-dim)">'+e.fileName+'</td>';
    h+='<td><span class="badge '+stc+'">'+(e.status==='closed'?'Closed':'Open')+'</span></td>';
    h+='<td style="font-size:10px">'+e.disposition+'</td>';
    h+='</tr>';
  });
  h+='</tbody></table>';
  tbl.innerHTML=h;
}

// Init
refreshData();
