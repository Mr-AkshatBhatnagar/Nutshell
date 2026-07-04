import React, { useContext, useState, useEffect } from 'react';
import { ThemeContext } from './theme';

const EDR_URL = 'http://localhost:3002';
const XDR_URL = 'http://localhost:3003';

function StatBox({ label, value, color, T }) {
  return (
    <div style={{ flex: 1, minWidth: 70, padding: '10px 0', textAlign: 'center' }}>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || T.text, fontFamily: "'Syne', sans-serif", lineHeight: 1.3 }}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </div>
      <div style={{ fontSize: 10, color: T.textDim, marginTop: 4, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{label}</div>
    </div>
  );
}

function MiniBar({ label, value, max, color, T }) {
  const numVal = typeof value === 'number' ? value : 0;
  const pct = max > 0 ? Math.min((numVal / max) * 100, 100) : 0;
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, fontSize: 10, color: T.textDim, letterSpacing: '0.04em' }}>
        <span>{label}</span>
        <span style={{ color: T.textMid }}>{typeof value === 'number' ? value.toLocaleString() : value}</span>
      </div>
      <div style={{ height: 4, background: T.dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 2, transition: 'width 0.8s ease' }} />
      </div>
    </div>
  );
}

function ProductCard({ product, T }) {
  const [hovered, setHovered] = useState(false);
  const s = product.stats;
  const maxSeverity = Math.max(
    typeof s.criticals === 'number' ? s.criticals : 0, typeof s.highs === 'number' ? s.highs : 0,
    typeof s.mediums === 'number' ? s.mediums : 0, typeof s.lows === 'number' ? s.lows : 0
  );

  return (
    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onClick={() => { if (product.url) window.open(product.url, '_blank'); }}
      style={{
        flex: '1 1 340px', maxWidth: 480, background: T.surface,
        border: `1px solid ${hovered ? product.color + '40' : T.border}`, borderRadius: 12,
        cursor: 'pointer', transition: 'all 0.3s ease',
        transform: hovered ? 'translateY(-4px)' : 'none',
        boxShadow: hovered ? `0 12px 40px ${product.color}15, 0 4px 12px rgba(0,0,0,0.1)` : T.shadow || 'none',
        overflow: 'hidden',
      }}>
      <div style={{ height: 3, background: `linear-gradient(90deg, ${product.color}, ${product.color}88)` }} />
      <div style={{ padding: '24px 24px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span style={{ fontSize: 22 }}>{product.icon}</span>
              <span style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: '-0.02em', lineHeight: 1.3 }}>{product.name}</span>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: product.online ? T.green : T.red, boxShadow: product.online ? `0 0 6px ${T.green}80` : `0 0 6px ${T.red}80`, display: 'inline-block', marginLeft: 2 }} title={product.online ? 'Online' : 'Offline'} />
            </div>
            <div style={{ fontSize: 11, color: T.textDim, letterSpacing: '0.02em', maxWidth: 260 }}>{product.subtitle}</div>
          </div>
          <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: product.color, background: product.color + '12', padding: '4px 10px', borderRadius: 20, border: `1px solid ${product.color}25` }}>{product.appName}</div>
        </div>
        <div style={{ fontSize: 11, color: T.textMid, lineHeight: 1.6, marginBottom: 20, letterSpacing: '0.01em' }}>{product.description}</div>
        <div style={{ display: 'flex', background: T.surfaceAlt, borderRadius: 8, border: `1px solid ${T.border}`, marginBottom: 20, overflow: 'hidden' }}>
          <StatBox label={product.edrMode ? "Endpoints" : "Active"} value={s.totalActive} color={product.color} T={T} />
          <div style={{ width: 1, background: T.border }} />
          <StatBox label={product.edrMode ? "Online" : "Resolved (30d)"} value={s.fixedLast30} color={T.green} T={T} />
          <div style={{ width: 1, background: T.border }} />
          <StatBox label={product.edrMode ? "Detections" : "Total (30d)"} value={s.newLast30} color={T.amber} T={T} />
        </div>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: T.textMid, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>
            {product.edrMode ? 'Endpoint Status' : 'Severity Breakdown'}
          </div>
          {product.edrMode ? (<>
            <MiniBar label="Online" value={typeof s.mediums === 'number' ? s.mediums : 0} max={typeof s.totalActive === 'number' ? s.totalActive : 1} color={T.green} T={T} />
            <MiniBar label="Offline" value={typeof s.highs === 'number' ? s.highs : 0} max={typeof s.totalActive === 'number' ? s.totalActive : 1} color={T.red} T={T} />
            <MiniBar label="Open Detections" value={typeof s.criticals === 'number' ? s.criticals : 0} max={typeof s.newLast30 === 'number' ? Math.max(s.newLast30, 1) : 1} color={T.amber} T={T} />
          </>) : (<>
            <MiniBar label="Critical" value={s.criticals} max={maxSeverity} color={T.red} T={T} />
            <MiniBar label="High" value={s.highs} max={maxSeverity} color={T.amber} T={T} />
            <MiniBar label="Medium" value={s.mediums} max={maxSeverity} color={T.blue} T={T} />
            <MiniBar label="Low" value={s.lows} max={maxSeverity} color={T.green} T={T} />
          </>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 10, color: T.textDim }}>{product.edrMode ? 'Online Rate' : 'Coverage'}: <span style={{ color: T.green, fontWeight: 600 }}>{s.scanCoverage}</span></div>
          <div style={{ fontSize: 11, color: product.color, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, letterSpacing: '0.02em' }}>
            Open Dashboard <span style={{ fontSize: 14, transition: 'transform 0.2s', transform: hovered ? 'translateX(3px)' : 'none' }}>→</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Portal({ customer, darkMode, onToggleDark }) {
  const T = useContext(ThemeContext);
  const [edrCard, setEdrCard] = useState(null);
  const [xdrCard, setXdrCard] = useState(null);
  const [edrOnline, setEdrOnline] = useState(false);
  const [xdrOnline, setXdrOnline] = useState(false);

  useEffect(() => {
    fetch(`${XDR_URL}/api/xdr/analytics`)
      .then(r => { if (!r.ok) throw new Error('offline'); return r.json(); })
      .then(data => {
        const sc = data.severityCounts || {};
        setXdrCard({ id: 'xdr', name: 'XDR', subtitle: 'Extended Detection & Response', appName: 'Sentinel', color: '#3b82f6', icon: '🔍', url: XDR_URL,
          stats: { totalActive: data.active30d || 0, criticals: sc.Critical || 0, highs: sc.High || 0, mediums: sc.Medium || 0, lows: sc.Low || 0, fixedLast30: data.resolved30d || 0, newLast30: data.total30d || 0, scanCoverage: (data.avgMTTR30d || 0) + 'h MTTR' },
          description: 'Unified threat detection across endpoints, network, cloud, and email with automated investigation and response.',
        });
        setXdrOnline(true);
      }).catch(() => {
        setXdrCard({ id: 'xdr', name: 'XDR', subtitle: 'Extended Detection & Response', appName: 'Sentinel', color: '#3b82f6', icon: '🔍', url: XDR_URL,
          stats: { totalActive: '—', criticals: '—', highs: '—', mediums: '—', lows: '—', fixedLast30: '—', newLast30: '—', scanCoverage: '—' },
          description: 'Unified threat detection across endpoints, network, cloud, and email with automated investigation and response.',
        }); setXdrOnline(false);
      });

    fetch(`${EDR_URL}/api/edr/analytics`)
      .then(r => { if (!r.ok) throw new Error('offline'); return r.json(); })
      .then(data => {
        const det = data.detections || {};
        setEdrCard({ id: 'edr', name: 'EDR', subtitle: 'Endpoint Detection & Response', appName: 'CrowdStrike', color: '#22c55e', icon: '💻', url: EDR_URL,
          stats: { totalActive: data.total || 0, criticals: det.open || 0, highs: data.offline || 0, mediums: data.online || 0, lows: det.closed || 0, fixedLast30: data.online || 0, newLast30: det.total || 0, scanCoverage: (data.coverageRate || '0') + '%' },
          description: 'Real-time endpoint monitoring, sensor health tracking, and coverage analysis across all managed devices.',
          edrMode: true,
        }); setEdrOnline(true);
      }).catch(() => {
        setEdrCard({ id: 'edr', name: 'EDR', subtitle: 'Endpoint Detection & Response', appName: 'CrowdStrike', color: '#22c55e', icon: '💻', url: EDR_URL,
          stats: { totalActive: '—', criticals: '—', highs: '—', mediums: '—', lows: '—', fixedLast30: '—', newLast30: '—', scanCoverage: '—' },
          description: 'Real-time endpoint monitoring, sensor health tracking, and coverage analysis across all managed devices.', edrMode: true,
        }); setEdrOnline(false);
      });
  }, []);

  const PRODUCTS = [
    ...(xdrCard ? [{ ...xdrCard, online: xdrOnline }] : []),
    ...(edrCard ? [{ ...edrCard, online: edrOnline }] : []),
  ];

  return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: T.topBar, borderBottom: `1px solid ${T.topBorder}`, padding: '0 32px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 13, fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', color: T.red }}>SENTINEL</div>
          <div style={{ width: 1, height: 20, background: T.border }} />
          <div style={{ fontSize: 12, color: T.textMid, letterSpacing: '0.04em' }}>Security Portal</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={onToggleDark} style={{ background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: 6, padding: '6px 10px', cursor: 'pointer', fontSize: 14, color: T.textMid, display: 'flex', alignItems: 'center' }} title="Toggle theme">{darkMode ? '☀️' : '🌙'}</button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 30, height: 30, borderRadius: '50%', background: `linear-gradient(135deg, ${T.red}, ${T.amber})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', fontFamily: "'Syne', sans-serif" }}>{customer[0]}</div>
            <div><div style={{ fontSize: 12, color: T.text, fontWeight: 500 }}>{customer}</div><div style={{ fontSize: 10, color: T.textDim }}>Customer</div></div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, padding: '48px 32px', maxWidth: 1400, margin: '0 auto', width: '100%' }}>
        <div style={{ marginBottom: 48 }}>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 32, fontWeight: 800, color: T.text, letterSpacing: '-0.02em', marginBottom: 8, lineHeight: 1.3 }}>Security Portal — {customer}</div>
          <div style={{ fontSize: 13, color: T.textDim, letterSpacing: '0.02em' }}>Select a security module to access your dashboard</div>
        </div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center' }}>
          {PRODUCTS.map((p) => (<ProductCard key={p.id} product={p} T={T} />))}
        </div>
        <div style={{ textAlign: 'center', marginTop: 64, paddingTop: 24, borderTop: `1px solid ${T.border}`, fontSize: 11, color: T.textDim, letterSpacing: '0.03em' }}>Security Portal v1.0</div>
      </div>
    </div>
  );
}
