# 00. Hőtechnikai Számítás Modul

WinWatt és Auricon szintű, MSZ EN 12831-1:2017 szabvány szerinti hőtechnikai számítások és épületenergetikai tanúsítvány készítés.

## Modul Áttekintés

Ez a modul pontos, szabvány alapú hőtechnikai számításokat végez, amelyek kompatibilisek a WinWatt és Auricon szoftverekkel. A rendszer dinamikus és rugalmas, lehetővé téve a rétegek testreszabását és a szerkezetek módosítását.

## Fájlstruktúra

```
00_hotechnikai_szamitas/
├── README.md
├── hotechnikai_szamitas.py          # Fő hőtechnikai számítás modul
├── szabványok/
│   └── MSZ_EN_12831-1_2017.md      # Hőszámítási szabvány dokumentáció
├── rétegregrendek/
│   └── javasolt_retegregrendek.json # Javasolt rétegregrendek adatbázis
└── energetikai_tanúsítvány/
    └── energetikai_tanusitany.py    # Épületenergetikai tanúsítvány modul
```

## Fő Funkciók

### 1. Hőtechnikai Számítások (`hotechnikai_szamitas.py`)

**MSZ EN 12831-1:2017 szabvány szerinti számítások:**

- **Transzmissziós hőveszteség számítása** (ΦT,build)
  - ΦT,build = Σ (A × U × ΔT) × (1 - β)
  - A: Határoló felület területe [m²]
  - U: Hőátadási tényező [W/(m²·K)]
  - ΔT: Hőmérséklet-különbség [K]
  - β: Hőnyereség tényező

- **Ventilációs hőveszteség számítása** (ΦV,build)
  - ΦV,build = 0,34 × V × n × ΔT
  - V: Fűtött térfogat [m³]
  - n: Légcsereszám [1/h]
  - ΔT: Hőmérséklet-különbség [K]

- **Fűtési hőszükséglet számítása** (ΦHL,build)
  - ΦHL,build = ΦT,build + ΦV,build

- **Helyiségenkénti hőszükséglet számítása**

**Fő osztályok:**

- `Reteg`: Réteg adatai (anyag, vastagság, lambda érték)
- `Szerkezet`: Épületszerkezet adatai (rétegek, U-érték)
- `Helyiseg`: Helyiség adatai (terület, magasság, hőmérséklet)
- `Felulet`: Határoló felület adatai (típus, terület, orientáció)
- `Epulet`: Épület adatai (klíma, fűtési rendszer)
- `HotechnikaiSzamitas`: Számítások végrehajtása
- `SzerkezetTarolo`: Szerkezetek tárolása és kezelése

### 2. Rétegregrendek (`rétegregrendek/javasolt_retegregrendek.json`)

**Javasolt rétegregrendek kategóriák:**

- **Falak**: Külső falak, belső falak (új épület, felújított, régi)
- **Tetők**: Lapostetők, magastetők (új épület, felújított)
- **Padlók**: Födém alatti, föld feletti padlók
- **Ablakok**: Kétrétegű, háromrétegű ablakok
- **Ajtók**: Bejárati ajtók

**Minden szerkezet tartalmazza:**
- Rétegek listája (sorrend, anyag, vastagság, lambda érték)
- Össz vastagság
- Számított U-érték
- Alkalmazási területek

**Szerkeszthetőség:**
- Rétegek hozzáadása/törlése/módosítása
- U-érték automatikus újraszámítása
- Egyedi szerkezetek létrehozása

### 3. Épületenergetikai Tanúsítvány (`energetikai_tanusitany.py`)

**7/2006. (V. 24.) TNM rendelet és 176/2019. (X. 14.) Korm. rendelet szerint:**

- **Épület kategóriák**: Lakóépület, irodaépület, középület, oktatási épület
- **Osztályozás**: AA+ → I (AA+, AA, A, B, C, D, E, F, G, I)
- **CO₂ kibocsátás számítása**
- **Tanúsítvány generálása**
- **JSON export**

**Fő osztályok:**

- `EnergetikaiAdatok`: Épületenergetikai adatok
- `CO2Kibocsatas`: CO₂ kibocsátási adatok
- `Tanusitvany`: Épületenergetikai tanúsítvány
- `EnergetikaiOsztalyozo`: Osztályozás végrehajtása
- `TanusitvanyGenerator`: Tanúsítvány generálása

## Használat

### Példa: Hőtechnikai számítás

```python
from hotechnikai_szamitas import (
    HotechnikaiSzamitas, Epulet, Helyiseg, Felulet, SzerkezetTarolo
)

# Szerkezetek betöltése
szerkezet_tarolo = SzerkezetTarolo("retegregrendek/javasolt_retegregrendek.json")

# Épület létrehozása
epulet = Epulet(
    azonosito="epulet_001",
    nev="Családi ház",
    cim="Budapest, Fő utca 1.",
    epitesi_mod="új építés",
    epulet_tipus="lakóépület"
)

# Helyiségek hozzáadása
epulet.helyisegek["nappali"] = Helyiseg(
    azonosito="nappali",
    nev="Nappali",
    terulet_m2=35.0,
    magassag_m=2.8
)

# Szerkezetek hozzáadása
kulso_fal = szerkezet_tarolo.get_szerkezet("falak", "kulso_fal_uj_epulet")
if kulso_fal:
    epulet.szerkezetek["kulso_fal_uj"] = kulso_fal

# Felületek hozzáadása
epulet.feluletek.append(Felulet(
    azonosito="fal_nappali",
    szerkezet_azonosito="kulso_fal_uj",
    helyiseg_azonosito="nappali",
    felulet_tipus="fal",
    terulet_m2=20.0,
    orientacio="É"
))

# Számítás elvégzése
szamitas = HotechnikaiSzamitas(epulet)
eredmenyek = szamitas.szamit_futesi_hoszukselet()

print(f"Összes fűtési hőszükséglet: {eredmenyek['ossz_futesi_hoszukselet']:.2f} W")
print(f"Transzmissziós hőveszteség: {eredmenyek['transzmisszios_resz']:.2f} W")
print(f"Ventilációs hőveszteség: {eredmenyek['ventilacios_resz']:.2f} W")
```

### Példa: Épületenergetikai tanúsítvány

```python
from energetikai_tanusitany import (
    TanusitvanyGenerator, EnergetikaiAdatok, EpuletKategoria
)

# Energetikai adatok létrehozása
energetikai_adatok = EnergetikaiAdatok(
    epulet_kategoria=EpuletKategoria.LAKOEPULET,
    brutto_terulet_m2=120.0,
    futesi_homerseklet_C=20.0,
    hasznalati_melegviz_homerseklet_C=55.0,
    futesi_rendszer="hőszivattyú",
    futesi_hatasfok=3.5,
    futesi_energiafogyasztas_kWh_year=8000.0,
    hasznalati_melegviz_rendszer="hőszivattyú",
    hasznalati_melegviz_energiafogyasztas_kWh_year=2500.0,
    villamos_energiafogyasztas_kWh_year=3500.0,
    megujulo_energia_resz=0.15
)

# Tanúsítvány generálása
generator = TanusitvanyGenerator()
tanusitvany = generator.general_tanusitvany(
    epulet_cim="Budapest, Fő utca 1.",
    epulet_kategoria=EpuletKategoria.LAKOEPULET,
    brutto_terulet_m2=120.0,
    epitesi_ev=2020,
    energetikai_adatok=energetikai_adatok,
    tanusito_nev="Kovács János",
    tanusito_engedely_szam="HET-123456"
)

# Eredmények kiírása
print(f"Energetikai osztály: {tanusitvany.energetikai_osztaly.value}")
print(f"Fajlagos energiafogyasztás: {tanusitvany.energetikai_adatok.fajlagos_energiafogyasztas_kWh_m2_year:.2f} kWh/(m²·év)")
print(f"Összes CO₂ kibocsátás: {tanusitvany.CO2_kibocsatas.ossz_CO2_kg_year:.2f} kg/év")
```

### Példa: Rétegek szerkesztése

```python
from hotechnikai_szamitas import Szerkezet, Reteg, SzerkezetTarolo

# Szerkezet betöltése
tarolo = SzerkezetTarolo("retegregrendek/javasolt_retegregrendek.json")
szerkezet = tarolo.get_szerkezet("falak", "kulso_fal_uj_epulet")

# Új réteg hozzáadása
uj_reteg = Reteg(
    sorrend=7,
    anyag="Külső vakolat",
    vastagsag_mm=15,
    lambda_W_mK=0.70,
    szerkezet="külső burkolat"
)
szerkezet.hozzaad_reteg(uj_reteg)

# Réteg módosítása
modositott_reteg = Reteg(
    sorrend=3,
    anyag="Ásványgyapot szigetelés",
    vastagsag_mm=250,  # Megnövelt vastagság
    lambda_W_mK=0.035,
    szerkezet="szigetelés"
)
szerkezet.modosit_reteg(3, modositott_reteg)

# U-érték automatikus újraszámítása
print(f"Új U-érték: {szerkezet.U_ertek_W_m2K:.3f} W/(m²·K)")
```

## Szabványok

### MSZ EN 12831-1:2017
- Épületek fűtési rendszerei - Eljárások a fűtési hőszükséglet számítására
- Helyiségenkénti hőszükséglet számítása
- Transzmissziós és ventilációs hőveszteség számítása

### 7/2006. (V. 24.) TNM rendelet
- Épületek energetikai jellemzőinek meghatározása
- Hőátadási tényezők határértékei

### 176/2019. (X. 14.) Korm. rendelet
- Épületenergetikai tanúsítvány kiállításának szabályai
- Osztályozási határértékek

## Előnyök

1. **Pontosság**: WinWatt és Auricon szintű számítások
2. **Szabványosság**: MSZ EN 12831-1:2017 szerinti számítások
3. **Rugalmasság**: Szerkeszthető rétegek és szerkezetek
4. **Dinamikusság**: Automatikus U-érték számítás
5. **Komplexitás**: Hőtechnikai és energetikai tanúsítvány egy modulban
6. **Bővíthetőség**: Egyedi szerkezetek és anyagok hozzáadása

## Integráció

Ez a modul integrálható a meglévő HVAC rendszerbe:

1. **OCR modul**: Alaprajz-felismerésből automatikus helyiség és felület kinyerés
2. **Hőszivattyú modul**: Fűtési hőszükséglet alapján hőszivattyú ajánlás
3. **UI modul**: Felhasználói felület a számításokhoz

## Jövőbeli Fejlesztések

- [ ] 3D hőszimuláció
- [ ] Napi hőszükséglet számítás
- [ ] Hűtési igény számítás
- [ ] Megújuló energia optimalizálás
- [ ] Költség-optimalizálás
- [ ] PDF tanúsítvány export

## Licenc és Felhasználás

Ez a modul oktatási és tervezési célokra készült. A használata során a vonatkozó magyar szabványokat és rendeleteket kell figyelembe venni.
