(() => {
  const OUTSIDE = ["-7", "-10", "-15"];

  const supplyCurves = {
    "35": { "-7": { cap: 1.0, cop: 1.0 }, "-10": { cap: 0.93, cop: 0.95 }, "-15": { cap: 0.84, cop: 0.86 } },
    "55": { "-7": { cap: 0.82, cop: 0.8 }, "-10": { cap: 0.74, cop: 0.74 }, "-15": { cap: 0.64, cop: 0.66 } }
  };

  const baseCop = { "-7": 3.25, "-10": 2.95, "-15": 2.55 };

  function buildPerformance(nominalKw, adjustment) {
    const perf = { "35": {}, "55": {} };
    ["35", "55"].forEach((supply) => {
      OUTSIDE.forEach((out) => {
        const curve = supplyCurves[supply][out];
        perf[supply][out] = {
          capacity_kw: Number((nominalKw * curve.cap * adjustment).toFixed(2)),
          cop: Number((baseCop[out] * curve.cop * adjustment).toFixed(2))
        };
      });
    });
    return perf;
  }

  // Valós méretskála: nincs 7 kW M-Gen / Midea Nature; nincs 9 kW AquaNova.
  const catalog = [
    { brand: "Panasonic", series: "M-Gen", sizes: [5, 9, 12, 16], adjustment: 1.02 },
    { brand: "Panasonic", series: "K-Gen", sizes: [5, 7, 9, 12, 16], adjustment: 1.0 },
    {
      brand: "Panasonic",
      series: "K-Gen T-Cap",
      sizes: [5, 7, 9, 12, 16],
      adjustment: 1.04,
      featured: true
    },
    { brand: "Midea", series: "Nature", sizes: [4, 6, 8, 10, 12, 14, 16], adjustment: 0.98 },
    { brand: "Midea", series: "M-Thermal R290", sizes: [5, 8, 10, 12, 14, 16], adjustment: 1.03 },
    { brand: "Fisher", series: "AquaNova", sizes: [5, 7, 8, 10, 12, 14, 16], adjustment: 0.96 }
  ];

  const models = [];
  catalog.forEach((family) => {
    family.sizes.forEach((sizeKw) => {
      const slug = family.series.replace(/\s+/g, "-");
      models.push({
        brand: family.brand,
        series: family.series,
        model: `${slug}-${sizeKw}kW`,
        nominal_kw: sizeKw,
        featured: Boolean(family.featured),
        performance: buildPerformance(sizeKw, family.adjustment)
      });
    });
  });

  window.HEAT_PUMP_DB = {
    source_note: "Méretskála javítva: M-Gen/Midea Nature 7 kW nélkül, AquaNova 9 kW nélkül. K-Gen T-Cap kiemelt.",
    outside_temperatures_c: [-7, -10, -15],
    supply_temperatures_c: [35, 55],
    models
  };
})();
