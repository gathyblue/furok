# Alaprajz OCR es vektorizalas backend (vaz)

Ez a modul FastAPI alapokra epitett backend vazat ad:

- `POST /api/ocr/analyze`: OCR + alaprajz elemek felismerese (jelenleg mock).
- `POST /api/vectorize/plan`: felismert elemekbol egyszeru SVG terv vaz keszitese.

## Cel

- Alaprajz kep/PDF feltoltes
- Feliratok OCR-rel kiolvasasa
- Falak/nyilaszarok/helyisegek geometriainak detektalasa
- Vektoros ujrarajzolhato kimenet (`svg`)

## Inditas

```bash
cd app/modules/04_alaprajz_ocr_kepfelismeres
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --reload --port 8080
```

## Megjegyzes

Jelenleg a detektalas mock adatokat ad vissza.
Kovetkezo lepes:

- OCR engine: Tesseract/PaddleOCR
- Kepfeldolgozas: OpenCV
- Geometria postprocess: shapely
