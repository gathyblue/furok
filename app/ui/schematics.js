(() => {
  function t(theme, light, dark) { return theme === 'light' ? light : dark; }

  /* ── Component renderers ───────────────────────────── */
  function box(x, y, w, h, num, title, subtitle, theme) {
    const fill = t(theme, '#fafafa', '#1c1c1c');
    const stroke = t(theme, '#666', '#999');
    const tc = t(theme, '#111', '#f2f2f2');
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    return [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<circle cx="${x-5}" cy="${y-5}" r="11" fill="${badge}" stroke="none"/>`,
      `<text x="${x-5}" y="${y-5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${badgeC}">${num}</text>`,
      title ? `<text x="${x+w/2}" y="${y+h/2-2}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="${tc}">${title}</text>` : '',
      subtitle ? `<text x="${x+w/2}" y="${y+h/2+11}" text-anchor="middle" font-size="8" fill="#888">${subtitle}</text>` : ''
    ].filter(Boolean).join('\n');
  }

  function diamond(cx, cy, w, h, num, title, subtitle, theme) {
    const fill = t(theme, '#fafafa', '#1c1c1c');
    const stroke = t(theme, '#666', '#999');
    const tc = t(theme, '#111', '#f2f2f2');
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    const pts = `${cx},${cy-h/2} ${cx+w/2},${cy} ${cx},${cy+h/2} ${cx-w/2},${cy}`;
    return [
      `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<circle cx="${cx-w/2-5}" cy="${cy-h/2-5}" r="11" fill="${badge}" stroke="none"/>`,
      `<text x="${cx-w/2-5}" y="${cy-h/2-5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${badgeC}">${num}</text>`,
      title ? `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="${tc}">${title}</text>` : '',
      subtitle ? `` : ''
    ].filter(Boolean).join('\n');
  }

  function pump(x, y, r, num, label, theme) {
    const fill = t(theme, '#fafafa', '#1c1c1c');
    const stroke = t(theme, '#666', '#999');
    const tc = t(theme, '#111', '#f2f2f2');
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    return [
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<circle cx="${x-r-5}" cy="${y-r-5}" r="11" fill="${badge}" stroke="none"/>`,
      `<text x="${x-r-5}" y="${y-r-5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${badgeC}">${num}</text>`,
      `<text x="${x}" y="${y+1}" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" fill="${tc}">${label||'P'}</text>`
    ].join('\n');
  }

  function manifold(x, y, w, h, num, label, circuits, theme) {
    const fill = t(theme, '#fafafa', '#1c1c1c');
    const stroke = t(theme, '#666', '#999');
    const tc = t(theme, '#111', '#f2f2f2');
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    const nc = Math.min(circuits||3, 6);
    const branches = Array.from({length: nc}, (_, i) => {
      const bx = x + w/nc * (i + 0.5);
      return `<line x1="${bx}" y1="${y}" x2="${bx}" y2="${y-18}" stroke="${stroke}" stroke-width="1"/><circle cx="${bx}" cy="${y-21}" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width=".8"/>`;
    }).join('');
    return [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<circle cx="${x-5}" cy="${y-5}" r="11" fill="${badge}" stroke="none"/>`,
      `<text x="${x-5}" y="${y-5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${badgeC}">${num}</text>`,
      `<text x="${x+w/2}" y="${y+h/2}" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" fill="${tc}">${label||'OSZTÓ-GYŰJTŐ'}</text>`,
      branches
    ].join('\n');
  }

  function emitter(x, y, w, h, num, label, theme) {
    const fill = t(theme, '#f0f0f0', '#262626');
    const stroke = t(theme, '#999', '#aaa');
    const tc = t(theme, '#111', '#f2f2f2');
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    return [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1" stroke-dasharray="4 3"/>`,
      `<circle cx="${x-5}" cy="${y-5}" r="11" fill="${badge}" stroke="none"/>`,
      `<text x="${x-5}" y="${y-5}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${badgeC}">${num}</text>`,
      `<text x="${x+w/2}" y="${y+h/2}" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" fill="${tc}">${label||''}</text>`
    ].join('\n');
  }

  /* ── Pipe helpers ──────────────────────────────────── */
  function pipe(x1, y1, x2, y2, dashed) {
    const s = dashed ? '#999' : '#777';
    const d = dashed ? '6 4' : 'none';
    const w = dashed ? 1.2 : 2;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${w}" stroke-dasharray="${d}"/>`;
  }

  function elbow(pts, dashed) {
    const s = dashed ? '#999' : '#777';
    const d = dashed ? '6 4' : 'none';
    const w = dashed ? 1.2 : 2;
    const path = pts.map((p,i)=> `${i===0?'M':'L'}${p[0]},${p[1]}`).join(' ');
    return `<path d="${path}" fill="none" stroke="${s}" stroke-width="${w}" stroke-dasharray="${d}"/>`;
  }

  /* ── Single template: dupla hőcserélés + HMV külső HX + FH + FCU ── */
  function dualHX(data, sizing, theme, selectedHP) {
    const hpLabel = selectedHP ? `${selectedHP.brand} ${selectedHP.series} ${selectedHP.nominal_kw}kW` : 'Hőszivattyú';
    const hmvVol = sizing.hmvTank || 200;
    const bufVol = sizing.bufferVolume || 50;
    const cy = t(theme, '#555', '#bbb');

    /* Component positions (HX_L width=110 so right edge touches V3 left tip) */
    const comps = [
      {n:1, fn:box,  a:[20,  70,  130,52, 1, 'HŐSZIVATTYÚ', hpLabel, theme]},
      {n:2, fn:box,  a:[190, 70,  110,52, 2, 'LEVÁLASZTÓ', 'Lemezes HX', theme]},
      {n:3, fn:diamond,a:[360,96, 120,50, 3, '3-utas váltó', null, theme]},
      {n:4, fn:box,  a:[550, 25,  120,46, 4, 'HMV HX', 'Lemezes HX', theme]},
      {n:5, fn:box,  a:[720, 25,  120,46, 5, 'HMV TÁROLÓ', hmvVol+' L', theme]},
      {n:6, fn:box,  a:[360, 170, 130,70, 6, 'PUFFER', bufVol+' L', theme]},
      {n:7, fn:pump, a:[175, 132, 16, 7, 'P1', theme]},
      {n:8, fn:pump, a:[695, 48,  14, 8, 'P2', theme]},
      {n:9, fn:pump, a:[490, 310, 16, 9, 'P3', theme]},
      {n:10,fn:pump, a:[490, 400, 16, 10,'P4', theme]},
      {n:11,fn:box,  a:[600, 294, 110,46, 11,'KV-FH', 'Keverő', theme]},
      {n:12,fn:box,  a:[600, 384, 110,46, 12,'KV-FCU','Keverő', theme]},
      {n:13,fn:manifold,a:[765, 292, 140,36, 13,'Man-FH', 5, theme]},
      {n:14,fn:manifold,a:[765, 382, 140,36, 14,'Man-FCU',3, theme]},
      {n:15,fn:emitter,a:[945, 292, 70,36, 15,'FH körök', theme]},
      {n:16,fn:emitter,a:[945, 382, 70,36, 16,'FCU körök', theme]}
    ];
    const rendered = comps.map(c => c.fn(...c.a)).join('\n');

    /* Flow (előremenő) — solid lines (#777) */
    const flow = [
      pipe(150, 96, 190, 96),             // HP → HX_L
      elbow([[360,71], [360,48], [550,48]]), // V3 top → HX_HMV
      pipe(670, 48, 720, 48),             // HX_HMV → HMV (P2 sits on this line)
      elbow([[420,96], [460,96], [460,170]]), // V3 right → Puffer top
      elbow([[425,240], [425,260], [490,260]]), // Puffer bottom → common collector
      pipe(490, 260, 490, 294),           // → P3 top
      pipe(490, 260, 490, 384),           // → P4 top
      pipe(506, 310, 600, 317),           // P3 → KV-FH
      pipe(506, 400, 600, 407),           // P4 → KV-FCU
      pipe(710, 317, 765, 310),           // KV-FH → Man-FH
      pipe(710, 407, 765, 400),           // KV-FCU → Man-FCU
      pipe(905, 310, 945, 310),           // Man-FH → FH
      pipe(905, 400, 945, 400),           // Man-FCU → FCU
    ].join('\n');

    /* Return (visszatérő) — dashed lines (#999) */
    const ret = [
      // Primary return: HX_L bottom → P1 → HP left
      elbow([[245,122], [245,148], [175,148]], true),  // HX_L bottom → P1 bottom
      pipe(175, 116, 20, 96, true),                     // P1 top → HP left (return port)
      // HMV loop return: HMV bottom → HX_HMV bottom
      elbow([[780,71], [780,90], [610,90], [610,71]], true),
      // Circuit returns: FH/FCU → bottom collector → Puffer
      elbow([[980,328], [980,460], [425,460], [425,240]], true),
      elbow([[980,418], [980,460], [425,460], [425,240]], true),
    ].join('\n');

    /* Flow arrows */
    const arrows = [
      '<polygon points="168,93 168,99 175,96" fill="#777"/>',  // HP→HX_L
    ].join('\n');

    const svg = `<svg viewBox="0 0 1020 520" xmlns="http://www.w3.org/2000/svg">
      <rect width="1020" height="520" fill="${t(theme,'#fff','#0a0a0a')}"/>
      <text x="20" y="18" font-size="10" font-weight="600" fill="#888">Kapcsolási rajz — Dupla hőcserélés · HMV külső HX · Padlófűtés + FCU (fűtés/hűtés)</text>
      <text x="20" y="34" font-size="9" fill="#666">Előremenő — egyenes vonal · Visszatérő — szaggatott vonal</text>
      ${flow}
      ${ret}
      ${arrows}
      ${rendered}
    </svg>`;

    const legend = [
      `${hpLabel} (monoblokk, R32)`,
      'Lemezes hőcserélő — primer/szekunder leválasztás',
      '3-utas váltószelep (HMV / Fűtés prioritás)',
      'Lemezes hőcserélő — HMV készítés',
      `HMV tároló (indirekt, ${hmvVol} L)`,
      `Puffertartály (${bufVol} L)`,
      'Keringető szivattyú — primer kör',
      'Keringető szivattyú — HMV töltő kör',
      'Keringető szivattyú — padlófűtés kör',
      'Keringető szivattyú — fan-coil kör',
      '3-utas keverőszelep — padlófűtés (35 °C)',
      '3-utas keverőszelep — fan-coil (45 °C fűtés / 7 °C hűtés)',
      'Osztó-gyűjtő — padlófűtés (5 kör)',
      'Osztó-gyűjtő — fan-coil (3 kör)',
      'Padlófűtési körök',
      'Fan-Coil körök (fűtés + hűtés)'
    ];

    return { svg, legend, sizing };
  }

  function drawLegend(items, theme) {
    const tc = t(theme, '#111', '#f2f2f2');
    const mute = '#888';
    const badge = t(theme, '#222', '#e8e8e8');
    const badgeC = t(theme, '#fff', '#111');
    const border = t(theme, '#ddd', '#333');
    const html = items.map((item, i) => {
      const n = i + 1;
      return `<div style="display:inline-flex;align-items:center;gap:6px;margin:0 14px 5px 0;font-size:10px">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:${badge};color:${badgeC};font-size:8px;font-weight:700">${n}</span>
        <span style="color:${tc}">${item}</span>
      </div>`;
    }).join('');
    return `<div style="padding:6px 0;border-top:1px solid ${border};margin-top:6px">
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:${mute};margin-bottom:4px">Jelmagyarázat</div>
      ${html}
    </div>`;
  }

  function drawSizing(sizing, theme) {
    if (!sizing) return '';
    const bg = t(theme, '#fafafa', '#141414');
    const border = t(theme, '#ddd', '#333');
    const tc = t(theme, '#111', '#f2f2f2');
    const mute = '#888';
    const fn = v => v != null ? v : '—';

    const rows = [
      ['Primer csőátmérő', `DN${fn(sizing.pipeDN)}`, `Réz: Ø${+fn(sizing.pipeDN) <= 25 ? '22' : '28'} mm`],
      ['Puffer térfogat', fn(sizing.bufferVolume) + ' L', sizing.bufferNote || ''],
      ['HMV tároló', fn(sizing.hmvTank) + ' L', sizing.hmvNote || 'külső lemezes HX'],
      ['Tágulási tartály', fn(sizing.expVessel) + ' L', ''],
      ['Szivattyú térfogatáram', Math.round(fn(sizing.flowRateLh)) + ' L/h', `ΔT=${fn(sizing.deltaT)} K`]
    ];
    const trs = rows.map((r, i) =>
      `<tr style="${i===0?'border-top:1px solid '+border:''}">
        <td style="padding:3px 6px;color:${mute};font-size:10px">${r[0]}</td>
        <td style="padding:3px 6px;font-weight:600;color:${tc};font-size:11px">${r[1]}</td>
        <td style="padding:3px 6px;color:${mute};font-size:9px">${r[2]}</td>
       </tr>`
    ).join('');
    return `<table style="width:100%;border-collapse:collapse;background:${bg};border:1px solid ${border};border-radius:4px">${trs}</table>`;
  }

  function calcSizing(designKw, emitterType, hmvType, bufferType) {
    const deltaT = emitterType === 'radiator' ? 10 : 5;
    const flowRate = designKw > 0 ? designKw / (4.18 * deltaT) : 0;
    const flowRateLh = flowRate * 3600;
    let pipeDN = '20';
    if (flowRate > 0.7) pipeDN = '25';
    if (flowRate > 1.2) pipeDN = '32';
    if (flowRate > 2.0) pipeDN = '40';
    if (flowRate > 3.5) pipeDN = '50';

    let bufferVolume = 0, bufferNote = '';
    if (bufferType !== 'none') {
      bufferVolume = designKw <= 8 ? 25 : designKw <= 12 ? 50 : 80;
      bufferNote = `${Math.round(designKw * 1.2)} L rendszertérfogat`;
    }
    const systemVolume = Math.round(bufferVolume + designKw * 3 + 20);
    const expVessel = Math.max(18, Math.round(systemVolume * 0.05));

    let hmvTank = null, hmvNote = '';
    if (hmvType === 'coil') { hmvTank = designKw <= 8 ? 200 : designKw <= 12 ? 250 : 300; hmvNote = 'belső csőkígyó'; }
    else if (hmvType === 'hx') { hmvTank = designKw <= 8 ? 200 : designKw <= 12 ? 250 : 300; hmvNote = 'külső lemezes HX'; }
    return { pipeDN, bufferVolume, bufferNote, expVessel, systemVolume, flowRate, flowRateLh, hmvTank, hmvNote, deltaT };
  }

  function generate(data, selectedHP, theme) {
    const hmvType = data.hmvType || 'coil';
    const bufferType = data.bufferType || 'none';
    const circuits = Array.isArray(data.circuits) ? data.circuits : ['padlo'];
    const designKw = data.designKw || 10;
    const sizing = calcSizing(designKw, data.holeadoTipus, hmvType, bufferType);

    const hasFH = circuits.includes('padlo');
    const hasFCU = circuits.includes('fcu');
    const hasHXhmv = hmvType === 'hx';

    let result = dualHX(data, sizing, theme, selectedHP);
    result.templateId = 'dualHX';

    result.sizingHTML = drawSizing(sizing, theme);
    result.legendHTML = drawLegend(result.legend, theme);
    return result;
  }

  function downloadSvg(svgString, filename = 'kapcsolasi_rajz.svg') {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function printSvg(svgString) {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>Kapcsolási rajz</title>
      <style>@page{margin:12mm;size:A4 landscape}body{margin:0;display:flex;flex-direction:column;align-items:center;font-family:sans-serif;background:#fff}svg{max-width:100%;height:auto}@media print{body{margin:0}}</style></head><body>${svgString}</body></html>`);
    win.document.close(); win.focus();
    setTimeout(() => win.print(), 500);
  }

  window.SCHEMATICS = { generate, downloadSvg, printSvg, calcSizing };
})();
