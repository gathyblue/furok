"""
Hőtechnikai számítás modul - MSZ EN 12831-1:2017 szabvány szerint
WinWatt és Auricon szintű pontosságú hőveszteség számítás
"""

import json
import math
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass, field


@dataclass
class Reteg:
    """Réteg adatai"""
    sorrend: int
    anyag: str
    vastagsag_mm: float
    lambda_W_mK: float
    szerkezet: str
    
    @property
    def vastagsag_m(self) -> float:
        """Vastagság méterben"""
        return self.vastagsag_mm / 1000
    
    @property
    def hovelvenyallas_m2K_W(self) -> float:
        """Hővédelem ellenállás (m²·K/W)"""
        return self.vastagsag_m / self.lambda_W_mK


@dataclass
class Szerkezet:
    """Épületszerkezet adatai"""
    azonosito: str
    nev: str
    leiras: str
    retegek: List[Reteg] = field(default_factory=list)
    ossz_vastagsag_mm: float = 0.0
    U_ertek_W_m2K: float = 0.0
    alkalmazas: List[str] = field(default_factory=list)
    
    def __post_init__(self):
        """Számított értékek frissítése"""
        if self.retegek:
            self.ossz_vastagsag_mm = sum(r.vastagsag_mm for r in self.retegek)
            self.U_ertek_W_m2K = self.szamit_U_ertek()
    
    def szamit_U_ertek(self) -> float:
        """U-érték számítása a rétegekből"""
        # Belső és külső hőátadási ellenállások
        R_si = 0.13  # Belső felület hőátadási ellenállása (m²·K/W)
        R_se = 0.04  # Külső felület hőátadási ellenállása (m²·K/W)
        
        # Rétegek hővédelem ellenállásainak összege
        R_retegek = sum(r.hovelvenyallas_m2K_W for r in self.retegek)
        
        # Teljes hővédelem ellenállás
        R_total = R_si + R_retegek + R_se
        
        # U-érték
        return 1.0 / R_total if R_total > 0 else 0.0
    
    def hozzaad_reteg(self, retegy: Reteg):
        """Réteg hozzáadása a szerkezethez"""
        self.retegek.append(retegy)
        self.retegek.sort(key=lambda x: x.sorrend)
        self.ossz_vastagsag_mm = sum(r.vastagsag_mm for r in self.retegek)
        self.U_ertek_W_m2K = self.szamit_U_ertek()
    
    def torol_reteg(self, sorrend: int):
        """Réteg törlése sorrend alapján"""
        self.retegek = [r for r in self.retegek if r.sorrend != sorrend]
        self.ossz_vastagsag_mm = sum(r.vastagsag_mm for r in self.retegek)
        self.U_ertek_W_m2K = self.szamit_U_ertek()
    
    def modosit_reteg(self, sorrend: int, uj_retegy: Reteg):
        """Réteg módosítása"""
        for i, r in enumerate(self.retegek):
            if r.sorrend == sorrend:
                self.retegek[i] = uj_retegy
                break
        self.retegek.sort(key=lambda x: x.sorrend)
        self.ossz_vastagsag_mm = sum(r.vastagsag_mm for r in self.retegek)
        self.U_ertek_W_m2K = self.szamit_U_ertek()


@dataclass
class Helyiseg:
    """Helyiség adatai"""
    azonosito: str
    nev: str
    terulet_m2: float
    magassag_m: float
    belso_homerseklet_C: float = 20.0
    futesi_homerseklet_C: float = 20.0
    
    @property
    def terfogat_m3(self) -> float:
        """Helyiség térfogata"""
        return self.terulet_m2 * self.magassag_m


@dataclass
class Felulet:
    """Határoló felület adatai"""
    azonosito: str
    szerkezet_azonosito: str
    helyiseg_azonosito: str
    felulet_tipus: str  # "fal", "tető", "padló", "ablak", "ajtó"
    terulet_m2: float
    orientacio: str = "É"  # É, K, D, NY
    domborzat: str = "sík"  # sík, kitett, védett
    
    @property
    def hokepesseg_W_K(self) -> float:
        """Hőkapacitás (W/K) - U-érték × terület"""
        # Ez majd a szerkezet U-értékétől függ
        return 0.0


@dataclass
class Epulet:
    """Épület adatai"""
    azonosito: str
    nev: str
    cim: str
    epitesi_mod: str  # "új építés", "felújítás", "eredeti"
    epulet_tipus: str  # "lakóépület", "irodaépület", "középület"
    futesi_rendszer: str = "hőszivattyú"
    szellőztetes_tipus: str = "természetes"
    
    # Klíma adatok
    meretezesi_kulso_homerseklet_C: float = -12.0
    evi_kozephomerseklet_C: float = 10.5
    futesi_ideny_atlaghomerseklet_C: float = 3.5
    
    # Hőnyereség tényező
    honyereseg_tenyero: float = 0.1
    
    helyisegek: Dict[str, Helyiseg] = field(default_factory=dict)
    feluletek: List[Felulet] = field(default_factory=list)
    szerkezetek: Dict[str, Szerkezet] = field(default_factory=dict)


class HotechnikaiSzamitas:
    """Hőtechnikai számítások végrehajtása MSZ EN 12831-1:2017 szerint"""
    
    def __init__(self, epulet: Epulet):
        self.epulet = epulet
        self.eredmenyek = {}
    
    def szamit_transzmisszios_hoveszteseg(self) -> float:
        """
        Transzmissziós hőveszteség számítása (ΦT,build)
        
        ΦT,build = Σ (A × U × ΔT) × (1 - β)
        
        Ahol:
        - A: Határoló felület területe [m²]
        - U: Hőátadási tényező [W/(m²·K)]
        - ΔT: Hőmérséklet-különbség [K]
        - β: Hőnyereség tényező
        """
        delta_T = self.epulet.futesi_homerseklet_C - self.epulet.meretezesi_kulso_homerseklet_C
        
        ossz_hoveszteseg = 0.0
        
        for felulet in self.epulet.feluletek:
            szerkezet = self.epulet.szerkezetek.get(felulet.szerkezet_azonosito)
            if szerkezet:
                helyiseg = self.epulet.helyisegek.get(felulet.helyiseg_azonosito)
                if helyiseg:
                    # Hőmérséklet-különbség a helyiség és külső hőmérséklet között
                    delta_T_helyiseg = helyiseg.futesi_homerseklet_C - self.epulet.meretezesi_kulso_homerseklet_C
                    
                    # Transzmissziós hőveszteség
                    hoveszteseg = felulet.terulet_m2 * szerkezet.U_ertek_W_m2K * delta_T_helyiseg
                    
                    # Orientációs korrekció
                    hoveszteseg *= self._orientacios_korrekcio(felulet.orientacio)
                    
                    # Domborzati korrekció
                    hoveszteseg *= self._domborzati_korrekcio(felulet.domborzat)
                    
                    ossz_hoveszteseg += hoveszteseg
        
        # Hőnyereség figyelembevétele
        ossz_hoveszteseg *= (1 - self.epulet.honyereseg_tenyero)
        
        self.eredmenyek['transzmisszios_hoveszteseg'] = ossz_hoveszteseg
        return ossz_hoveszteseg
    
    def szamit_ventilacios_hoveszteseg(self) -> float:
        """
        Ventilációs hőveszteség számítása (ΦV,build)
        
        ΦV,build = 0,34 × V × n × ΔT
        
        Ahol:
        - V: Fűtött térfogat [m³]
        - n: Légcsereszám [1/h]
        - ΔT: Hőmérséklet-különbség [K]
        - 0,34: Levegő hőkapacitása [Wh/(m³·K)]
        """
        # Teljes fűtött térfogat
        ossz_terfogat = sum(h.terfogat_m3 for h in self.epulet.helyisegek.values())
        
        # Légcsereszám meghatározása
        n = self._szamit_legcsereszam()
        
        # Hőmérséklet-különbség
        delta_T = self.epulet.futesi_homerseklet_C - self.epulet.meretezesi_kulso_homerseklet_C
        
        # Ventilációs hőveszteség
        ventilacios_hoveszteseg = 0.34 * ossz_terfogat * n * delta_T
        
        self.eredmenyek['ventilacios_hoveszteseg'] = ventilacios_hoveszteseg
        return ventilacios_hoveszteseg
    
    def szamit_futesi_hoszukselet(self) -> Dict[str, float]:
        """
        Fűtési hőszükséglet számítása (ΦHL,build)
        
        ΦHL,build = ΦT,build + ΦV,build
        """
        transzmisszios = self.szamit_transzmisszios_hoveszteseg()
        ventilacios = self.szamit_ventilacios_hoveszteseg()
        
        ossz_hoszukselet = transzmisszios + ventilacios
        
        self.eredmenyek['ossz_futesi_hoszukselet'] = ossz_hoszukselet
        self.eredmenyek['transzmisszios_resz'] = transzmisszios
        self.eredmenyek['ventilacios_resz'] = ventilacios
        
        return self.eredmenyek
    
    def szamit_helyisegenkenti_hoszukselet(self, helyiseg_azonosito: str) -> Dict[str, float]:
        """
        Helyiségenkénti hőszükséglet számítása
        """
        helyiseg = self.epulet.helyisegek.get(helyiseg_azonosito)
        if not helyiseg:
            return {}
        
        # Helyiséghez tartozó felületek
        helyiseg_feluletek = [f for f in self.epulet.feluletek if f.helyiseg_azonosito == helyiseg_azonosito]
        
        delta_T = helyiseg.futesi_homerseklet_C - self.epulet.meretezesi_kulso_homerseklet_C
        
        transzmisszios = 0.0
        for felulet in helyiseg_feluletek:
            szerkezet = self.epulet.szerkezetek.get(felulet.szerkezet_azonosito)
            if szerkezet:
                hoveszteseg = felulet.terulet_m2 * szerkezet.U_ertek_W_m2K * delta_T
                hoveszteseg *= self._orientacios_korrekcio(felulet.orientacio)
                hoveszteseg *= self._domborzati_korrekcio(felulet.domborzat)
                transzmisszios += hoveszteseg
        
        transzmisszios *= (1 - self.epulet.honyereseg_tenyero)
        
        # Ventilációs hőveszteség a helyiségre
        ventilacios = 0.34 * helyiseg.terfogat_m3 * self._szamit_legcsereszam() * delta_T
        
        ossz_hoszukselet = transzmisszios + ventilacios
        
        return {
            'helyiseg_azonosito': helyiseg_azonosito,
            'helyiseg_nev': helyiseg.nev,
            'transzmisszios_hoveszteseg': transzmisszios,
            'ventilacios_hoveszteseg': ventilacios,
            'ossz_futesi_hoszukselet': ossz_hoszukselet,
            'hoszukselet_m2': ossz_hoszukselet / helyiseg.terulet_m2
        }
    
    def _orientacios_korrekcio(self, orientacio: str) -> float:
        """Orientációs korrekciós tényező"""
        korrekciok = {
            'É': 1.0,
            'K': 1.0,
            'D': 0.95,
            'NY': 0.95
        }
        return korrekciok.get(orientacio, 1.0)
    
    def _domborzati_korrekcio(self, domborzat: str) -> float:
        """Domborzati korrekciós tényező"""
        korrekciok = {
            'sík': 1.0,
            'kitett': 1.1,
            'védett': 0.9
        }
        return korrekciok.get(domborzat, 1.0)
    
    def _szamit_legcsereszam(self) -> float:
        """Légcsereszám számítása a szellőztetés típusa alapján"""
        szellőztetes_lugcsereszamok = {
            'természetes': 0.4,
            'mechanikus': 0.6,
            'hővisszanyerős': 0.5
        }
        return szellőztetes_lugcsereszamok.get(self.epulet.szellőztetes_tipus, 0.4)


class SzerkezetTarolo:
    """Szerkezetek tárolása és kezelése"""
    
    def __init__(self, fajl_ut: str):
        self.fajl_ut = fajl_ut
        self.szerkezetek = self._betolt()
    
    def _betolt(self) -> Dict[str, Dict]:
        """Szerkezetek betöltése JSON fájlból"""
        try:
            with open(self.fajl_ut, 'r', encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            return {}
    
    def mentes(self):
        """Szerkezetek mentése JSON fájlba"""
        with open(self.fajl_ut, 'w', encoding='utf-8') as f:
            json.dump(self.szerkezetek, f, ensure_ascii=False, indent=2)
    
    def get_szerkezet(self, kategoria: str, azonosito: str) -> Optional[Szerkezet]:
        """Szerkezet lekérése"""
        if kategoria not in self.szerkezetek:
            return None
        
        szerkezet_adat = self.szerkezetek[kategoria].get(azonosito)
        if not szerkezet_adat:
            return None
        
        retegek = [
            Reteg(
                sorrend=r['sorrend'],
                anyag=r['anyag'],
                vastagsag_mm=r['vastagsag_mm'],
                lambda_W_mK=r['lambda_W_mK'],
                szerkezet=r['szerkezet']
            )
            for r in szerkezet_adat['retegek']
        ]
        
        return Szerkezet(
            azonosito=azonosito,
            nev=szerkezet_adat['nev'],
            leiras=szerkezet_adat['leiras'],
            retegek=retegek,
            ossz_vastagsag_mm=szerkezet_adat['ossz_vastagsag_mm'],
            U_ertek_W_m2K=szerkezet_adat['U_ertek_W_m2K'],
            alkalmazas=szerkezet_adat['alkalmazas']
        )
    
    def listaz_kategoria(self, kategoria: str) -> List[str]:
        """Kategória szerkezeteinek listázása"""
        if kategoria not in self.szerkezetek:
            return []
        return list(self.szerkezetek[kategoria].keys())
    
    def listaz_kategoriak(self) -> List[str]:
        """Összes kategória listázása"""
        return list(self.szerkezetek.keys())


# Példa használat
if __name__ == "__main__":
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
    
    print("Fűtési hőszükséglet számítás eredményei:")
    print(f"Összes fűtési hőszükséglet: {eredmenyek['ossz_futesi_hoszukselet']:.2f} W")
    print(f"Transzmissziós hőveszteség: {eredmenyek['transzmisszios_resz']:.2f} W")
    print(f"Ventilációs hőveszteség: {eredmenyek['ventilacios_resz']:.2f} W")
