const zona = "Asia/Jakarta";
const formatJam = new Intl.DateTimeFormat("id-ID", {
    timeZone: zona, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const formatTanggal = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
});

function tanggalWib(now) {
    const bagian = Object.fromEntries(formatTanggal.formatToParts(new Date(now)).map(p => [p.type, p.value]));
    return `${bagian.year}-${bagian.month}-${bagian.day}`;
}

function formatDurasi(detik) {
    return [Math.floor(detik / 3600), Math.floor(detik / 60) % 60, detik % 60]
        .map(nilai => String(nilai).padStart(2, "0")).join(":");
}

function formatSelisih(selisih) {
    const detik = Math.round(Math.abs(selisih) / 1000);
    return `${selisih >= 0 ? "+" : "−"}${Math.floor(detik / 60)}m ${detik % 60}d`;
}

export function offsetSaatIni(offset, now) {
    const setelah = offset.findIndex(([saat]) => saat > now);
    if (setelah === 0) return offset[0][1];
    if (setelah < 0) return offset.at(-1)[1];
    const [awal, nilaiAwal] = offset[setelah - 1];
    const [akhir, nilaiAkhir] = offset[setelah];
    return nilaiAwal + (nilaiAkhir - nilaiAwal) * (now - awal) / (akhir - awal);
}

export function salatBerikutnya(events, now) {
    const urutan = events.filter(event => event.required).sort((a, b) => a.timestamp - b.timestamp);
    const indeks = urutan.findIndex(event => event.timestamp > now);
    if (indeks < 0) return null;
    const next = urutan[indeks];
    const previous = urutan[indeks - 1];
    const persentase = previous ? 100 * (now - previous.timestamp) / (next.timestamp - previous.timestamp) : 0;
    return {next, progress: Math.min(100, Math.max(0, persentase)), seconds: Math.ceil((next.timestamp - now) / 1000)};
}

function tampilkanJam(root, data, setTriggerValue) {
    root.innerHTML = `<div class="jam-ganda">
        <div class="jam-kotak"><i>${data.clock}</i><div><span>Waktu Indonesia Barat (WIB)</span><strong data-clock="wib">—</strong></div></div>
        <div class="jam-kotak jam-istiwa"><i>${data.sun}</i><div><span>Waktu Istiwa (WIS)</span><strong data-clock="wis">—</strong></div>
            <div class="selisih-jam"><small>Selisih WIB &amp; WIS</small><b data-delta>—</b></div></div>
    </div>`;
    const wib = root.querySelector('[data-clock="wib"]');
    const wis = root.querySelector('[data-clock="wis"]');
    const delta = root.querySelector('[data-delta]');
    let sudahRefresh = false;
    return now => {
        wib.textContent = formatJam.format(new Date(now)).replaceAll(".", ":");
        const selisih = offsetSaatIni(data.offsets, now);
        wis.textContent = formatJam.format(new Date(now + selisih)).replaceAll(".", ":");
        delta.textContent = formatSelisih(selisih);
        const hari = tanggalWib(now);
        if (hari > data.date && !sudahRefresh) {
            sudahRefresh = true;
            setTriggerValue("hari_berganti", hari);
        }
    };
}

function tampilkanSalat(root, data) {
    root.innerHTML = `<section class="panel-salat" aria-label="Jadwal Salat dan Jam Istiwa">
        <header>${data.mosque}<h2>Jadwal Salat &amp; Jam Istiwa <span>Cianjur, Jawa Barat</span></h2></header>
        <div class="jadwal-isi">
            <article class="salat-berikutnya">
                <div class="identitas-salat"><span data-next-icon>${data.clock}</span><div><small>Salat Berikutnya</small><h3 data-next>—</h3></div></div>
                <div class="target-salat"><strong data-next-time>—</strong><small data-next-wis></small></div>
                <div class="hitung-salat"><small>Menuju Azan</small><p data-countdown aria-label="Hitung mundur salat berikutnya">—</p></div>
                <progress aria-label="Progres menuju salat berikutnya" max="100" value="0"></progress>
            </article>
            <div class="grid-salat" aria-label="Jadwal hari ini"></div>
        </div>
        <footer><p data-info></p><p data-source></p></footer>
    </section>`;
    const semuaWaktu = data.days.flatMap(day => day.rows);
    const grid = root.querySelector(".grid-salat");
    const nama = root.querySelector("[data-next]");
    const ikon = root.querySelector("[data-next-icon]");
    const jam = root.querySelector("[data-next-time]");
    const wis = root.querySelector("[data-next-wis]");
    const countdown = root.querySelector("[data-countdown]");
    const progress = root.querySelector("progress");
    const info = root.querySelector("[data-info]");
    const sumber = root.querySelector("[data-source]");
    let hariTampil;
    let kartu = [];
    let ikonTampil;
    return now => {
        const hari = tanggalWib(now);
        const day = data.days.find(item => item.date === hari);
        if (day && hariTampil !== hari) {
            hariTampil = hari;
            grid.innerHTML = day.rows.map(row => `<article class="waktu-salat ${row.name.toLowerCase()}">
                ${data.icons[row.name]}<h3>${row.name === "Terbit" ? "Terbit / Syuruq" : row.name === "Istiwa" ? "Istiwa · Kulminasi" : row.name}</h3>
                <div class="angka-salat"><strong>${row.wib} <small>WIB</small></strong><small class="badge-wis">${row.wis} WIS</small></div>
            </article>`).join("");
            kartu = [...grid.children];
            sumber.textContent = `${day.source} · Diperbarui ${day.updated}${day.corrected ? " · Koreksi DKM aktif" : ""}.`;
        }
        const hasil = salatBerikutnya(semuaWaktu, now);
        if (hasil && ikonTampil !== hasil.next.name) {
            ikonTampil = hasil.next.name;
            ikon.innerHTML = data.icons[ikonTampil];
        }
        nama.textContent = hasil ? hasil.next.name : "Menunggu jadwal";
        jam.textContent = hasil ? `${hasil.next.wib} WIB` : "—";
        wis.textContent = hasil ? `${hasil.next.wis} WIS · ${tanggalWib(hasil.next.timestamp) === hari ? "Hari ini" : "Besok"}` : "";
        countdown.textContent = hasil ? formatDurasi(hasil.seconds) : "—";
        progress.value = hasil?.progress ?? 0;
        if (!day) return;
        day.rows.forEach((row, i) => {
            const lewat = row.timestamp <= now;
            const berikut = row.required && !lewat && row.timestamp === hasil?.next.timestamp;
            kartu[i].classList.toggle("lewat", row.required && lewat);
            kartu[i].classList.toggle("berikut", berikut);
            if (berikut) kartu[i].setAttribute("aria-current", "time");
            else kartu[i].removeAttribute("aria-current");
        });
        const selisih = offsetSaatIni(data.offsets, now);
        const tengahHari = day.rows.find(row => row.name === "Istiwa");
        info.textContent = `WIS ${formatSelisih(selisih)} dari WIB · Kulminasi ${tengahHari.wib} WIB · Selisih berubah mengikuti posisi matahari.`;
    };
}

export default function ({ parentElement, data, setTriggerValue }) {
    const root = parentElement.querySelector(".waktu-dashboard");
    const perbarui = data.view === "clock" ? tampilkanJam(root, data, setTriggerValue) : tampilkanSalat(root, data);
    perbarui(Date.now());
    const timer = setInterval(() => perbarui(Date.now()), 1000);
    return () => clearInterval(timer);
}
