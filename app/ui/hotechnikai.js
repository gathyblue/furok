(() => {
  /* -- Réteg adat struktúrák a JSON-ból -- */
  const LAYERED = {
    falak: [
      {
        id: "kulso_fal_uj_epulet",
        nev: "Külső fal — új épület (20+ cm szigetelés)",
        leiras: "Passzívház szintű falszerkezet",
        U_ertek_W_m2K: 0.15,
        retegek: [
          { sorrend: 1, anyag: "Gipszkarton", vastagsag_mm: 12.5, lambda_W_mK: 0.25 },
          { sorrend: 2, anyag: "Fa tartó", vastagsag_mm: 50, lambda_W_mK: 0.13 },
          { sorrend: 3, anyag: "Ásványgyapot", vastagsag_mm: 200, lambda_W_mK: 0.035 },
          { sorrend: 4, anyag: "Fa tartó", vastagsag_mm: 50, lambda_W_mK: 0.13 },
          { sorrend: 5, anyag: "Vízszigetelő lemez", vastagsag_mm: 2, lambda_W_mK: 0.23 },
          { sorrend: 6, anyag: "Tetőzsindely", vastagsag_mm: 5, lambda_W_mK: 0.18 },
        ],
      },
      {
        id: "kulso_fal_felujitott",
        nev: "Külső fal — felújított (10 cm EPS)",
        leiras: "Téglafal + hőszigetelés",
        U_ertek_W_m2K: 0.28,
        retegek: [
          { sorrend: 1, anyag: "Gipszkarton", vastagsag_mm: 12.5, lambda_W_mK: 0.25 },
          { sorrend: 2, anyag: "Tégla", vastagsag_mm: 380, lambda_W_mK: 0.60 },
          { sorrend: 3, anyag: "EPS szigetelés", vastagsag_mm: 100, lambda_W_mK: 0.032 },
          { sorrend: 4, anyag: "Diszperziós vakolat", vastagsag_mm: 5, lambda_W_mK: 0.70 },
        ],
      },
      {
        id: "kulso_fal_regi",
        nev: "Külső fal — régi épület (szigeteletlen)",
        leiras: "30 cm tégla, nincs szigetelés",
        U_ertek_W_m2K: 1.45,
        retegek: [
          { sorrend: 1, anyag: "Mészvakolat", vastagsag_mm: 15, lambda_W_mK: 0.70 },
          { sorrend: 2, anyag: "Tégla", vastagsag_mm: 380, lambda_W_mK: 0.80 },
          { sorrend: 3, anyag: "Mészvakolat", vastagsag_mm: 20, lambda_W_mK: 0.70 },
        ],
      },
      {
        id: "kulso_fal_5cm",
        nev: "Külső fal — 5 cm szigetelés",
        leiras: "Téglafal + 5 cm vékony szigetelés",
        U_ertek_W_m2K: 0.65,
        retegek: [
          { sorrend: 1, anyag: "Gipszkarton", vastagsag_mm: 12.5, lambda_W_mK: 0.25 },
          { sorrend: 2, anyag: "Tégla", vastagsag_mm: 380, lambda_W_mK: 0.60 },
          { sorrend: 3, anyag: "EPS szigetelés", vastagsag_mm: 50, lambda_W_mK: 0.032 },
          { sorrend: 4, anyag: "Diszperziós vakolat", vastagsag_mm: 5, lambda_W_mK: 0.70 },
        ],
      },
      {
        id: "kulso_fal_15cm",
        nev: "Külső fal — 15 cm szigetelés",
        leiras: "Téglafal + vastag szigetelés",
        U_ertek_W_m2K: 0.20,
        retegek: [
          { sorrend: 1, anyag: "Gipszkarton", vastagsag_mm: 12.5, lambda_W_mK: 0.25 },
          { sorrend: 2, anyag: "Tégla", vastagsag_mm: 380, lambda_W_mK: 0.60 },
          { sorrend: 3, anyag: "EPS szigetelés", vastagsag_mm: 150, lambda_W_mK: 0.032 },
          { sorrend: 4, anyag: "Diszperziós vakolat", vastagsag_mm: 5, lambda_W_mK: 0.70 },
        ],
      },
    ],
  };

  function calcUValueFromLayers(layers) {
    const R_si = 0.13;
    const R_se = 0.04;
    const R_total =
      R_si +
      layers.reduce((sum, r) => sum + r.vastagsag_mm / 1000 / r.lambda_W_mK, 0) +
      R_se;
    return R_total > 0 ? (1 / R_total) : 0;
  }

  function getStructuresByCategory(kategoria) {
    return LAYERED[kategoria] || [];
  }

  function findStructure(id) {
    for (const kat of Object.values(LAYERED)) {
      const found = kat.find((s) => s.id === id);
      if (found) return found;
    }
    return null;
  }

  function suggestStructureByInsulation(cm) {
    if (cm >= 20) return "kulso_fal_uj_epulet";
    if (cm >= 15) return "kulso_fal_15cm";
    if (cm >= 10) return "kulso_fal_felujitott";
    if (cm >= 5) return "kulso_fal_5cm";
    return "kulso_fal_regi";
  }

  /* -- Hőveszteség számítás -- */
  function calcTransmission(area_m2, U_W_m2K, deltaT_K) {
    return area_m2 * U_W_m2K * deltaT_K;
  }

  function calcVentilation(volume_m3, n_1h, deltaT_K) {
    return 0.34 * volume_m3 * n_1h * deltaT_K;
  }

  /* -- Épületszintű becslés: átlagos U-érték → W/m² fajlagos -- */
  function estimateSpecificHeatLoss(wallU, insulationCm) {
    const ablakU = insulationCm >= 10 ? 0.7 : insulationCm >= 5 ? 1.1 : 2.5;
    const tetoU = insulationCm >= 15 ? 0.12 : insulationCm >= 5 ? 0.2 : 0.5;
    const padloU = insulationCm >= 10 ? 0.28 : 0.4;
    const falfelulet_arany = 0.35;
    const ablakfelulet_arany = 0.15;
    const tetofelulet_arany = 0.25;
    const padlofelulet_arany = 0.25;
    return (
      wallU * falfelulet_arany +
      ablakU * ablakfelulet_arany +
      tetoU * tetofelulet_arany +
      padloU * padlofelulet_arany
    );
  }

  window.HOTECHNIKA = {
    LAYERED,
    calcUValueFromLayers,
    getStructuresByCategory,
    findStructure,
    suggestStructureByInsulation,
    calcTransmission,
    calcVentilation,
    estimateSpecificHeatLoss,
  };
})();
