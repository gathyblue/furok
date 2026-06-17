"""
Épületenergetikai tanúsítvány modul
7/2006. (V. 24.) TNM rendelet és 176/2019. (X. 14.) Korm. rendelet szerint
"""

import json
from typing import Dict, List, Optional
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum


class EpuletKategoria(Enum):
    """Épület kategóriák"""
    LAKOEPULET = "lakóépület"
    IRODAEPULET = "irodaépület"
    KOZEPULET = "középület"
    OKTATASI_EPULET = "oktatási épület"
    EGYEB = "egyéb"


class Osztalyozas(Enum):
    """Épületenergetikai osztályozás"""
    AA_PLUS = "AA+"
    AA = "AA"
    A = "A"
    B = "B"
    C = "C"
    D = "D"
    E = "E"
    F = "F"
    G = "G"
    I = "I"


@dataclass
class EnergetikaiAdatok:
    """Épületenergetikai adatok"""
    epulet_kategoria: EpuletKategoria
    brutto_terulet_m2: float
    futesi_homerseklet_C: float
    hasznalati_melegviz_homerseklet_C: float
    
    # Fűtési adatok
    futesi_rendszer: str
    futesi_hatasfok: float
    futesi_energiafogyasztas_kWh_year: float
    
    # Használati melegvíz adatok
    hasznalati_melegviz_rendszer: str
    hasznalati_melegviz_energiafogyasztas_kWh_year: float
    
    # Hűtési adatok (ha van)
    hutesi_rendszer: str = ""
    hutesi_energiafogyasztas_kWh_year: float = 0.0
    
    # Villamos energia
    villamos_energiafogyasztas_kWh_year: float = 0.0
    
    # Megújuló energia
    megujulo_energia_resz: float = 0.0
    
    @property
    def osszenergiafogyasztas_kWh_year(self) -> float:
        """Összes energiafogyasztás [kWh/év]"""
        return (
            self.futesi_energiafogyasztas_kWh_year +
            self.hasznalati_melegviz_energiafogyasztas_kWh_year +
            self.hutesi_energiafogyasztas_kWh_year +
            self.villamos_energiafogyasztas_kWh_year
        )
    
    @property
    def fajlagos_energiafogyasztas_kWh_m2_year(self) -> float:
        """Fajlagos energiafogyasztás [kWh/(m²·év)]"""
        if self.brutto_terulet_m2 > 0:
            return self.osszenergiafogyasztas_kWh_year / self.brutto_terulet_m2
        return 0.0


@dataclass
class CO2Kibocsatas:
    """CO₂ kibocsátási adatok"""
    futesi_CO2_kg_year: float
    hasznalati_melegviz_CO2_kg_year: float
    hutesi_CO2_kg_year: float = 0.0
    villamos_CO2_kg_year: float = 0.0
    
    @property
    def ossz_CO2_kg_year(self) -> float:
        """Összes CO₂ kibocsátás [kg/év]"""
        return (
            self.futesi_CO2_kg_year +
            self.hasznalati_melegviz_CO2_kg_year +
            self.hutesi_CO2_kg_year +
            self.villamos_CO2_kg_year
        )


@dataclass
class Tanusitvany:
    """Épületenergetikai tanúsítvány"""
    tanusitvany_szam: str
    kiadas_datuma: datetime
    ervenyesseg_vege: datetime
    
    # Épület adatok
    epulet_cim: str
    epulet_kategoria: EpuletKategoria
    brutto_terulet_m2: float
    epitesi_ev: int
    
    # Energetikai adatok
    energetikai_adatok: EnergetikaiAdatok
    CO2_kibocsatas: CO2Kibocsatas
    
    # Osztályozás
    energetikai_osztaly: Osztalyozas
    
    # Tanúsító adatok
    tanusito_nev: str
    tanusito_engedely_szam: str
    
    # Megjegyzések
    megjegyzesek: List[str] = field(default_factory=list)


class EnergetikaiOsztalyozo:
    """Épületenergetikai osztályozás végrehajtása"""
    
    # Határértékek lakóépületek számára [kWh/(m²·év)]
    LAKOEPULET_HATARERTEKEK = {
        Osztalyozas.AA_PLUS: 0,
        Osztalyozas.AA: 50,
        Osztalyozas.A: 75,
        Osztalyozas.B: 100,
        Osztalyozas.C: 130,
        Osztalyozas.D: 160,
        Osztalyozas.E: 200,
        Osztalyozas.F: 250,
        Osztalyozas.G: 300,
        Osztalyozas.I: 301  # I = inkompatibilis
    }
    
    # Határértékek irodaépületek számára [kWh/(m²·év)]
    IRODAEPULET_HATARERTEKEK = {
        Osztalyozas.AA_PLUS: 0,
        Osztalyozas.AA: 80,
        Osztalyozas.A: 110,
        Osztalyozas.B: 140,
        Osztalyozas.C: 180,
        Osztalyozas.D: 220,
        Osztalyozas.E: 270,
        Osztalyozas.F: 330,
        Osztalyozas.G: 400,
        Osztalyozas.I: 401
    }
    
    # CO₂ kibocsátási tényezők [kg CO₂/kWh]
    CO2_TENYEZOK = {
        'földgáz': 0.202,
        'távhő': 0.250,
        'villamos energia': 0.236,
        'fa': 0.0,
        'napenergia': 0.0,
        'hőszivattyú': 0.085
    }
    
    @classmethod
    def osztalyoz(cls, adatok: EnergetikaiAdatok) -> Osztalyozas:
        """Épület osztályozása a fajlagos energiafogyasztás alapján"""
        fajlagos = adatok.fajlagos_energiafogyasztas_kWh_m2_year
        
        if adatok.epulet_kategoria == EpuletKategoria.LAKOEPULET:
            hatarertekek = cls.LAKOEPULET_HATARERTEKEK
        else:
            hatarertekek = cls.IRODAEPULET_HATARERTEKEK
        
        # Osztály meghatározása
        for osztaly, hatar in sorted(hatarertekek.items(), key=lambda x: x[1]):
            if fajlagos <= hatar:
                return osztaly
        
        return Osztalyozas.I
    
    @classmethod
    def szamit_CO2_kibocsatas(cls, adatok: EnergetikaiAdatok) -> CO2Kibocsatas:
        """CO₂ kibocsátás számítása"""
        # Fűtési CO₂
        futesi_tenyero = cls.CO2_TENYEZOK.get(adatok.futesi_rendszer.lower(), 0.202)
        futesi_CO2 = adatok.futesi_energiafogyasztas_kWh_year * futesi_tenyero
        
        # Használati melegvíz CO₂
        hmw_tenyero = cls.CO2_TENYEZOK.get(adatok.hasznalati_melegviz_rendszer.lower(), 0.202)
        hmw_CO2 = adatok.hasznalati_melegviz_energiafogyasztas_kWh_year * hmw_tenyero
        
        # Hűtési CO₂
        hutesi_CO2 = 0.0
        if adatok.hutesi_rendszer:
            hutesi_tenyero = cls.CO2_TENYEZOK.get(adatok.hutesi_rendszer.lower(), 0.236)
            hutesi_CO2 = adatok.hutesi_energiafogyasztas_kWh_year * hutesi_tenyero
        
        # Villamos CO₂
        villamos_CO2 = adatok.villamos_energiafogyasztas_kWh_year * cls.CO2_TENYEZOK['villamos energia']
        
        return CO2Kibocsatas(
            futesi_CO2_kg_year=futesi_CO2,
            hasznalati_melegviz_CO2_kg_year=hmw_CO2,
            hutesi_CO2_kg_year=hutesi_CO2,
            villamos_CO2_kg_year=villamos_CO2
        )


class TanusitvanyGenerator:
    """Tanúsítvány generálása"""
    
    def __init__(self):
        self.osztalyozo = EnergetikaiOsztalyozo()
    
    def general_tanusitvany(
        self,
        epulet_cim: str,
        epulet_kategoria: EpuletKategoria,
        brutto_terulet_m2: float,
        epitesi_ev: int,
        energetikai_adatok: EnergetikaiAdatok,
        tanusito_nev: str,
        tanusito_engedely_szam: str
    ) -> Tanusitvany:
        """Tanúsítvány generálása"""
        
        # Osztályozás
        osztaly = self.osztalyozo.osztalyoz(energetikai_adatok)
        
        # CO₂ kibocsátás számítása
        CO2 = self.osztalyozo.szamit_CO2_kibocsatas(energetikai_adatok)
        
        # Tanúsítvány szám generálása
        tanusitvany_szam = self._general_tanusitvany_szam()
        
        # Dátumok
        kiadas_datuma = datetime.now()
        ervenyesseg_vege = datetime(kiadas_datuma.year + 10, kiadas_datuma.month, kiadas_datuma.day)
        
        return Tanusitvany(
            tanusitvany_szam=tanusitvany_szam,
            kiadas_datuma=kiadas_datuma,
            ervenyesseg_vege=ervenyesseg_vege,
            epulet_cim=epulet_cim,
            epulet_kategoria=epulet_kategoria,
            brutto_terulet_m2=brutto_terulet_m2,
            epitesi_ev=epitesi_ev,
            energetikai_adatok=energetikai_adatok,
            CO2_kibocsatas=CO2,
            energetikai_osztaly=osztaly,
            tanusito_nev=tanusito_nev,
            tanusito_engedely_szam=tanusito_engedely_szam
        )
    
    def _general_tanusitvany_szam(self) -> str:
        """Tanúsítvány szám generálása"""
        ev = datetime.now().year
        sorozat = f"{ev:04d}"
        random_szam = hash(datetime.now().timestamp()) % 10000
        return f"HET-{sorozat}-{random_szam:04d}"
    
    def export_tanusitvany_json(self, tanusitvany: Tanusitvany) -> str:
        """Tanúsítvány exportálása JSON formátumban"""
        adatok = {
            'tanusitvany_szam': tanusitvany.tanusitvany_szam,
            'kiadas_datuma': tanusitvany.kiadas_datuma.isoformat(),
            'ervenyesseg_vege': tanusitvany.ervenyesseg_vege.isoformat(),
            'epulet_cim': tanusitvany.epulet_cim,
            'epulet_kategoria': tanusitvany.epulet_kategoria.value,
            'brutto_terulet_m2': tanusitvany.brutto_terulet_m2,
            'epitesi_ev': tanusitvany.epitesi_ev,
            'energetikai_osztaly': tanusitvany.energetikai_osztaly.value,
            'energetikai_adatok': {
                'futesi_rendszer': tanusitvany.energetikai_adatok.futesi_rendszer,
                'futesi_energiafogyasztas_kWh_year': tanusitvany.energetikai_adatok.futesi_energiafogyasztas_kWh_year,
                'hasznalati_melegviz_rendszer': tanusitvany.energetikai_adatok.hasznalati_melegviz_rendszer,
                'hasznalati_melegviz_energiafogyasztas_kWh_year': tanusitvany.energetikai_adatok.hasznalati_melegviz_energiafogyasztas_kWh_year,
                'hutesi_rendszer': tanusitvany.energetikai_adatok.hutesi_rendszer,
                'hutesi_energiafogyasztas_kWh_year': tanusitvany.energetikai_adatok.hutesi_energiafogyasztas_kWh_year,
                'villamos_energiafogyasztas_kWh_year': tanusitvany.energetikai_adatok.villamos_energiafogyasztas_kWh_year,
                'osszenergiafogyasztas_kWh_year': tanusitvany.energetikai_adatok.osszenergiafogyasztas_kWh_year,
                'fajlagos_energiafogyasztas_kWh_m2_year': tanusitvany.energetikai_adatok.fajlagos_energiafogyasztas_kWh_m2_year
            },
            'CO2_kibocsatas': {
                'futesi_CO2_kg_year': tanusitvany.CO2_kibocsatas.futesi_CO2_kg_year,
                'hasznalati_melegviz_CO2_kg_year': tanusitvany.CO2_kibocsatas.hasznalati_melegviz_CO2_kg_year,
                'hutesi_CO2_kg_year': tanusitvany.CO2_kibocsatas.hutesi_CO2_kg_year,
                'villamos_CO2_kg_year': tanusitvany.CO2_kibocsatas.villamos_CO2_kg_year,
                'ossz_CO2_kg_year': tanusitvany.CO2_kibocsatas.ossz_CO2_kg_year
            },
            'tanusito_nev': tanusitvany.tanusito_nev,
            'tanusito_engedely_szam': tanusitvany.tanusito_engedely_szam,
            'megjegyzesek': tanusitvany.megjegyzesek
        }
        
        return json.dumps(adatok, ensure_ascii=False, indent=2)


# Példa használat
if __name__ == "__main__":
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
    print(f"Tanúsítvány szám: {tanusitvany.tanusitvany_szam}")
    print(f"Épület cím: {tanusitvany.epulet_cim}")
    print(f"Brutto terület: {tanusitvany.brutto_terulet_m2} m²")
    print(f"Építési év: {tanusitvany.epitesi_ev}")
    print(f"Energetikai osztály: {tanusitvany.energetikai_osztaly.value}")
    print(f"Fajlagos energiafogyasztás: {tanusitvany.energetikai_adatok.fajlagos_energiafogyasztas_kWh_m2_year:.2f} kWh/(m²·év)")
    print(f"Összes CO₂ kibocsátás: {tanusitvany.CO2_kibocsatas.ossz_CO2_kg_year:.2f} kg/év")
    print(f"Kiadás dátuma: {tanusitvany.kiadas_datuma.strftime('%Y.%m.%d.')}")
    print(f"Érvényesség vége: {tanusitvany.ervenyesseg_vege.strftime('%Y.%m.%d.')}")
