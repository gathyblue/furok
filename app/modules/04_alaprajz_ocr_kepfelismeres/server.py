import io
import math
import re
from html import escape
from typing import Any, Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from pydantic import BaseModel

try:
    import fitz
except Exception:
    fitz = None


app = FastAPI(title="HVAC Floorplan OCR API", version="0.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class VectorizeRequest(BaseModel):
    walls: list[dict]
    labels: list[dict]


_ocr_reader = None


def _get_ocr_reader():
    global _ocr_reader
    if _ocr_reader is None:
        try:
            import easyocr
        except ImportError as exc:
            raise HTTPException(
                status_code=500,
                detail="Az easyocr nincs telepítve. Futtasd: pip install -r requirements.txt",
            ) from exc

        _ocr_reader = easyocr.Reader(["hu", "en"], gpu=False, verbose=False)

    return _ocr_reader


def _load_image_from_bytes(
    data: bytes,
    filename: str,
    content_type: Optional[str] = None,
) -> Image.Image:
    lower_filename = (filename or "").lower()
    lower_content_type = (content_type or "").lower()

    if lower_filename.endswith(".pdf") or "pdf" in lower_content_type:
        if fitz is None:
            raise HTTPException(
                status_code=500,
                detail="PDF feldolgozáshoz a pymupdf nincs telepítve.",
            )

        doc = fitz.open(stream=data, filetype="pdf")
        page = doc[0]
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        image = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
        doc.close()
        return image

    try:
        return Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as exc:
        raise HTTPException(
            status_code=415,
            detail="Nem támogatott fájl. Kép vagy PDF szükséges.",
        ) from exc


def _normalize_hu(value: str) -> str:
    table = str.maketrans(
        {
            "á": "a",
            "é": "e",
            "í": "i",
            "ó": "o",
            "ö": "o",
            "ő": "o",
            "ú": "u",
            "ü": "u",
            "ű": "u",
            "Á": "a",
            "É": "e",
            "Í": "i",
            "Ó": "o",
            "Ö": "o",
            "Ő": "o",
            "Ú": "u",
            "Ü": "u",
            "Ű": "u",
        }
    )

    value = value.lower().translate(table)
    value = value.replace("m²", "m2")
    value = value.replace("négyzetméter", "negyzetmeter")
    value = value.replace(" ", "")
    return value


def _clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def _first_float(patterns: list[str], text: str) -> Optional[float]:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return float(match.group(1).replace(",", "."))
    return None


def _parse_hints(text: str, filename: str = "") -> dict[str, Any]:
    combined = f"{filename}\n{text}"
    normalized = _normalize_hu(combined)
    hints: dict[str, Any] = {}

    area = _first_float(
        [
            r"(?:alapterulet|terulet)?\s*[:=]?\s*(\d{1,3}[.,]\d{1,2})\s*(?:m2|nm|negyzetmeter)",
            r"(\d{1,3}[.,]\d{1,2})\s*(?:m2|nm|negyzetmeter)",
        ],
        normalized,
    )
    if area:
        hints["area_m2"] = area

    height = _first_float(
        [
            r"belmagassag\s*[:=]?\s*(\d(?:[.,]\d)?)\s*m",
            r"\bh\s*[:=]?\s*(\d(?:[.,]\d)?)\s*m",
        ],
        normalized,
    )
    if height:
        hints["heated_height_m"] = height

    q_val = _first_float(
        [
            r"(?:q|hovezteseg)\s*[:=]?\s*(\d+(?:[.,]\d+)?)",
        ],
        normalized,
    )
    if q_val:
        hints["q_w_m3k"] = q_val

    n_val = _first_float(
        [
            r"(?:infiltracio|n)\s*[:=]?\s*(\d+(?:[.,]\d+)?)",
        ],
        normalized,
    )
    if n_val:
        hints["infiltration_n"] = n_val

    year = _first_float([r"\b(19\d{2}|20\d{2})\b"], normalized)
    if year and 1900 <= year <= 2100:
        hints["construction_year"] = int(year)

    if "szigeteletlen" in normalized or "noszig" in normalized:
        hints["wall_structure"] = "szigeteletlen tégla fal"
        hints["insulation_cm"] = 0
    else:
        for cm in [20, 15, 10, 5]:
            if f"{cm}cm" in normalized or f"{cm}cmm" in normalized:
                hints["insulation_cm"] = cm
                hints["wall_structure"] = f"30 cm tégla + {cm} cm EPS"
                break

    if "padlofutes" in normalized or "padlofutes" in normalized:
        hints["emitter_hint"] = "padlo"
    elif "radiator" in normalized:
        hints["emitter_hint"] = "radiator"

    if "muanyag" in normalized or "pvc" in normalized:
        hints["window_note"] = "műanyag nyílászáró"
    elif "fa" in normalized and ("ablak" in normalized or "nyilaszaro" in normalized):
        hints["window_note"] = "régi fa nyílászáró"

    return hints


def _preprocess_for_ocr(bgr_image: np.ndarray) -> tuple[np.ndarray, float]:
    height, width = bgr_image.shape[:2]
    scale = 2.0 if max(height, width) < 1800 else 1.0

    resized = cv2.resize(
        bgr_image,
        None,
        fx=scale,
        fy=scale,
        interpolation=cv2.INTER_CUBIC,
    )

    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    gray = cv2.fastNlMeansDenoising(gray, None, 10, 7, 21)

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    gray = clahe.apply(gray)

    return gray, scale


def _bbox_to_rect(bbox: list[list[float]], scale: float) -> dict[str, Any]:
    points = np.asarray(bbox, dtype=float) / float(scale)
    xs = points[:, 0]
    ys = points[:, 1]

    x = float(xs.min())
    y = float(ys.min())
    w = float(xs.max() - xs.min())
    h = float(ys.max() - ys.min())

    return {
        "x": round(x, 1),
        "y": round(y, 1),
        "width": round(w, 1),
        "height": round(h, 1),
        "center_x": round(float(xs.mean()), 1),
        "center_y": round(float(ys.mean()), 1),
        "bbox": [[round(float(px), 1), round(float(py), 1)] for px, py in points],
    }


def _detect_text(image_rgb: Image.Image) -> tuple[list[dict[str, Any]], float]:
    bgr = cv2.cvtColor(np.array(image_rgb), cv2.COLOR_RGB2BGR)
    ocr_image, scale = _preprocess_for_ocr(bgr)

    reader = _get_ocr_reader()
    raw_results = reader.readtext(
        ocr_image,
        detail=1,
        paragraph=False,
        batch_size=4,
        workers=0,
    )

    records: list[dict[str, Any]] = []

    for bbox, text, confidence in raw_results:
        text = _clean_text(text)
        if not text:
            continue

        rect = _bbox_to_rect(bbox, scale)
        records.append(
            {
                "text": text,
                "normalized": _normalize_hu(text),
                "confidence": round(float(confidence), 3),
                **rect,
            }
        )

    return records, scale


def _line_length(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.hypot(x2 - x1, y2 - y1)


def _merge_walls(walls: list[dict[str, Any]]) -> list[dict[str, Any]]:
    merged: list[dict[str, Any]] = []

    for wall in walls:
        angle_bucket = round(wall["angle_deg"] / 10.0) * 10.0
        mid_x = (wall["x1"] + wall["x2"]) / 2.0
        mid_y = (wall["y1"] + wall["y2"]) / 2.0
        key = (
            angle_bucket,
            round(mid_x / 25.0) * 25.0,
            round(mid_y / 25.0) * 25.0,
        )

        found = False

        for existing in merged:
            if existing["_key"] == key:
                existing["x1"] = min(existing["x1"], wall["x1"])
                existing["y1"] = min(existing["y1"], wall["y1"])
                existing["x2"] = max(existing["x2"], wall["x2"])
                existing["y2"] = max(existing["y2"], wall["y2"])
                existing["length"] = _line_length(
                    existing["x1"],
                    existing["y1"],
                    existing["x2"],
                    existing["y2"],
                )
                found = True
                break

        if not found:
            wall["_key"] = key
            merged.append(wall)

    for wall in merged:
        wall.pop("_key", None)

    return merged


def _detect_walls(bgr_image: np.ndarray) -> list[dict[str, Any]]:
    gray = cv2.cvtColor(bgr_image, cv2.COLOR_BGR2GRAY)
    gray = cv2.medianBlur(gray, 3)

    edges = cv2.Canny(gray, 50, 150, apertureSize=3)
    kernel = np.ones((3, 3), np.uint8)
    edges = cv2.dilate(edges, kernel, iterations=1)

    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180,
        threshold=90,
        minLineLength=80,
        maxLineGap=12,
    )

    if lines is None:
        return []

    walls: list[dict[str, Any]] = []

    for line in lines:
        x1, y1, x2, y2 = [int(v) for v in line[0]]
        length = _line_length(x1, y1, x2, y2)

        if length < 80:
            continue

        angle_deg = math.degrees(math.atan2(y2 - y1, x2 - x1))
        if angle_deg < 0:
            angle_deg += 180

        walls.append(
            {
                "x1": x1,
                "y1": y1,
                "x2": x2,
                "y2": y2,
                "length": round(length, 1),
                "angle_deg": round(angle_deg, 2),
                "type": "wall_candidate",
            }
        )

    return _merge_walls(walls)


ROOM_VARIANTS = {
    "nappali": ["nappali"],
    "konyha": ["konyha"],
    "furdoszoba": ["furdo", "furdoszoba", "wc"],
    "halo": ["halo", "haloszoba"],
    "eloszoba": ["eloszoba", "elo"],
    "kamra": ["kamra"],
    "tarolo": ["tarolo"],
    "kozlekedo": ["kozlekedo"],
    "gardrob": ["gardrob"],
    "mosokonyha": ["mosokonyha"],
    "etkezo": ["etkezo"],
    "szoba": ["szoba"],
    "iroda": ["iroda"],
}

ROOM_DISPLAY = {
    "nappali": "nappali",
    "konyha": "konyha",
    "furdoszoba": "fürdő",
    "halo": "háló",
    "eloszoba": "előszoba",
    "kamra": "kamra",
    "tarolo": "tároló",
    "kozlekedo": "közlekedő",
    "gardrob": "gardrób",
    "mosokonyha": "mosókonyha",
    "etkezo": "étkező",
    "szoba": "szoba",
    "iroda": "iroda",
}


def _room_name_from_text(text: str) -> Optional[str]:
    normalized = _normalize_hu(text)

    matches = []

    for room_key, variants in ROOM_VARIANTS.items():
        if any(variant in normalized for variant in variants):
            matches.append(room_key)

    if not matches:
        return None

    return max(matches, key=len)


def _extract_rooms(texts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rooms: list[dict[str, Any]] = []
    seen: set[str] = set()

    for record in texts:
        room_key = _room_name_from_text(record["text"])

        if room_key is None or room_key in seen:
            continue

        seen.add(room_key)
        rooms.append(
            {
                "text": ROOM_DISPLAY[room_key],
                "x": record["center_x"],
                "y": record["center_y"],
                "confidence": record["confidence"],
                "source_text": record["text"],
            }
        )

    return rooms


def _to_float(value: str) -> float:
    return float(value.replace(",", "."))


def _extract_measurements(texts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    measurements: list[dict[str, Any]] = []

    for record in texts:
        text = record["text"]
        normalized = _normalize_hu(text)

        dimension_match = re.search(
            r"(?P<a>\d{1,3}[.,]\d{1,2})\s*(?:x|×)\s*(?P<b>\d{1,3}[.,]\d{1,2})(?:\s*m)?",
            normalized,
        )

        if dimension_match:
            width_m = _to_float(dimension_match.group("a"))
            height_m = _to_float(dimension_match.group("b"))

            measurements.append(
                {
                    "text": text,
                    "type": "room_dimension",
                    "width_m": round(width_m, 2),
                    "height_m": round(height_m, 2),
                    "area_m2": round(width_m * height_m, 2),
                    "x": record["center_x"],
                    "y": record["center_y"],
                    "confidence": record["confidence"],
                }
            )
            continue

        area_match = re.search(
            r"(?P<area>\d{1,3}[.,]\d{1,2})\s*(?:m2|nm|negyzetmeter)",
            normalized,
        )

        if area_match and (
            "alapterulet" in normalized or "m2" in normalized or "nm" in normalized
        ):
            area_m2 = _to_float(area_match.group("area"))
            measurements.append(
                {
                    "text": text,
                    "type": "area",
                    "area_m2": round(area_m2, 2),
                    "x": record["center_x"],
                    "y": record["center_y"],
                    "confidence": record["confidence"],
                }
            )

    return measurements


def _walls_bbox(walls: list[dict[str, Any]]) -> Optional[dict[str, float]]:
    if not walls:
        return None

    xs = []
    ys = []

    for wall in walls:
        xs.extend([wall["x1"], wall["x2"]])
        ys.extend([wall["y1"], wall["y2"]])

    min_x = min(xs)
    max_x = max(xs)
    min_y = min(ys)
    max_y = max(ys)

    return {
        "min_x": min_x,
        "min_y": min_y,
        "width_px": max_x - min_x,
        "height_px": max_y - min_y,
        "pixel_area": (max_x - min_x) * (max_y - min_y),
    }


def _confidence_score(
    building_data: dict[str, Any],
    walls: list[dict[str, Any]],
    rooms: list[dict[str, Any]],
    measurements: list[dict[str, Any]],
) -> float:
    score = 0.0

    if building_data.get("area_m2") is not None:
        score += 0.25

    score += min(0.25, len(walls) * 0.012)
    score += min(0.25, len(rooms) * 0.06)
    score += min(0.15, len(measurements) * 0.04)

    if any(
        building_data.get(key) is not None
        for key in [
            "heated_height_m",
            "wall_structure",
            "emitter_hint",
            "window_note",
        ]
    ):
        score += 0.10

    return round(min(0.95, score), 2)


def _professional_tips(
    building_data: dict[str, Any],
    texts: list[dict[str, Any]],
    rooms: list[dict[str, Any]],
    walls: list[dict[str, Any]],
) -> list[str]:
    tips: list[str] = []

    if not texts:
        tips.append(
            "Az OCR nem talált feliratot. Ellenőrizd a kép minőségét, kontrasztot és felbontást."
        )

    if not rooms:
        tips.append(
            "Nem találtam helyiségnevet. A feliratok valószínűleg rosszul lettek kiolvasva vagy nem szabványosak."
        )

    if not walls:
        tips.append(
            "Nem találtam falvonalat. Próbálj fekete-fehér, nagy kontrasztú alaprajzot feltölteni."
        )

    if building_data.get("area_m2") is None:
        tips.append(
            "Az alapterületet a terv méretaránya vagy a helyiségméretek alapján pontosítani kell."
        )

    if building_data.get("wall_structure") is None:
        tips.append(
            "A falszerkezet és szigetelés nincs felismerve, ezt HVAC méretezéshez manuálisan ellenőrizd."
        )

    if not tips:
        tips.append(
            "A felismert feliratok, méretek és falvonalak alapján az adatok használhatók előzetes HVAC becslésre."
        )

    return tips


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": "0.3.0"}


@app.post("/api/ocr/analyze")
async def analyze_floorplan(file: UploadFile = File(...)) -> dict:
    filename = file.filename or "unknown"
    data = await file.read()

    if not data:
        raise HTTPException(status_code=400, detail="Üres fájlt kaptam.")

    image = _load_image_from_bytes(data, filename, file.content_type)
    bgr = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)

    texts, ocr_scale = _detect_text(image)
    walls = _detect_walls(bgr)
    rooms = _extract_rooms(texts)
    measurements = _extract_measurements(texts)

    ocr_blob = "\n".join(record["text"] for record in texts)
    hints = _parse_hints(ocr_blob, filename)

    dimension_area_sum = sum(
        measurement["area_m2"]
        for measurement in measurements
        if measurement.get("type") == "room_dimension"
    )

    area_m2 = hints.get("area_m2")
    if area_m2 is None and dimension_area_sum > 0:
        area_m2 = round(dimension_area_sum, 1)

    building_data = {
        "area_m2": area_m2,
        "heated_height_m": hints.get("heated_height_m"),
        "wall_structure": hints.get("wall_structure"),
        "insulation_cm": hints.get("insulation_cm"),
        "q_w_m3k": hints.get("q_w_m3k"),
        "infiltration_n": hints.get("infiltration_n"),
        "room_count": len(rooms),
        "rooms": [room["text"] for room in rooms],
        "construction_year": hints.get("construction_year"),
        "emitter_hint": hints.get("emitter_hint"),
        "window_note": hints.get("window_note"),
        "confidence": 0.0,
    }

    building_data["confidence"] = _confidence_score(
        building_data,
        walls,
        rooms,
        measurements,
    )

    walls_bbox = _walls_bbox(walls)

    extracted_fields = [
        key
        for key, value in building_data.items()
        if value is not None and value != "" and key != "confidence"
    ]

    return {
        "filename": filename,
        "status": "analysis-complete",
        "building_data": building_data,
        "extracted_fields": extracted_fields,
        "professional_tips": _professional_tips(building_data, texts, rooms, walls),
        "labels": rooms,
        "walls": walls[:200],
        "texts": texts,
        "measurements": measurements,
        "diagnostics": {
            "pipeline": "easyocr + opencv-hough",
            "image_width": image.width,
            "image_height": image.height,
            "ocr_scale": ocr_scale,
            "ocr_text_count": len(texts),
            "wall_count": len(walls),
            "measurement_count": len(measurements),
            "walls_bbox": walls_bbox,
        },
    }


@app.post("/api/vectorize/plan")
def vectorize_floorplan(payload: VectorizeRequest) -> dict:
    wall_lines = []

    for wall in payload.walls:
        wall_lines.append(
            f'<line x1="{wall["x1"]}" y1="{wall["y1"]}" '
            f'x2="{wall["x2"]}" y2="{wall["y2"]}" '
            f'stroke="#111" stroke-width="2" />'
        )

    texts = []

    for label in payload.labels:
        texts.append(
            f'<text x="{label["x"]}" y="{label["y"]}" '
            f'font-size="11" fill="#333">'
            f"{escape(str(label['text']))}"
            f"</text>"
        )

    coords = []

    for wall in payload.walls:
        coords.extend([wall["x1"], wall["y1"], wall["x2"], wall["y2"]])

    for label in payload.labels:
        coords.extend([label["x"], label["y"]])

    if coords:
        width = max(440, int(max(coords[0::2]) + 40))
        height = max(340, int(max(coords[1::2]) + 40))
    else:
        width = 440
        height = 340

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'width="{width}" height="{height}" viewBox="0 0 {width} {height}">'
        '<rect width="100%" height="100%" fill="#fafafa"/>'
        + "".join(wall_lines)
        + "".join(texts)
        + "</svg>"
    )

    return {"status": "ok", "svg": svg}
