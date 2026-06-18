const body = document.body;
const themeToggle = document.getElementById("theme-toggle");
const calcAllBtn = document.getElementById("calc-all");
const resultsBox = document.getElementById("results");
const recommendationsBox = document.getElementById("recommendations");
const selectedDeviceBox = document.getElementById("selected-device");
const qualityCheckBox = document.getElementById("quality-check");
const form = document.getElementById("compact-form");
const areaInput = document.getElementById("alapterulet");
const wallStructureInput = document.getElementById("falszerkezet");
const uValueDisplay = document.getElementById("u-value-display");
const heightInput = document.getElementById("belmagassag");
const qInput = document.getElementById("fajlagos-hoveszt");
const nInput = document.getElementById("infiltracio");
const emitterInput = document.getElementById("holeado-tipus");
const metricDesign = document.getElementById("metric-design");
const metricEmitter = document.getElementById("metric-emitter");
const metricVolume = document.getElementById("metric-volume");

let selectedRecommendation = null;
let lastRecommendations = [];

const STATIC_TIPS = [
  "Tervezési pont: -10 °C külső, a kiválasztott hőleadó előremenő hőmérsékletével.",
  "Padlófűtésnél alacsonyabb előremenő → jobb COP, de ellenőrizd a padlóhatár-korlátokat.",
  "Radiátornál 55 °C előremenővel méretezz; alacsonyabb visszatérés rontja a teljesítményt.",
  "A három hőigény-módszer közül a legmagasabb értéket vedd tervezési alapnak (biztonságosabb).",
  "K-Gen T-Cap: nagyobb HMV-igényű lakásoknál érdemes előnyben részesíteni.",
  "Hidraulikai méretezés előtt: készülékválasztás + hőleadó típus + ΔT egyeztetése kötelező."
];

function initTips() {
  document.getElementById("pro-tips").innerHTML = STATIC_TIPS.map((t) => `<li>${t}</li>`).join("");
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getInsulationBaseWm2(szigetelesCm) {
  const map = { 0: 65, 5: 55, 10: 50, 15: 45, 20: 41 };
  return map[szigetelesCm] ?? 55;
}

function safeCalc(fn) {
  try {
    const result = fn();
    return Number.isFinite(result) && result > 0 ? result : null;
  } catch {
    return null;
  }
}

function getSelectedInsulationValue() {
  const selected = document.querySelector('input[name="szigeteles"]:checked');
  return selected ? Number(selected.value) : 0;
}

function calcByAreaInsulation(alapterulet, szigetelesCm, hmvRatio, wallU) {
  return safeCalc(() => {
    const wm2 = window.HOTECHNIKA
      ? window.HOTECHNIKA.estimateSpecificHeatLoss(wallU || 0.65, szigetelesCm)
      : getInsulationBaseWm2(szigetelesCm);
    return (alapterulet * wm2 * (1 + hmvRatio / 100)) / 1000;
  });
}

function calcByGas(gazM3, hmvRatio) {
  return safeCalc(() => {
    return (gazM3 * 10.55 * Math.max(1 - hmvRatio / 100, 0)) / 1800;
  });
}

function calcByCertificateVolume(alapterulet, belmagassag, qWm3K, infiltracioN, deltaT, hmvRatio) {
  return safeCalc(() => {
    const volume = alapterulet * belmagassag;
    const tag = qWm3K + 0.33 * Math.max(infiltracioN, 0);
    return (volume * tag * deltaT * (1 + hmvRatio / 100)) / 1000;
  });
}

function pickDesignLoad(candidates) {
  const valid = candidates.filter((v) => Number.isFinite(v) && v > 0);
  return valid.length ? Math.max(...valid) : null;
}

function kwFmt(value) {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Math.max(0, value).toFixed(2)} kW`;
}

function emitterLabel(mode) {
  return mode === "radiator" ? "Radiátor · 55 °C" : "Padlófűtés · 35 °C";
}

function supplyMode(emitterMode) {
  return emitterMode === "radiator" ? "55" : "35";
}

function suggestHeatPumps(designKw, emitterMode) {
  if (!window.HEAT_PUMP_DB?.models?.length || !designKw) return [];
  const supply = supplyMode(emitterMode);
  const target = designKw * 1.05;
  const scored = window.HEAT_PUMP_DB.models.map((model) => {
    const active = model.performance[supply];
    const perf = active["-10"];
    const ratio = perf.capacity_kw / target;
    let score = Math.abs(1 - ratio);
    if (ratio < 0.88) score += 0.4;
    if (model.featured) score -= 0.08;
    return { model, perf, activeAll: active, ratio, score };
  });
  scored.sort((a, b) => a.score - b.score);
  const picked = [];
  const seen = new Set();
  for (const item of scored) {
    const key = `${item.model.brand}-${item.model.series}-${item.model.nominal_kw}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(item);
    if (picked.length >= 8) break;
  }
  return picked;
}

function perfBlock(label, perf, highlight) {
  const cls = highlight ? "perf-active" : "perf-muted";
  return `<div class="${cls}">${highlight ? "<strong>" : ""}${label}: ${perf.capacity_kw.toFixed(2)} kW · COP ${perf.cop.toFixed(2)}${highlight ? "</strong>" : ""}</div>`;
}

function recommendationCard(item, emitterMode) {
  const supply = supplyMode(emitterMode);
  const other = supply === "35" ? "55" : "35";
  const isSelected = selectedRecommendation === item.model.model;
  const featured = item.model.featured ? '<span class="badge">T-Cap</span>' : "";
  const activePerf = item.activeAll["-10"];
  const otherPerf = item.model.performance[other]["-10"];
  return `
    <article class="rec-card ${isSelected ? "selected" : ""} ${item.model.featured ? "featured" : ""}" data-model="${item.model.model}">
      <div class="name">${item.model.brand} ${item.model.series} ${item.model.nominal_kw} kW${featured}</div>
      <div class="muted" style="margin-bottom:6px">${item.model.model}</div>
      ${perfBlock(`Aktív pont (−10 °C / ${supply} °C)`, activePerf, true)}
      ${perfBlock(`Referencia (−10 °C / ${other} °C)`, otherPerf, false)}
      <div class="perf-muted">−7 °C: ${activePerf.capacity_kw.toFixed(1)} kW · −15 °C: ${item.activeAll["-15"].capacity_kw.toFixed(1)} kW</div>
    </article>
  `;
}

function getSelectedStructureU() {
  const sel = wallStructureInput.selectedOptions[0];
  return sel ? parseFloat(sel.dataset.u) : null;
}

function collectFormData() {
  const fd = new FormData(form);
  return {
    alapterulet: toNumber(fd.get("alapterulet")),
    belmagassag: toNumber(fd.get("belmagassag")),
    evesGaz: toNumber(fd.get("evesGaz")),
    hmvArany: toNumber(fd.get("hmvArany")) || 0,
    holeadoTipus: String(fd.get("holeadoTipus") || "padlo"),
    falszerkezet: String(fd.get("falszerkezet") || ""),
    szerkezetU: getSelectedStructureU(),
    szigeteles: getSelectedInsulationValue(),
    fajlagosHovesztes: toNumber(fd.get("fajlagosHovesztes")),
    infiltracio: toNumber(fd.get("infiltracio")),
    deltaT: toNumber(fd.get("deltaT")),
    hmvType: document.getElementById("hmv-type")?.value || "coil",
    bufferType: document.getElementById("buffer-type")?.value || "none",
    circuits: [...document.querySelectorAll('input[name="circuits"]:checked')].map(c => c.value)
  };
}

function computeQuality(data, results, recs) {
  let score = 48;
  const hints = [];
  if (data.alapterulet > 0) score += 12;
  else hints.push("Alapterület szükséges.");
  if (data.szerkezetU) score += 10;
  else hints.push("Falszerkezet pontosítása javítja a szigetelés-választást.");
  if (results.byGas) score += 8;
  else hints.push("Éves gáz adat erősíti a visszaszámolást.");
  if (results.byCert) score += 10;
  else hints.push("q + n kitöltése közelebb visz a tanúsítvány-logikához.");
  if (recs.length >= 4) score += 10;
  const tcap = recs.some((r) => r.model.featured);
  if (tcap) hints.push("K-Gen T-Cap a listában — HMV-intenzív esetekben érdemes megfontolni.");
  if (!hints.length) hints.push("Adatbázis rendben; következő: gyártói adatlap validáció.");
  return { score: Math.min(100, score), hints };
}

function renderSchematic(data, selectedHP) {
  const theme = body.getAttribute("data-theme") || "dark";
    const result = window.SCHEMATICS.generate(data, selectedHP, theme);
  document.getElementById("schematic-container").innerHTML = result.svg;
  document.getElementById("schematic-legend").innerHTML = result.legendHTML;
  document.getElementById("schematic-sizing").innerHTML = result.sizingHTML;
}

function renderResults(data) {
  const volume = data.alapterulet && data.belmagassag
    ? (data.alapterulet * data.belmagassag).toFixed(0) : "—";
  const byArea = calcByAreaInsulation(data.alapterulet, data.szigeteles, data.hmvArany, data.szerkezetU);
  const byGas = calcByGas(data.evesGaz, data.hmvArany);
  const byCert = calcByCertificateVolume(data.alapterulet, data.belmagassag,
    data.fajlagosHovesztes, data.infiltracio, data.deltaT, data.hmvArany);
  const designKw = pickDesignLoad([byArea, byGas, byCert]);
  const recs = suggestHeatPumps(designKw, data.holeadoTipus);
  lastRecommendations = recs;

  metricDesign.textContent = kwFmt(designKw);
  metricEmitter.textContent = emitterLabel(data.holeadoTipus);
  metricVolume.textContent = volume === "—" ? "—" : `${volume} m³`;

  const wallU = data.szerkezetU;
  const specWm2 = window.HOTECHNIKA
    ? window.HOTECHNIKA.estimateSpecificHeatLoss(wallU || 0.65, data.szigeteles)
    : getInsulationBaseWm2(data.szigeteles);
  const volM3 = data.alapterulet && data.belmagassag ? data.alapterulet * data.belmagassag : 0;
  const transW = volM3 > 0 && wallU
    ? window.HOTECHNIKA.calcTransmission(data.alapterulet * 0.35, wallU, data.deltaT) : null;
  const ventW = volM3 > 0
    ? window.HOTECHNIKA.calcVentilation(volM3, data.infiltracio, data.deltaT) : null;

  resultsBox.innerHTML = `
    <div class="result-tile">
      <span class="metric-label">Alapterület + szigetelés</span>
      <div class="value">${kwFmt(byArea)}</div>
      <div class="meta">${data.szigeteles} cm · ${specWm2.toFixed(1)} W/m² ${wallU ? `· U=${wallU.toFixed(2)}` : ""}</div>
    </div>
    <div class="result-tile">
      <span class="metric-label">Gáz visszaszámolás</span>
      <div class="value">${kwFmt(byGas)}</div>
      <div class="meta">${data.evesGaz ? `${data.evesGaz} m³/év` : "nincs adat"} · HMV ${data.hmvArany}%</div>
    </div>
    <div class="result-tile">
      <span class="metric-label">Térfogat (q + n)</span>
      <div class="value">${kwFmt(byCert)}</div>
      <div class="meta">q ${data.fajlagosHovesztes} · n ${data.infiltracio} · ΔT ${data.deltaT} K</div>
    </div>
    ${transW || ventW ? `
    <div class="result-tile panel-wide">
      <span class="metric-label">Hőveszteség bontás</span>
      <div class="meta">Transzmissziós: ${transW ? (transW / 1000).toFixed(2) : "—"} kW</div>
      <div class="meta">Ventilációs: ${ventW ? (ventW / 1000).toFixed(2) : "—"} kW</div>
    </div>` : ""}
  `;

  if (!recs.length) {
    recommendationsBox.innerHTML = `<p class="muted">Nincs elegendő adat ajánláshoz.</p>`;
  } else {
    if (!selectedRecommendation || !recs.find((r) => r.model.model === selectedRecommendation)) {
      const featured = recs.find((r) => r.model.featured);
      selectedRecommendation = (featured || recs[0]).model.model;
    }
    recommendationsBox.innerHTML = recs.map((item) => recommendationCard(item, data.holeadoTipus)).join("");
    recommendationsBox.querySelectorAll(".rec-card").forEach((card) => {
      card.addEventListener("click", () => {
        selectedRecommendation = card.dataset.model;
        renderResults(data);
      });
    });
    const sel = recs.find((r) => r.model.model === selectedRecommendation);
    if (sel) {
      const s = supplyMode(data.holeadoTipus);
      const p = sel.activeAll["-10"];
      selectedDeviceBox.textContent =
        `Kiválasztva: ${sel.model.brand} ${sel.model.series} ${sel.model.nominal_kw} kW — ${p.capacity_kw.toFixed(2)} kW / COP ${p.cop.toFixed(2)} (−10 °C, ${s} °C)`;
    }
  }

  const qc = computeQuality(data, { byArea, byGas, byCert }, recs);
  const level = qc.score >= 85 ? "Magas" : qc.score >= 68 ? "Közepes–jó" : "Fejlesztendő";
  qualityCheckBox.innerHTML = `
    <div class="quality-score">${qc.score}/100 · ${level}</div>
    <ul class="tips-list">${qc.hints.map((h) => `<li>${h}</li>`).join("")}</ul>
  `;

  // Schematic
  if (designKw && recs.length) {
    const sel = recs.find((r) => r.model.model === selectedRecommendation);
    if (sel) {
      data.designKw = designKw;
      renderSchematic(data, sel);
    }
  } else {
    document.getElementById("schematic-container").innerHTML =
      '<p class="muted">Végezz számítást és válassz készüléket a kapcsolási rajz megjelenítéséhez.</p>';
  }
}

function applyTheme(theme) {
  body.setAttribute("data-theme", theme);
  themeToggle.textContent = theme === "dark" ? "Világos" : "Sötét";
  localStorage.setItem("theme", theme);
}

// --- Init ---
const savedTheme = localStorage.getItem("theme") || "dark";
applyTheme(savedTheme);

themeToggle.addEventListener("click", () => {
  const dark = body.getAttribute("data-theme") === "dark";
  applyTheme(dark ? "light" : "dark");
});

calcAllBtn.addEventListener("click", () => {
  calcAllBtn.disabled = true;
  calcAllBtn.textContent = "Számítás…";
  setTimeout(() => {
    renderResults(collectFormData());
    calcAllBtn.disabled = false;
    calcAllBtn.textContent = "Számítás";
  }, 50);
});

emitterInput.addEventListener("change", () => {
  if (lastRecommendations.length) renderResults(collectFormData());
});

// Schematic controls
document.querySelectorAll("#hmv-type, #buffer-type").forEach((el) => {
  el.addEventListener("change", () => {
    if (lastRecommendations.length) renderResults(collectFormData());
  });
});
document.querySelectorAll('input[name="circuits"]').forEach((el) => {
  el.addEventListener("change", () => {
    if (lastRecommendations.length) renderResults(collectFormData());
  });
});

document.getElementById("download-svg")?.addEventListener("click", () => {
  const svg = document.getElementById("schematic-container")?.querySelector("svg");
  if (svg) window.SCHEMATICS.downloadSvg(svg.outerHTML);
});
document.getElementById("print-svg")?.addEventListener("click", () => {
  const svg = document.getElementById("schematic-container")?.querySelector("svg");
  if (svg) window.SCHEMATICS.printSvg(svg.outerHTML);
});

function populateStructures() {
  const list = window.HOTECHNIKA.getStructuresByCategory("falak");
  wallStructureInput.innerHTML = list
    .map((s) => `<option value="${s.id}" data-u="${s.U_ertek_W_m2K}">${s.nev} (U=${s.U_ertek_W_m2K})</option>`)
    .join("");
}

function updateUValueDisplay() {
  const sel = wallStructureInput.selectedOptions[0];
  const u = sel ? parseFloat(sel.dataset.u) : 0;
  uValueDisplay.textContent = u ? `${u.toFixed(3)} W/m²K` : "— W/m²K";
}

function syncInsulationToStructure() {
  const cm = getSelectedInsulationValue();
  const suggested = window.HOTECHNIKA.suggestStructureByInsulation(cm);
  if (suggested && [...wallStructureInput.options].some((o) => o.value === suggested)) {
    wallStructureInput.value = suggested;
    updateUValueDisplay();
  }
}

wallStructureInput.addEventListener("change", updateUValueDisplay);
document.querySelectorAll('input[name="szigeteles"]').forEach((radio) => {
  radio.addEventListener("change", syncInsulationToStructure);
});

populateStructures();
syncInsulationToStructure();
initTips();
