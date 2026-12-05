from datetime import datetime, time, timedelta

import requests
import streamlit as st
from gspread.exceptions import WorksheetNotFound

from waktu_salat import (
    LOKASI_CIANJUR, SALAT_WAJIB, URUTAN_JADWAL, WIB, bulatkan_menit,
    jadwal_astronomis, offset_istiwa, waktu_istiwa,
)


SHEET_SALAT = "Setting Salat"
BASE_SIHAT = "https://bimasislam.kemenag.go.id/api/sihat/"
WAKTU_DIKOREKSI = tuple(nama for nama in URUTAN_JADWAL if nama != "Istiwa")


def ambil_sihat(endpoint, **params):
    respons = requests.get(BASE_SIHAT + endpoint, params=params, timeout=4)
    respons.raise_for_status()
    return respons.json()


@st.cache_data(ttl=3600, show_spinner=False)
def jadwal_resmi_bulanan(tahun, bulan):
    try:
        prov = next(row["id"] for row in ambil_sihat("provinsi")["data"] if row["name"] == "JAWA BARAT")
        kab = next(row["id"] for row in ambil_sihat("kabko", prov=prov)["data"] if row["name"] == "KAB. CIANJUR")
        data = ambil_sihat("jadwal", prov=prov, kabko=kab, thn=tahun, bln=f"{bulan:02}")
        if data["status"] == 1 and data["kabko"] == "KAB. CIANJUR":
            return data["data"], datetime.now(WIB)
    except (requests.RequestException, StopIteration, ValueError, TypeError, KeyError):
        pass
    return {}, None


def baca_pengaturan(data):
    try:
        lintang = float(data.get("Lintang", LOKASI_CIANJUR[0]))
        bujur = float(data.get("Bujur", LOKASI_CIANJUR[1]))
        if not (-8 <= lintang <= -6 and 106 <= bujur <= 108):
            lintang, bujur = LOKASI_CIANJUR
    except (TypeError, ValueError):
        lintang, bujur = LOKASI_CIANJUR
    koreksi = {}
    for nama in WAKTU_DIKOREKSI:
        try:
            jumlah = int(float(data.get(nama, 0)))
        except (TypeError, ValueError, OverflowError):
            jumlah = 0
        koreksi[nama] = jumlah if -15 <= jumlah <= 15 else 0
    return lintang, bujur, koreksi


@st.cache_data(ttl=90, show_spinner=False)
def pengaturan_salat(_load_sheet_csv):
    df = _load_sheet_csv(SHEET_SALAT)
    return baca_pengaturan(dict(zip(df["Kunci"], df["Nilai"])) if {"Kunci", "Nilai"} <= set(df.columns) else {})


def tampilkan_pengaturan_salat(koneksi_google):
    st.subheader("Jadwal Salat dan Waktu Istiwa")
    sh, _ = koneksi_google()
    if sh is None:
        st.warning("Google Sheets belum bisa diakses untuk mengedit pengaturan waktu salat.")
        return
    try:
        ws = sh.worksheet(SHEET_SALAT)
        rows = ws.get_values("A:B")
        if rows and rows[0] != ["Kunci", "Nilai"]:
            raise ValueError("Kolom tidak sesuai")
    except WorksheetNotFound:
        ws, rows = None, []
    except Exception:
        st.error("Pengaturan waktu salat belum bisa dibuka dari Google Sheets.")
        return
    lintang, bujur, koreksi = baca_pengaturan({row[0]: row[1] for row in rows[1:] if len(row) == 2})
    with st.form("form_setting_salat"):
        kiri, kanan = st.columns(2)
        lintang = kiri.number_input("Lintang masjid", min_value=-8.0, max_value=-6.0, value=lintang, format="%.6f")
        bujur = kanan.number_input("Bujur masjid", min_value=106.0, max_value=108.0, value=bujur, format="%.6f")
        st.caption("Bawaan memakai titik pusat Cianjur. Koreksi dalam menit mengikuti ketetapan DKM dan berlaku pada jadwal WIB serta WIS. Istiwa dihitung langsung dari kulminasi matahari.")
        kolom = st.columns(4)
        koreksi_baru = {
            nama: kolom[i % len(kolom)].number_input(f"Koreksi {nama}", -15, 15, koreksi[nama], key=f"koreksi_salat_{nama}")
            for i, nama in enumerate(WAKTU_DIKOREKSI)
        }
        simpan = st.form_submit_button("Simpan pengaturan salat", type="primary")
    if simpan:
        try:
            if ws is None:
                ws = sh.add_worksheet(title=SHEET_SALAT, rows=20, cols=2)
            pengaturan = {"Lintang": lintang, "Bujur": bujur, **koreksi_baru}
            isi = [["Kunci", "Nilai"], *[[kunci, nilai] for kunci, nilai in pengaturan.items()]]
            ws.update(isi, range_name=f"A1:B{len(isi)}", raw=True)
        except Exception:
            st.error("Pengaturan waktu salat belum bisa disimpan.")
        else:
            pengaturan_salat.clear()
            st.success("Pengaturan waktu salat tersimpan.")


def jadwal_harian(hari, lintang, bujur, koreksi):
    jadwal = jadwal_astronomis(hari, lintang, bujur)
    data, diperbarui = jadwal_resmi_bulanan(hari.year, hari.month)
    try:
        resmi = data[hari.isoformat()]
        waktu = {nama: datetime.combine(hari, time.fromisoformat(resmi[nama.lower()]), WIB) for nama in WAKTU_DIKOREKSI}
        if not all(a < b for a, b in zip(waktu.values(), list(waktu.values())[1:])):
            raise ValueError("Urutan jadwal resmi tidak valid")
    except (KeyError, TypeError, ValueError):
        sumber = "Estimasi astronomis lokal · NOAA/Meeus dan kriteria hisab"
        diperbarui = datetime.now(WIB)
    else:
        jadwal.update(waktu)
        sumber = "Kementerian Agama RI · SIHAT Kabupaten Cianjur"

    jadwal = {
        nama: bulatkan_menit(saat) + timedelta(minutes=koreksi.get(nama, 0)) if nama != "Istiwa" else saat
        for nama, saat in jadwal.items()
    }
    def tampil_jam(saat, nama):
        if nama == "Istiwa":
            return (saat + timedelta(milliseconds=500)).strftime("%H:%M:%S")
        return bulatkan_menit(saat).strftime("%H:%M")

    return {
        "date": hari.isoformat(), "source": sumber, "updated": diperbarui.strftime("%d/%m/%Y %H:%M WIB"),
        "corrected": any(koreksi.values()),
        "rows": [
            {"name": nama, "required": nama in SALAT_WAJIB, "timestamp": int(jadwal[nama].timestamp() * 1000),
             "wib": tampil_jam(jadwal[nama], nama),
             "wis": tampil_jam(waktu_istiwa(jadwal[nama], bujur), nama)}
            for nama in URUTAN_JADWAL
        ],
    }


def siapkan_waktu_dashboard(sekarang, pengaturan):
    lintang, bujur, koreksi = pengaturan
    hari = sekarang.date()
    jadwal = [jadwal_harian(hari + timedelta(days=delta), lintang, bujur, koreksi) for delta in (-1, 0, 1)]
    offset = []
    for delta in (-1, 0, 1, 2):
        awal = datetime.combine(hari + timedelta(days=delta), time(), WIB)
        offset.append([awal.timestamp() * 1000, offset_istiwa(awal, bujur).total_seconds() * 1000])
    return {"date": hari.isoformat(), "days": jadwal, "offsets": offset, "latitude": lintang, "longitude": bujur}
