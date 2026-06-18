// Hőtechnikai Számítás UI - JavaScript

// Állapot változók
let epuletAdatok = {};
let helyisegek = [];
let szerkezetek = {};
let kivalasztottSzerkezet = null;

// Tab kezelés
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        
        tab.classList.add('active');
        document.getElementById(tab.dataset.tab).classList.add('active');
    });
});

// Épület adatok mentése
document.getElementById('epuletForm').addEventListener('submit', (e) => {
    e.preventDefault();
    
    epuletAdatok = {
        nev: document.getElementById('epuletNev').value,
        cim: document.getElementById('epuletCim').value,
        epitesi_mod: document.getElementById('epitesiMod').value,
        epulet_tipus: document.getElementById('epuletTipus').value,
        futesi_rendszer: document.getElementById('futesiRendszer').value,
        szelloztes_tipus: document.getElementById('szelloztesTipus').value,
        meretezesi_kulso_homerseklet: parseFloat(document.getElementById('meretezesiKulsoHomerseklet').value),
        belso_homerseklet: parseFloat(document.getElementById('belsoHomerseklet').value),
        honyereseg_tenyero: parseFloat(document.getElementById('honyeresegTenyero').value)
    };
    
    alert('Épület adatok mentve!');
    console.log('Épület adatok:', epuletAdatok);
});

// Helyiség kezelés
document.getElementById('ujHelyisegBtn').addEventListener('click', () => {
    document.getElementById('ujHelyisegForm').classList.remove('hidden');
});

document.getElementById('cancelHelyiseg').addEventListener('click', () => {
    document.getElementById('ujHelyisegForm').classList.add('hidden');
    document.getElementById('helyisegForm').reset();
});

document.getElementById('helyisegForm').addEventListener('submit', (e) => {
    e.preventDefault();
    
    const ujHelyiseg = {
        azonosito: 'helyiseg_' + (helyisegek.length + 1),
        nev: document.getElementById('helyisegNev').value,
        terulet_m2: parseFloat(document.getElementById('helyisegTerulet').value),
        magassag_m: parseFloat(document.getElementById('helyisegMagassag').value),
        futesi_homerseklet_C: parseFloat(document.getElementById('helyisegFutesiHomerseklet').value)
    };
    
    helyisegek.push(ujHelyiseg);
    renderHelyisegek();
    
    document.getElementById('ujHelyisegForm').classList.add('hidden');
    document.getElementById('helyisegForm').reset();
});

function renderHelyisegek() {
    const container = document.getElementById('helyisegekList');
    container.innerHTML = '';
    
    helyisegek.forEach((helyiseg, index) => {
        const item = document.createElement('div');
        item.className = 'list-item';
        item.innerHTML = `
            <div class="list-item-info">
                <h4>${helyiseg.nev}</h4>
                <p>Terület: ${helyiseg.terulet_m2} m² | Magasság: ${helyiseg.magassag_m} m</p>
                <p>Fűtési hőmérséklet: ${helyiseg.futesi_homerseklet_C}°C</p>
            </div>
            <div class="list-item-actions">
                <button class="btn btn-secondary" onclick="torolHelyiseg(${index})">🗑️</button>
            </div>
        `;
        container.appendChild(item);
    });
    
    // Frissítjük a számítási helyiség választót is
    frissitHelyisegValaszto();
}

function torolHelyiseg(index) {
    if (confirm('Biztosan törli ezt a helyiséget?')) {
        helyisegek.splice(index, 1);
        renderHelyisegek();
    }
}

function frissitHelyisegValaszto() {
    const select = document.getElementById('szamitasHelyiseg');
    select.innerHTML = '<option value="">-- Válassz helyiséget --</option>';
    
    helyisegek.forEach(helyiseg => {
        const option = document.createElement('option');
        option.value = helyiseg.azonosito;
        option.textContent = helyiseg.nev;
        select.appendChild(option);
    });
}

// Szerkezetek betöltése
async function betoltSzerkezetek() {
    try {
        const response = await fetch('../retegregrendek/javasolt_retegregrendek.json');
        szerkezetek = await response.json();
        renderSzerkezetek();
    } catch (error) {
        console.error('Hiba a szerkezetek betöltésekor:', error);
        alert('Hiba a szerkezetek betöltésekor');
    }
}

function renderSzerkezetek() {
    const kategoriak = ['falak', 'tetok', 'padlok', 'ablakok', 'ajtok'];
    
    kategoriak.forEach(kategoria => {
        const container = document.getElementById(kategoria + 'List');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (szerkezetek[kategoria]) {
            Object.entries(szerkezetek[kategoria]).forEach(([azonosito, szerkezet]) => {
                const item = document.createElement('div');
                item.className = 'szerkezet-item';
                item.innerHTML = `
                    <h4>${szerkezet.nev}</h4>
                    <p>U-érték: ${szerkezet.U_ertek_W_m2K} W/(m²·K)</p>
                    <p>Vastagság: ${szerkezet.ossz_vastagsag_mm} mm</p>
                `;
                item.addEventListener('click', () => megnyitSzerkeszto(kategoria, azonosito));
                container.appendChild(item);
            });
        }
    });
}

function megnyitSzerkeszto(kategoria, azonosito) {
    kivalasztottSzerkezet = {
        kategoria: kategoria,
        azonosito: azonosito,
        adatok: szerkezetek[kategoria][azonosito]
    };
    
    const modal = document.getElementById('retegSzerkesztoModal');
    modal.classList.remove('hidden');
    
    // Szerkezet információk
    const info = document.getElementById('szerkezetInfo');
    info.innerHTML = `
        <h4>${kivalasztottSzerkezet.adatok.nev}</h4>
        <p>U-érték: ${kivalasztottSzerkezet.adatok.U_ertek_W_m2K} W/(m²·K)</p>
        <p>Össz vastagság: ${kivalasztottSzerkezet.adatok.ossz_vastagsag_mm} mm</p>
    `;
    
    renderRegek();
}

function renderRegek() {
    const container = document.getElementById('retekList');
    container.innerHTML = '';
    
    kivalasztottSzerkezet.adatok.retegek.forEach(reteg => {
        const item = document.createElement('div');
        item.className = 'reteg-item';
        item.innerHTML = `
            <h5>${reteg.sorrend}. ${reteg.anyag}</h5>
            <p>Vastagság: ${reteg.vastagsag_mm} mm | Lambda: ${reteg.lambda_W_mK} W/(m·K)</p>
            <p>Szerkezet: ${reteg.szerkezet}</p>
        `;
        container.appendChild(item);
    });
}

document.getElementById('ujRetegBtn').addEventListener('click', () => {
    document.getElementById('ujRetegForm').classList.remove('hidden');
});

document.getElementById('cancelReteg').addEventListener('click', () => {
    document.getElementById('ujRetegForm').classList.add('hidden');
    document.getElementById('retegForm').reset();
});

document.getElementById('retegForm').addEventListener('submit', (e) => {
    e.preventDefault();
    
    const ujReteg = {
        sorrend: parseInt(document.getElementById('retegSorrend').value),
        anyag: document.getElementById('retegAnyag').value,
        vastagsag_mm: parseFloat(document.getElementById('retegVastagsag').value),
        lambda_W_mK: parseFloat(document.getElementById('retegLambda').value),
        szerkezet: document.getElementById('retegSzerkezet').value
    };
    
    kivalasztottSzerkezet.adatok.retegek.push(ujReteg);
    kivalasztottSzerkezet.adatok.retegek.sort((a, b) => a.sorrend - b.sorrend);
    
    // Újraszámítjuk az U-értéket
    kivalasztottSzerkezet.adatok.ossz_vastagsag_mm = kivalasztottSzerkezet.adatok.retegek.reduce((sum, r) => sum + r.vastagsag_mm, 0);
    
    // U-érték számítása
    const R_si = 0.13;
    const R_se = 0.04;
    const R_retegek = kivalasztottSzerkezet.adatok.retegek.reduce((sum, r) => sum + (r.vastagsag_mm / 1000) / r.lambda_W_mK, 0);
    const R_total = R_si + R_retegek + R_se;
    kivalasztottSzerkezet.adatok.U_ertek_W_m2K = 1.0 / R_total;
    
    renderRegek();
    
    // Frissítjük az információkat
    const info = document.getElementById('szerkezetInfo');
    info.innerHTML = `
        <h4>${kivalasztottSzerkezet.adatok.nev}</h4>
        <p>U-érték: ${kivalasztottSzerkezet.adatok.U_ertek_W_m2K.toFixed(3)} W/(m²·K)</p>
        <p>Össz vastagság: ${kivalasztottSzerkezet.adatok.ossz_vastagsag_mm} mm</p>
    `;
    
    document.getElementById('ujRetegForm').classList.add('hidden');
    document.getElementById('retegForm').reset();
});

document.getElementById('bezaraSzerkeszto').addEventListener('click', () => {
    document.getElementById('retegSzerkesztoModal').classList.add('hidden');
    kivalasztottSzerkezet = null;
});

document.getElementById('mentesSzerkezet').addEventListener('click', () => {
    alert('Szerkezet mentve! (A mentés funkció backend integrációt igényel)');
});

// Számítás
document.getElementById('szamitasBtn').addEventListener('click', async () => {
    if (Object.keys(epuletAdatok).length === 0) {
        alert('Kérjük először mentse az épület adatokat!');
        return;
    }
    
    if (helyisegek.length === 0) {
        alert('Kérjük adjon hozzá legalább egy helyiséget!');
        return;
    }
    
    // Számítási adatok összeállítása
    const szamitasAdatok = {
        epulet: epuletAdatok,
        helyisegek: helyisegek,
        szerkezetek: szerkezetek
    };
    
    try {
        // Backend hívás (ha van)
        // const response = await fetch('/api/szamitas', {
        //     method: 'POST',
        //     headers: { 'Content-Type': 'application/json' },
        //     body: JSON.stringify(szamitasAdatok)
        // });
        // const eredmenyek = await response.json();
        
        // Demo eredmények
        const eredmenyek = demoSzamitas(szamitasAdatok);
        
        renderSzamitasEredmeny(eredmenyek);
        
    } catch (error) {
        console.error('Hiba a számítás során:', error);
        alert('Hiba a számítás során');
    }
});

function demoSzamitas(adatok) {
    // Demo számítás - valós számításhoz backend szükséges
    const osszTerulet = adatok.helyisegek.reduce((sum, h) => sum + h.terulet_m2, 0);
    const osszTerfogat = adatok.helyisegek.reduce((sum, h) => sum + (h.terulet_m2 * h.magassag_m), 0);
    
    const deltaT = adatok.epulet.belso_homerseklet - adatok.epulet.meretezesi_kulso_homerseklet;
    
    // Becsült értékek
    const transzmisszios = osszTerulet * 0.3 * deltaT * (1 - adatok.epulet.honyereseg_tenyero);
    const ventilacios = 0.34 * osszTerfogat * 0.4 * deltaT;
    const ossz = transzmisszios + ventilacios;
    
    // Helyiségenkénti eredmények
    const helyisegEredmenyek = adatok.helyisegek.map(h => ({
        nev: h.nev,
        terulet: h.terulet_m2,
        transzmisszios: h.terulet_m2 * 0.3 * deltaT * (1 - adatok.epulet.honyereseg_tenyero),
        ventilacios: 0.34 * (h.terulet_m2 * h.magassag_m) * 0.4 * deltaT,
        ossz: h.terulet_m2 * 0.3 * deltaT * (1 - adatok.epulet.honyereseg_tenyero) + 0.34 * (h.terulet_m2 * h.magassag_m) * 0.4 * deltaT
    }));
    
    return {
        ossz_hoszukselet: ossz,
        transzmisszios_hoveszteseg: transzmisszios,
        ventilacios_hoveszteseg: ventilacios,
        fajlagos_hoszukselet: ossz / osszTerulet,
        helyiseg_eredmenyek: helyisegEredmenyek
    };
}

function renderSzamitasEredmeny(eredmenyek) {
    document.getElementById('szamitasEredmeny').classList.remove('hidden');
    
    document.getElementById('osszHoszukselet').textContent = eredmenyek.ossz_hoszukselet.toFixed(2) + ' W';
    document.getElementById('transzmissziosHoveszteseg').textContent = eredmenyek.transzmisszios_hoveszteseg.toFixed(2) + ' W';
    document.getElementById('ventilaciosHoveszteseg').textContent = eredmenyek.ventilacios_hoveszteseg.toFixed(2) + ' W';
    document.getElementById('fajlagosHoszukselet').textContent = eredmenyek.fajlagos_hoszukselet.toFixed(2) + ' W/m²';
    
    // Helyiségenkénti eredmények
    if (eredmenyek.helyiseg_eredmenyek && eredmenyek.helyiseg_eredmenyek.length > 0) {
        document.getElementById('helyisegEredmenyek').classList.remove('hidden');
        
        const tbody = document.querySelector('#helyisegTabla tbody');
        tbody.innerHTML = '';
        
        eredmenyek.helyiseg_eredmenyek.forEach(h => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${h.nev}</td>
                <td>${h.terulet.toFixed(2)}</td>
                <td>${h.transzmisszios.toFixed(2)}</td>
                <td>${h.ventilacios.toFixed(2)}</td>
                <td>${h.ossz.toFixed(2)}</td>
                <td>${(h.ossz / h.terulet).toFixed(2)}</td>
            `;
            tbody.appendChild(tr);
        });
    }
}

document.getElementById('exportSzamitas').addEventListener('click', () => {
    alert('Exportálás funkció (backend integrációt igényel)');
});

// Tanúsítvány
document.getElementById('tanusitvanyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const tanusitvanyAdatok = {
        epulet: epuletAdatok,
        helyisegek: helyisegek,
        energetikai: {
            futesi_energiafogyasztas_kWh_year: parseFloat(document.getElementById('futesiEnergia').value),
            hasznalati_melegviz_energiafogyasztas_kWh_year: parseFloat(document.getElementById('hmwEnergia').value),
            hutesi_energiafogyasztas_kWh_year: parseFloat(document.getElementById('hutesiEnergia').value),
            villamos_energiafogyasztas_kWh_year: parseFloat(document.getElementById('villamosEnergia').value),
            megujulo_energia_resz: parseFloat(document.getElementById('megujuloEnergia').value) / 100
        },
        tanusito: {
            nev: document.getElementById('tanusitoNev').value,
            engedely_szam: document.getElementById('tanusitoEngedely').value
        }
    };
    
    try {
        // Backend hívás (ha van)
        // const response = await fetch('/api/tanusitvany', {
        //     method: 'POST',
        //     headers: { 'Content-Type': 'application/json' },
        //     body: JSON.stringify(tanusitvanyAdatok)
        // });
        // const tanusitvany = await response.json();
        
        // Demo tanúsítvány
        const tanusitvany = demoTanusitvany(tanusitvanyAdatok);
        
        renderTanusitvany(tanusitvany);
        
    } catch (error) {
        console.error('Hiba a tanúsítvány generálásakor:', error);
        alert('Hiba a tanúsítvány generálásakor');
    }
});

function demoTanusitvany(adatok) {
    const osszTerulet = adatok.helyisegek.reduce((sum, h) => sum + h.terulet_m2, 0);
    const osszEnergia = adatok.energetikai.futesi_energiafogyasztas_kWh_year + 
                       adatok.energetikai.hasznalati_melegviz_energiafogyasztas_kWh_year +
                       adatok.energetikai.hutesi_energiafogyasztas_kWh_year +
                       adatok.energetikai.villamos_energiafogyasztas_kWh_year;
    
    const fajlagos = osszEnergia / osszTerulet;
    
    // Osztályozás (lakóépület)
    let osztaly = 'I';
    if (fajlagos <= 50) osztaly = 'AA+';
    else if (fajlagos <= 75) osztaly = 'AA';
    else if (fajlagos <= 100) osztaly = 'A';
    else if (fajlagos <= 130) osztaly = 'B';
    else if (fajlagos <= 160) osztaly = 'C';
    else if (fajlagos <= 200) osztaly = 'D';
    else if (fajlagos <= 250) osztaly = 'E';
    else if (fajlagos <= 300) osztaly = 'F';
    else if (fajlagos <= 350) osztaly = 'G';
    
    // CO₂ kibocsátás
    const CO2 = osszEnergia * 0.15; // Becsült érték
    
    const ev = new Date().getFullYear();
    const randomSzam = Math.floor(Math.random() * 10000);
    
    return {
        szam: `HET-${ev}-${randomSzam.toString().padStart(4, '0')}`,
        osztaly: osztaly,
        epulet: adatok.epulet.nev || 'Ismeretlen épület',
        terulet: osszTerulet,
        fajlagos: fajlagos,
        CO2: CO2,
        datum: new Date().toISOString().split('T')[0],
        ervenyesseg: `${ev + 10}.12.31.`
    };
}

function renderTanusitvany(tanusitvany) {
    document.getElementById('tanusitvanyEredmeny').classList.remove('hidden');
    
    document.getElementById('tanusitvanyOsztaly').textContent = tanusitvany.osztaly;
    document.getElementById('tanusitvanySzam').textContent = tanusitvany.szam;
    document.getElementById('tanusitvanyEpulet').textContent = tanusitvany.epulet;
    document.getElementById('tanusitvanyTerulet').textContent = tanusitvany.terulet.toFixed(2);
    document.getElementById('tanusitvanyFajlagos').textContent = tanusitvany.fajlagos.toFixed(2);
    document.getElementById('tanusitvanyCO2').textContent = tanusitvany.CO2.toFixed(2);
    document.getElementById('tanusitvanyDatum').textContent = tanusitvany.datum;
    document.getElementById('tanusitvanyErvenyesseg').textContent = tanusitvany.ervenyesseg;
}

document.getElementById('exportTanusitvany').addEventListener('click', () => {
    alert('JSON Export funkció (backend integrációt igényel)');
});

document.getElementById('pdfTanusitvany').addEventListener('click', () => {
    alert('PDF Export funkció (backend integrációt igényel)');
});

// Inicializálás
document.addEventListener('DOMContentLoaded', () => {
    betoltSzerkezetek();
});
