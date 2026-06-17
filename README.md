# HVAC - hőszivattyús előméretező

## Mit tud most

- Automatikus OCR futtatás alaprajz-feltöltéskor
- OCR eredményből automatikus `alapterület` és `falszerkezet` kitöltés
- 3 párhuzamos hőigény számítás összehasonlítása:
  - alapterület + szigetelés
  - éves gázfogyasztásból visszaszámolás
  - tanúsítvány-jellegű térfogat alapú (`q`, infiltráció, `A*h`, DeltaT)
- Hőleadó választás:
  - padlófűtés (35 C)
  - radiátor (55 C)
- Több készülékes dinamikus ajánló (környező teljesítményű modellek)
- Automatikus visszaellenőrzés és fejlesztési javaslatok

## Futtatás

### UI
- Nyisd meg: `app/ui/index.html`

### OCR backend
```bash
cd app/modules/04_alaprajz_ocr_kepfelismeres
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --reload --port 8080
```

## Tiszta modulstruktúra

- `app/modules/01_hoszivattyus_ingatlan_alapadatok`
  - `README.md`
  - `szamitasi_modok/default_parameters.json`
- `app/modules/02_hoszivattyu_adatbazis_es_ajanlo`
  - `README.md`
  - `heat_pumps_database.json`
- `app/modules/04_alaprajz_ocr_kepfelismeres`
  - `README.md`
  - `requirements.txt`
  - `server.py`
- `app/ui`
  - `index.html`
  - `styles.css`
  - `app.js`
  - `heat-pumps-db.js`

## Adatbázis tartalom (javított méretskála)

- Panasonic M-Gen: 5, 9, 12, 16 kW (nincs 7 kW)
- Panasonic K-Gen: 5, 7, 9, 12, 16 kW
- Panasonic **K-Gen T-Cap** (kiemelt): 5, 7, 9, 12, 16 kW
- Midea Nature: 4, 6, 8, 10, 12, 14, 16 kW (nincs 7 kW)
- Midea M-Thermal R290: 5, 8, 10, 12, 14, 16 kW
- Fisher AquaNova: 5, 7, 8, 10, 12, 14, 16 kW (nincs 9 kW)
- Pontok: 35/55 °C előremenő, -7/-10/-15 °C külső, kapacitás + COP
- Ajánló: a kiválasztott hőleadó oldali adat kiemelve, T-Cap badge-dzsel
