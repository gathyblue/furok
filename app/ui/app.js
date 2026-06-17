const body = document.body;
const themeToggle = document.getElementById("theme-toggle");
const calcAllBtn = document.getElementById("calc-all");
const resultsBox = document.getElementById("results");
const recommendationsBox = document.getElementById("recommendations");
const selectedDeviceBox = document.getElementById("selected-device");
const qualityCheckBox = document.getElementById("quality-check");
const form = document.getElementById("compact-form");
const analyzePlanBtn = document.getElementById("analyze-plan");
const ocrStatus = document.getElementById("ocr-status");
const planFileInput = document.getElementById("alaprajz-file");
const planPreview = document.getElementById("plan-preview");
const proTipsList = document.getElementById("pro-tips");
const ocrInsights = document.getElementById("ocr-insights");
const areaInput = document.getElementById("alapterulet");
const wallStructureInput = document.getElementById("falszerkezet");
const heightInput = document.getElementById("belmagassag");
const qInput = document.getElementById("fajlagos-hoveszt");
const nInput = document.getElementById("infiltracio");
const emitterInput = document.getElementById("holeado-tipus");
const metricDesign = document.getElementById("metric-design");
const metricEmitter = document.getElementById("metric-emitter");
const metricVolume = document.getElementById("metric-volume");

const OCR_API = "http://127.0.0.1:8080";

let selectedRecommendation = null;
let lastRecommendations = [];

const STATIC_TIPS = [
  "Tervezési pont: -10 °C külső, a kiválasztott hőleadó előremenő hőmérsékletével.",
  "Padlófűtésnél alacsonyabb előremenő → jobb COP, de ellenőrizd a padlóhatár-korlátokat.",
  "Radiátornál 55 °C előremenővel méretezz; alacsonyabb visszatérés rontja a teljesítményt.",
  "A három hőigény-módszer közül a legmagasabb értéket vedd tervezési alapnak (biztonságosabb).",
  "K-Gen T-Cap: nagyobb HMV-igényű lakásoknál érdemes előnyben részesíteni.",
  "OCR után mindig ellenőrizd az alapterületet és a falszerkezetet a terv méretaránya szerint.",
  "Hidraulikai méretezés előtt: készülékválasztás + hőleadó típus + ΔT egyeztetése kötelező."
];

function initTips() {
  proTipsList.innerHTML = STATIC_TIPS.map((t) => `<li>${t}</li>`).join("");
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getInsulationBaseWm2(szigetelesCm) {
  const map = { 0: 65, 5: 55, 10: 50, 15: 45, 20: 41 };
  return map[szigetelesCm] ?? 55;
}

function getSelectedInsulationValue() {
  const selected = document.querySelector('input[name="szigeteles"]:checked');
  return selected ? Number(selected.value) : 0;
}

function normalizeInsulationFromText(wallStructure, insulationCm) {
  if (Number.isFinite(insulationCm)) {
    return insulationCm;
  }
  const n = String(wallStructure || "").toLowerCase();
  if (n.includes("20")) return 20;
  if (n.includes("15")) return 15;
  if (n.includes("10")) return 10;
  if (n.includes("5")) return 5;
  return 0;
}

function setInsulationFromWallStructure(wallStructure, insulationCm) {
  const val = normalizeInsulationFromText(wallStructure, insulationCm);
  const target = document.querySelector(`input[name="szigeteles"][value="${val}"]`);
  if (target) target.checked = true;
}

function calcByAreaInsulation(alapterulet, szigetelesCm, hmvRatio) {
  if (!alapterulet) return null;
  const wm2 = getInsulationBaseWm2(szigetelesCm);
  return (alapterulet * wm2 * (1 + hmvRatio / 100)) / 1000;
}

function calcByGas(gazM3, hmvRatio) {
  if (!gazM3) return null;
  return (gazM3 * 10.55 * Math.max(1 - hmvRatio / 100, 0)) / 1800;
}

function calcByCertificateVolume(alapterulet, belmagassag, qWm3K, infiltracioN, deltaT, hmvRatio) {
  if (!alapterulet || !belmagassag || !qWm3K || !deltaT) return null;
  const volume = alapterulet * belmagassag;
  const tag = qWm3K + 0.33 * Math.max(infiltracioN, 0);
  return (volume * tag * deltaT * (1 + hmvRatio / 100)) / 1000;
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

function applyOcrBuildingData(bd, tips) {
  if (bd.area_m2 > 0) areaInput.value = String(bd.area_m2);
  if (bd.heated_height_m > 0) heightInput.value = String(bd.heated_height_m);
  if (bd.q_w_m3k > 0) qInput.value = String(bd.q_w_m3k);
  if (bd.infiltration_n > 0) nInput.value = String(bd.infiltration_n);
  if (bd.wall_structure) wallStructureInput.value = bd.wall_structure;
  setInsulationFromWallStructure(bd.wall_structure, bd.insulation_cm);
  if (bd.emitter_hint === "padlo" || bd.emitter_hint === "radiator") {
    emitterInput.value = bd.emitter_hint;
  }

  const lines = [];
  if (bd.area_m2) lines.push(`Alapterület: ${bd.area_m2} m²`);
  if (bd.heated_height_m) lines.push(`Belmagasság: ${bd.heated_height_m} m`);
  if (bd.wall_structure) lines.push(`Falszerkezet: ${bd.wall_structure}`);
  if (bd.q_w_m3k) lines.push(`q: ${bd.q_w_m3k} W/m³K`);
  if (bd.infiltration_n) lines.push(`n: ${bd.infiltration_n} 1/h`);
  if (bd.room_count) lines.push(`Helyiségek: ${(bd.rooms || []).join(", ") || bd.room_count}`);
  if (bd.construction_year) lines.push(`Építés éve: ${bd.construction_year}`);
  if (bd.confidence) lines.push(`Megbízhatóság: ${Math.round(bd.confidence * 100)}%`);

  ocrInsights.innerHTML = lines.length
    ? `<strong>Felismert adatok</strong><br>${lines.join("<br>")}`
    : "Nem sikerült mezőket kinyerni.";

  if (Array.isArray(tips) && tips.length) {
    proTipsList.innerHTML = tips.map((t) => `<li>${t}</li>`).join("") +
      STATIC_TIPS.slice(0, 3).map((t) => `<li>${t}</li>`).join("");
  }
}

async function vectorizePreview(walls, labels) {
  try {
    const res = await fetch(`${OCR_API}/api/vectorize/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walls, labels })
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.svg) {
      planPreview.classList.remove("hidden");
      planPreview.innerHTML = data.svg;
    }
  } catch {
    planPreview.classList.add("hidden");
  }
}

function detectFromFileName(fileName) {
  const lower = String(fileName || "").toLowerCase();
  const areaMatch = lower.match(/(\d{2,3})\s*(?:m2|m²|nm)/);
  const area = areaMatch ? Number(areaMatch[1]) : 100;
  let wall = "30 cm tégla + 10 cm EPS";
  let ins = 10;
  if (lower.includes("szigeteletlen")) {
    wall = "szigeteletlen tégla fal";
    ins = 0;
  } else if (lower.includes("20")) {
    wall = "30 cm tégla + 20 cm EPS";
    ins = 20;
  } else if (lower.includes("15")) {
    wall = "30 cm tégla + 15 cm EPS";
    ins = 15;
  }
  return {
    area_m2: area,
    heated_height_m: 2.7,
    wall_structure: wall,
    insulation_cm: ins,
    q_w_m3k: 0.4,
    infiltration_n: 0.5,
    room_count: 4,
    rooms: ["nappali", "konyha", "háló", "fürdő"],
    confidence: 0.55
  };
}

async function runOcrAnalysis() {
  const file = planFileInput.files?.[0];
  if (!file) {
    ocrStatus.textContent = "Válassz alaprajz fájlt.";
    return;
  }

  ocrStatus.textContent = "Elemzés…";
  const fd = new FormData();
  fd.append("file", file);

  try {
    const res = await fetch(`${OCR_API}/api/ocr/analyze`, { method: "POST", body: fd });
    if (!res.ok) throw new Error("ocr fail");
    const result = await res.json();
    applyOcrBuildingData(result.building_data || {}, result.professional_tips);
    ocrStatus.textContent = `Kész: ${result.extracted_fields?.length || 0} mező kitöltve.`;
    if (result.walls?.length) {
      await vectorizePreview(result.walls, result.labels || []);
    }
    calcAllBtn.click();
  } catch {
    const fb = detectFromFileName(file.name);
    applyOcrBuildingData(fb, ["Backend offline — fájlnév-alapú becslés. Ellenőrizd manuálisan."]);
    ocrStatus.textContent = "OCR szerver offline — lokális becslés alkalmazva.";
    calcAllBtn.click();
  }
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
    szigeteles: getSelectedInsulationValue(),
    fajlagosHovesztes: toNumber(fd.get("fajlagosHovesztes")),
    infiltracio: toNumber(fd.get("infiltracio")),
    deltaT: toNumber(fd.get("deltaT"))
  };
}

function computeQuality(data, results, recs) {
  let score = 48;
  const hints = [];
  if (data.alapterulet > 0) score += 12;
  else hints.push("Alapterület vagy OCR szükséges.");
  if (data.falszerkezet) score += 10;
  else hints.push("Falszerkezet pontosítása javítja a szigetelés-választást.");
  if (results.byGas) score += 8;
  else hints.push("Éves gáz adat erősíti a visszaszámolást.");
  if (results.byCert) score += 10;
  else hints.push("q + n kitöltése közelebb visz a tanúsítvány-logikához.");
  if (recs.length >= 4) score += 10;
  const tcap = recs.some((r) => r.model.featured);
  if (tcap) hints.push("K-Gen T-Cap a listában — HMV-intenzív esetekben érdemes megfontolni.");
  if (!hints.length) hints.push("Adatbázis rendben; következő: hidraulika + gyártói adatlap validáció.");
  return { score: Math.min(100, score), hints };
}

function renderResults(data) {
  const volume = data.alapterulet && data.belmagassag
    ? (data.alapterulet * data.belmagassag).toFixed(0)
    : "—";

  const byArea = calcByAreaInsulation(data.alapterulet, data.szigeteles, data.hmvArany);
  const byGas = calcByGas(data.evesGaz, data.hmvArany);
  const byCert = calcByCertificateVolume(
    data.alapterulet,
    data.belmagassag,
    data.fajlagosHovesztes,
    data.infiltracio,
    data.deltaT,
    data.hmvArany
  );
  const designKw = pickDesignLoad([byArea, byGas, byCert]);
  const recs = suggestHeatPumps(designKw, data.holeadoTipus);
  lastRecommendations = recs;

  metricDesign.textContent = kwFmt(designKw);
  metricEmitter.textContent = emitterLabel(data.holeadoTipus);
  metricVolume.textContent = volume === "—" ? "—" : `${volume} m³`;

  resultsBox.innerHTML = `
    <div class="result-tile">
      <span class="metric-label">Alapterület + szigetelés</span>
      <div class="value">${kwFmt(byArea)}</div>
      <div class="meta">${data.szigeteles} cm · ${getInsulationBaseWm2(data.szigeteles)} W/m²</div>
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
  `;

  if (!recs.length) {
    recommendationsBox.innerHTML = `<p class="muted">Nincs elegendő adat ajánláshoz.</p>`;
  } else {
    if (!selectedRecommendation || !recs.find((r) => r.model.model === selectedRecommendation)) {
      const featured = recs.find((r) => r.model.featured);
      selectedRecommendation = (featured || recs[0]).model.model;
    }
    recommendationsBox.innerHTML = recs
      .map((item) => recommendationCard(item, data.holeadoTipus))
      .join("");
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
}

themeToggle.addEventListener("click", () => {
  const dark = body.getAttribute("data-theme") === "dark";
  body.setAttribute("data-theme", dark ? "light" : "dark");
  themeToggle.textContent = dark ? "Sötét" : "Világos";
});

calcAllBtn.addEventListener("click", () => renderResults(collectFormData()));
emitterInput.addEventListener("change", () => {
  if (lastRecommendations.length) renderResults(collectFormData());
});
analyzePlanBtn.addEventListener("click", runOcrAnalysis);
planFileInput.addEventListener("change", runOcrAnalysis);

// Hőtechnikai számítás UI megnyitása
const openHotechnikaiBtn = document.getElementById("open-hotechnikai");
if (openHotechnikaiBtn) {
  openHotechnikaiBtn.addEventListener("click", () => {
    window.open("../modules/00_hotechnikai_szamitas/ui/hotechnikai_ui.html", "_blank");
  });
}

initTips();
