const API='';
let charts=[],analytics=null,allIncidents=[];
const C={cr:'#ef4444',am:'#f59e0b',gn:'#22c55e',bl:'#3b82f6',pu:'#8b5cf6',dm:'#64748b'};
const sopt={responsive:true,maintainAspectRatio:false,layout:{padding:{top:20,bottom:5}},
  plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,weight:'bold',family:'DM Mono'},padding:14,boxWidth:10}}},
  scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},
          y:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}}}};
function neonBar(c){return{backgroundColor:c+'cc',borderColor:c,borderWidth:1,borderRadius:4,hoverBackgroundColor:c}}
function neonLine(c){return{borderColor:c,backgroundColor:c+'15',borderWidth:2.5,pointBackgroundColor:c,pointBorderColor:'#fff',pointRadius:4,tension:.3,fill:true}}
function destroyCharts(){charts.forEach(function(c){try{c.destroy()}catch(e){}});charts=[];}
function mk(id,cfg){var cv=document.getElementById(id);if(!cv)return null;var c=new Chart(cv,cfg);charts.push(c);return c;}
function fmtMonth(m){if(!m)return m;var p=m.split('-');var mn=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return(mn[parseInt(p[1])-1]||p[1])+' '+p[0].slice(2);}

function go(p,b){
  document.querySelectorAll('.pg').forEach(function(x){x.classList.remove('on')});
  document.getElementById('pg-'+p).classList.add('on');
  document.querySelectorAll('.ni').forEach(function(x){x.classList.remove('on')});
  if(b)b.classList.add('on');
  if(p==='dashboard')renderDashboard();
  if(p==='incidents')renderIncidents();
  if(p==='analysis')renderAnalysis();
}
function toggleTheme(){
  var t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
  document.documentElement.setAttribute('data-theme',t);
  document.querySelector('.tbtn').textContent=t==='dark'?'🌙':'☀️';
  var pg=document.querySelector('.pg.on');
  if(pg.id==='pg-dashboard')renderDashboard();
  if(pg.id==='pg-analysis')renderAnalysis();
}
async function refreshData(btn){
  if(btn){btn.disabled=true;btn.textContent='⏳ Loading...';}
  try{
    var r=await Promise.all([fetch(API+'/api/xdr/analytics'),fetch(API+'/api/xdr/incidents')]);
    analytics=await r[0].json();
    var id=await r[1].json();
    allIncidents=id.incidents||[];
    var meta=analytics.meta||{};
    document.getElementById('metaInfo').textContent='Customer: Demo | Incidents (6mo): '+analytics.total+' | Active: '+analytics.active+' | Range: '+(meta.from||'—')+' to '+(meta.to||'—')+' | Workspaces: 2 | Fetched: '+new Date(meta.fetchedAt||'').toLocaleString();
    renderDashboard();
  }catch(e){console.error(e);document.getElementById('metaInfo').textContent='Error: '+e.message;}
  if(btn){btn.disabled=false;btn.textContent='🔄 Refresh';}
}

function renderDashboard(){
  if(!analytics)return;destroyCharts();var a=analytics,el=document.getElementById('pg-dashboard');
  var h='<div class="kg">';
  h+='<div class="kc"><div class="kl">Incidents (30d)</div><div class="kv" style="color:var(--text)">'+(a.total30d||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Active (30d)</div><div class="kv" style="color:var(--red)">'+(a.active30d||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Resolved (30d)</div><div class="kv" style="color:var(--green)">'+(a.resolved30d||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">High/Critical (30d)</div><div class="kv" style="color:var(--amber)">'+(a.highCrit30d||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Avg MTTR (30d hrs)</div><div class="kv" style="color:var(--purple)">'+(a.avgMTTR30d||0)+'</div></div>';
  h+='</div>';
  var cl=a.classification||{};
  h+='<div class="section-title">📋 Classification Summary (6 Months)</div>';
  h+='<div class="kg" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">';
  h+='<div class="kc"><div class="kl">True Positive</div><div class="kv" style="color:var(--red)">'+(cl.TruePositive||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">False Positive</div><div class="kv" style="color:var(--green)">'+(cl.FalsePositive||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Benign</div><div class="kv" style="color:var(--blue)">'+(cl.BenignPositive||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Undetermined</div><div class="kv" style="color:var(--text-dim)">'+(cl.Undetermined||0)+'</div></div>';
  h+='</div>';
  h+='<div class="section-title">📊 Incident Overview</div><div class="dg">';
  h+='<div class="card"><div class="card-t">Severity Distribution (6mo)</div><div class="cc"><canvas id="chSev"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Monthly Incident Trend</div><div class="cc"><canvas id="chTrend"></canvas></div></div></div>';
  h+='<div class="dg"><div class="card"><div class="card-t">Classification Breakdown</div><div class="cc"><canvas id="chClass"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Top Alerts (6 Months)</div><div id="tblTop"></div></div></div>';
  if(a.highCritBreakdown&&a.highCritBreakdown.length){h+='<div class="section-title">🔴 High/Critical Breakdown (6 Months)</div><div class="card"><div id="tblHC"></div></div>';}
  el.innerHTML=h;
  var sc=a.severityCounts||{};
  mk('chSev',{type:'doughnut',data:{labels:['Critical','High','Medium','Low','Info'],datasets:[{data:[sc.Critical||0,sc.High||0,sc.Medium||0,sc.Low||0,sc.Informational||0],backgroundColor:[C.cr+'cc',C.am+'cc',C.bl+'cc',C.gn+'cc',C.dm+'cc'],borderWidth:1}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,family:'DM Mono'},padding:14,boxWidth:10}}}}});
  var mt=a.monthlyTrend||[];
  mk('chTrend',{type:'bar',data:{labels:mt.map(function(m){return fmtMonth(m.month)}),datasets:[{label:'Critical',data:mt.map(function(m){return m.critical}),...neonBar(C.cr)},{label:'High',data:mt.map(function(m){return m.high}),...neonBar(C.am)},{label:'Medium',data:mt.map(function(m){return m.medium}),...neonBar(C.bl)},{label:'Low',data:mt.map(function(m){return m.low}),...neonBar(C.gn)}]},options:sopt});
  mk('chClass',{type:'doughnut',data:{labels:['True Positive','False Positive','Benign','Undetermined'],datasets:[{data:[cl.TruePositive||0,cl.FalsePositive||0,cl.BenignPositive||0,cl.Undetermined||0],backgroundColor:[C.cr+'cc',C.gn+'cc',C.bl+'cc',C.dm+'cc'],borderWidth:1}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#888',font:{size:10,family:'DM Mono'},padding:14,boxWidth:10}}}}});
  var ta=a.topAlertsPrevMonth||[];
  if(ta.length){var th='<table class="dt"><thead><tr><th>Alert Title</th><th>Count</th></tr></thead><tbody>';ta.forEach(function(r){th+='<tr><td style="color:var(--text)">'+r.title+'</td><td>'+r.count+'</td></tr>';});th+='</tbody></table>';document.getElementById('tblTop').innerHTML=th;}
  if(a.highCritBreakdown&&a.highCritBreakdown.length){var th2='<table class="dt"><thead><tr><th>Title</th><th>Active</th><th>Closed</th><th>Total</th></tr></thead><tbody>';a.highCritBreakdown.forEach(function(r){th2+='<tr><td style="color:var(--text)">'+r.title+'</td><td style="color:var(--red)">'+r.active+'</td><td style="color:var(--green)">'+r.closed+'</td><td>'+r.total+'</td></tr>';});th2+='</tbody></table>';document.getElementById('tblHC').innerHTML=th2;}
}

function renderIncidents(){
  if(!allIncidents.length){document.getElementById('pg-incidents').innerHTML='<p style="color:var(--text-dim)">No data</p>';return;}
  var el=document.getElementById('pg-incidents');
  var h='<div style="margin-bottom:16px;display:flex;gap:12px;align-items:center">';
  h+='<input class="search-box" id="incSearch" placeholder="Search title, ID, owner..." oninput="filterInc()">';
  h+='<select id="incSevFilter" class="search-box" style="width:140px" onchange="filterInc()"><option value="">All Severity</option><option value="Critical">Critical</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select>';
  h+='<select id="incStatFilter" class="search-box" style="width:140px" onchange="filterInc()"><option value="">All Status</option><option value="Closed">Closed</option><option value="Active">Active</option></select>';
  h+='<span id="incCount" style="font-size:11px;color:var(--text-dim)"></span>';
  h+='</div><div class="card"><div id="incTable"></div></div>';
  el.innerHTML=h;filterInc();
}
function filterInc(){
  var q=(document.getElementById('incSearch')?.value||'').toLowerCase();
  var sf=document.getElementById('incSevFilter')?.value||'';
  var stf=document.getElementById('incStatFilter')?.value||'';
  var f=allIncidents;
  if(q)f=f.filter(function(e){return(e.id+' '+e.title+' '+e.owner+' '+e.provider).toLowerCase().includes(q)});
  if(sf)f=f.filter(function(e){return e.severity===sf});
  if(stf)f=f.filter(function(e){return e.status===stf});
  document.getElementById('incCount').textContent=f.length+' of '+allIncidents.length;
  var tbl=document.getElementById('incTable');
  var h='<table class="dt"><thead><tr><th>ID</th><th>Title</th><th>Severity</th><th>Status</th><th>Classification</th><th>Created</th><th>Owner</th></tr></thead><tbody>';
  f.slice(0,200).forEach(function(e){
    var sc=e.severity==='Critical'?'badge-critical':e.severity==='High'?'badge-high':e.severity==='Medium'?'badge-medium':'badge-low';
    var stc=e.status==='Closed'?'badge-resolved':'badge-active';
    h+='<tr><td style="font-size:10px;color:var(--text-dim)">'+e.id+'</td><td style="color:var(--text)">'+e.title+'</td><td><span class="badge '+sc+'">'+e.severity+'</span></td><td><span class="badge '+stc+'">'+e.status+'</span></td><td style="font-size:10px">'+e.classification+'</td><td style="font-size:10px">'+new Date(e.createdTime).toLocaleDateString()+'</td><td style="font-size:10px">'+e.owner+'</td></tr>';
  });
  h+='</tbody></table>';tbl.innerHTML=h;
}

function renderAnalysis(){
  if(!analytics)return;destroyCharts();var a=analytics,el=document.getElementById('pg-analysis');
  var h='<div class="section-title">📈 Severity Trend (6 Months)</div><div class="dg">';
  h+='<div class="card"><div class="card-t">Monthly Severity Breakdown</div><div class="cc"><canvas id="chSevTrend"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Severity Table</div><div id="tblSevTrend"></div></div></div>';
  h+='<div class="section-title">💾 Ingestion & Heartbeat</div>';
  h+='<div class="kg" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">';
  h+='<div class="kc"><div class="kl">Avg Daily Ingestion</div><div class="kv" style="color:var(--blue)">'+(a.avgDailyGB||0)+' GB</div></div>';
  h+='<div class="kc"><div class="kl">Hosts (Heartbeat)</div><div class="kv" style="color:var(--text)">'+(a.heartbeat?.noData?'N/A':a.heartbeat?.total||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Sending (7d)</div><div class="kv" style="color:var(--green)">'+(a.heartbeat?.noData?'N/A':a.heartbeat?.sending||0)+'</div></div>';
  h+='<div class="kc"><div class="kl">Missing (>7d)</div><div class="kv" style="color:var(--red)">'+(a.heartbeat?.noData?'N/A':a.heartbeat?.missing||0)+'</div></div></div>';
  h+='<div class="dg"><div class="card"><div class="card-t">Daily Ingestion (GB) — Prev Month</div><div class="cc"><canvas id="chDaily"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Top Ingestion Contributors</div><div class="cc"><canvas id="chByTable"></canvas></div></div></div>';
  h+='<div class="dg"><div class="card"><div class="card-t">Avg Ingestion by Hour (UTC)</div><div class="cc"><canvas id="chHourly"></canvas></div></div>';
  h+='<div class="card"><div class="card-t">Monthly Total Ingestion (6 Months)</div><div class="cc"><canvas id="chMonthlyIng"></canvas></div></div></div>';
  var md=a.monthlyDetails||[];
  if(md.length){
    h+='<div class="section-title">📅 Month-by-Month Breakdown</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:16px">';
    md.forEach(function(m){
      var cls=m.classification||{},tpRate=m.total>0?Math.round((cls.TruePositive||0)/m.total*100):0;
      h+='<div class="card"><div class="card-t" style="font-size:14px">'+m.month+'</div>';
      h+='<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">';
      h+='<div><div style="font-size:10px;color:var(--text-dim);text-transform:uppercase;letter-spacing:.06em">Total</div><div style="font-family:Syne,sans-serif;font-size:22px;font-weight:700;color:var(--text);line-height:1.3">'+m.total+'</div></div>';
      h+='<div><div style="font-size:10px;color:var(--text-dim);text-transform:uppercase;letter-spacing:.06em">Active</div><div style="font-family:Syne,sans-serif;font-size:22px;font-weight:700;color:var(--red);line-height:1.3">'+m.active+'</div></div>';
      h+='<div><div style="font-size:10px;color:var(--text-dim);text-transform:uppercase;letter-spacing:.06em">Resolved</div><div style="font-family:Syne,sans-serif;font-size:22px;font-weight:700;color:var(--green);line-height:1.3">'+m.resolved+'</div></div></div>';
      h+='<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;font-size:11px">';
      h+='<div style="color:var(--text-dim)">High/Crit: <span style="color:var(--amber);font-weight:600">'+m.highCrit+'</span></div>';
      h+='<div style="color:var(--text-dim)">TP Rate: <span style="color:var(--red);font-weight:600">'+tpRate+'%</span></div>';
      h+='<div style="color:var(--text-dim)">TP: '+(cls.TruePositive||0)+' | FP: '+(cls.FalsePositive||0)+'</div>';
      h+='<div style="color:var(--text-dim)">Benign: '+(cls.BenignPositive||0)+' | Undet: '+(cls.Undetermined||0)+'</div></div>';
      if(m.ws1Count!=null){h+='<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:10px;color:var(--text-dim)">Primary: '+(m.ws1Count||0)+' | Secondary: '+(m.ws2Count||0)+'</div>';}
      h+='</div>';
    });
    h+='</div>';
  }
  el.innerHTML=h;
  var st=a.severityTrend||[];
  mk('chSevTrend',{type:'bar',data:{labels:st.map(function(s){return s.month}),datasets:[{label:'Critical',data:st.map(function(s){return s.Critical}),...neonBar(C.cr)},{label:'High',data:st.map(function(s){return s.High}),...neonBar(C.am)},{label:'Medium',data:st.map(function(s){return s.Medium}),...neonBar(C.bl)},{label:'Low',data:st.map(function(s){return s.Low}),...neonBar(C.gn)},{label:'Info',data:st.map(function(s){return s.Informational}),...neonBar(C.dm)}]},options:{...sopt,scales:{...sopt.scales,x:{...sopt.scales.x,stacked:true},y:{...sopt.scales.y,stacked:true}}}});
  if(st.length){var th='<table class="dt"><thead><tr><th>Month</th><th>Crit</th><th>High</th><th>Med</th><th>Low</th><th>Info</th><th>Total</th></tr></thead><tbody>';st.forEach(function(s){th+='<tr><td>'+s.month+'</td><td style="color:var(--red)">'+s.Critical+'</td><td style="color:var(--amber)">'+s.High+'</td><td style="color:var(--blue)">'+s.Medium+'</td><td style="color:var(--green)">'+s.Low+'</td><td>'+s.Informational+'</td><td style="color:var(--text);font-weight:600">'+s.total+'</td></tr>';});th+='</tbody></table>';document.getElementById('tblSevTrend').innerHTML=th;}
  var di=a.dailyIngestion||[];
  mk('chDaily',{type:'bar',data:{labels:di.map(function(d){return d.date.slice(5)}),datasets:[{label:'GB',data:di.map(function(d){return d.gb}),...neonBar(C.bl)}]},options:{...sopt,plugins:{legend:{display:false}}}});
  var bt=a.ingestionByTable||[];
  mk('chByTable',{type:'bar',data:{labels:bt.map(function(b){return b.table}),datasets:[{label:'GB',data:bt.map(function(b){return b.gb}),...neonBar(C.pu)}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',layout:{padding:{top:10,bottom:5}},plugins:{legend:{display:false}},scales:{x:{ticks:{color:'#888',font:{size:10,family:'DM Mono'}},grid:{color:'rgba(128,128,128,.1)'}},y:{ticks:{color:'#888',font:{size:9,family:'DM Mono'},autoSkip:false},grid:{display:false}}}}});
  var ha=a.hourlyAvg||[];
  mk('chHourly',{type:'bar',data:{labels:ha.map(function(x){return x.label}),datasets:[{label:'Avg GB',data:ha.map(function(x){return x.avgGB}),...neonBar(C.gn)}]},options:{...sopt,plugins:{legend:{display:false}}}});
  var mi=a.monthlyIngestion||[];
  mk('chMonthlyIng',{type:'line',data:{labels:mi.map(function(m){return m.month}),datasets:[{label:'Total GB',data:mi.map(function(m){return m.gb}),...neonLine(C.bl)}]},options:sopt});
}

refreshData();
