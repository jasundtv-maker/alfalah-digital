import streamlit as st
import streamlit.components.v1 as components
import pandas as pd
from base64 import b64encode
from datetime import date, datetime, timedelta, timezone
from html import escape
from io import BytesIO
from pathlib import Path
from threading import Lock
from PIL import Image
import os
import urllib.parse
import requests
import hashlib
import hmac
import json
import gspread
from google.oauth2.service_account import Credentials
from rupiah_input import input_rupiah
from struktur_dkm import halaman_struktur_dkm
from dashboard_alfalah import gaya_dasbor, ikon_svg, jam_dasbor, kartu_saldo, panel_salat, tampilkan_papan_pengumuman, tampilkan_tren_kas
from jadwal_cianjur import pengaturan_salat, siapkan_waktu_dashboard, tampilkan_pengaturan_salat
from waktu_salat import WIB, hijriah_perkiraan

st.set_page_config(page_title="Masjid Jami Al-Falah", page_icon="🕌", layout="wide")

KAS_FILE = "kas_masjid.csv"
PENGUMUMAN_FILE = "pengumuman.csv"
JAMAAH_FILE = "jamaah.csv"
CHAT_ID = "8951538688"
LINK_APP = "https://kas-masjid-alfalah.streamlit.app"
GRUP_AL_BARZAJI = "https://chat.whatsapp.com/JWobEDYP9MXEfDYHt8zlLR"
SHEET_ID = "18Af7MohqKRIOlU9XuGCCmXeSaPfqOv8_DWrGH65Zqtc"

KOLOM_KAS = ["Tanggal", "Jenis", "Kategori", "Keterangan", "Jumlah", "Petugas"]
KOLOM_PENGUMUMAN = ["Tanggal", "Judul", "Isi", "MasaAktifJam"]
KOLOM_JAMAAH = ["Nama", "JenisKelamin", "NoWA", "Aktif", "Catatan"]
KOLOM_KAS_TERPISAH = ["Tanggal", "Keterangan", "Masuk", "Keluar", "Petugas"]

pengajian_malam_rabu = ["Ustadz Ihin", "Ustadz Nanang", "Ustadz Jujun", "Aang Deden"]
pengajian_senin = ["Ustadz Ihin", "Aang Deden", "Ustadz Ihin", "Ustadz Nanang"]

agenda_tetap = [
    ["Pengajian Salasaan", "Senin Malam Selasa", "Ba'da Isya", "Madrasah Al-Mutmainnah"],
    ["Pengajian Malam Rebo", "Selasa Malam Rabu", "19:30 - 21:30 WIB", "Masjid/Madrasah Al-Falah"],
    ["Pengajian Senenan Ibu-Ibu", "Senin Pagi", "07:30 - 09:00 WIB", "Madrasah Al-Falah"],
    ["Syahriahan Sholawat", "Manual", "20:00 - selesai", "Masjid Jami Al-Falah"],
]

DATA_KAS_AWAL = [
    {"Tanggal": "2026-05-01", "Jenis": "Pemasukan", "Kategori": "Saldo Awal", "Keterangan": "Serah terima dari bendahara lama", "Jumlah": 7080000, "Petugas": "Aceng Abdul Roup"},
    {"Tanggal": "2026-05-15", "Jenis": "Pemasukan", "Kategori": "Kotak Amal", "Keterangan": "Setoran kotak amal diterima bendahara", "Jumlah": 1661500, "Petugas": "Aceng Abdul Roup"},
    {"Tanggal": "2026-05-31", "Jenis": "Pemasukan", "Kategori": "Kotak Amal", "Keterangan": "Pembukaan kotak amal", "Jumlah": 942500, "Petugas": "Aceng Abdul Roup"},
    {"Tanggal": "2026-06-01", "Jenis": "Pengeluaran", "Kategori": "Perlengkapan", "Keterangan": "White board 2 buah dan spidol", "Jumlah": 358000, "Petugas": "Aceng Abdul Roup"},
]

DATA_JAMAAH_AWAL = [
    ["Usep", "Laki-laki", "6285871353759", "Ya", "-"],
    ["Elan", "Laki-laki", "6281916018461", "Ya", "-"],
    ["Joni", "Laki-laki", "628562287257", "Ya", "-"],
    ["Aang Kipl", "Laki-laki", "6285722764887", "Ya", "-"],
    ["Ustadz Ihin", "Laki-laki", "6287799541295", "Ya", "-"],
    ["Mang Ade Jiban", "Laki-laki", "6285927979070", "Ya", "-"],
    ["Dede Ro'i", "Laki-laki", "6281912607968", "Ya", "-"],
    ["Yudi", "Laki-laki", "6287708449234", "Ya", "-"],
    ["Amoy", "Perempuan", "6285794505300", "Ya", "-"],
    ["Zuri", "Perempuan", "6285220812225", "Ya", "-"],
    ["Mang Emon", "Laki-laki", "6283893804659", "Ya", "-"],
    ["Wawan", "Laki-laki", "6283113138008", "Ya", "-"],
    ["Hj. Uus", "Perempuan", "6283869494725", "Ya", "-"],
    ["Hanah", "Perempuan", "6287875612116", "Ya", "-"],
    ["Th. Ai Warung", "Perempuan", "6281911421598", "Ya", "-"],
    ["Th. Ai", "Perempuan", "6285603226828", "Ya", "-"],
    ["Neng", "Perempuan", "6283833418940", "Ya", "-"],
    ["Aang Deden", "Laki-laki", "6285722090778", "Khusus", "Hanya jika beliau pengisi acara"],
]


def rupiah(angka):
    try:
        return "Rp {:,.0f}".format(float(angka)).replace(",", ".")
    except:
        return "Rp 0"

def init_kas():
    if not os.path.exists(KAS_FILE):
        pd.DataFrame(DATA_KAS_AWAL, columns=KOLOM_KAS).to_csv(KAS_FILE, index=False)

def load_kas():
    """Membaca Kas Masjid langsung dari Google Sheet"""
    df = load_sheet_csv("Kas Masjid")
    if df.empty:
        return pd.DataFrame(columns=KOLOM_KAS)

    # Konversi data ke format yang benar
    df["Jumlah"] = pd.to_numeric(df["Jumlah"], errors="coerce").fillna(0)
    
    # Memastikan kolom sesuai dengan KOLOM_KAS
    for k in KOLOM_KAS:
        if k not in df.columns:
            df[k] = 0 if k == "Jumlah" else ""
            
    return df[KOLOM_KAS]

def save_kas(df):
    df.to_csv(KAS_FILE, index=False)


def rapikan_kas_terpisah(df):
    """Rapikan format sheet Kas Madrasah / Kas Rajaban."""
    if df is None or df.empty:
        return pd.DataFrame(columns=KOLOM_KAS_TERPISAH)

    df = df.copy()
    for k in KOLOM_KAS_TERPISAH:
        if k not in df.columns:
            df[k] = 0 if k in ["Masuk", "Keluar"] else ""

    df = df[KOLOM_KAS_TERPISAH].copy()
    df["Tanggal"] = df["Tanggal"].astype(str).str.strip()
    df["Keterangan"] = df["Keterangan"].astype(str).str.strip()
    df["Petugas"] = df["Petugas"].astype(str).str.strip()
    df["Masuk"] = pd.to_numeric(df["Masuk"], errors="coerce").fillna(0)
    df["Keluar"] = pd.to_numeric(df["Keluar"], errors="coerce").fillna(0)
    return df


def load_kas_sheet_terpisah(sheet_name):
    """Baca kas terpisah dari Google Sheet: Kas Madrasah / Kas Rajaban."""
    df = load_sheet_csv(sheet_name)
    return rapikan_kas_terpisah(df)


def simpan_kas_sheet_terpisah(sheet_name, tanggal, keterangan, masuk, keluar, petugas):
    """Simpan transaksi kas terpisah ke Google Sheet."""
    try:
        sh, info = koneksi_google_sheet_write()
        if sh is None:
            return False, info
        ws = sh.worksheet(sheet_name)
        ws.append_row(
            [str(tanggal), str(keterangan), float(masuk or 0), float(keluar or 0), str(petugas)],
            value_input_option="USER_ENTERED",
        )
        return True, f"Data berhasil disimpan ke sheet {sheet_name}."
    except Exception as e:
        return False, str(e)


def hitung_kas_terpisah(df):
    if df is None or df.empty:
        return 0, 0, 0
    masuk = pd.to_numeric(df.get("Masuk", 0), errors="coerce").fillna(0).sum()
    keluar = pd.to_numeric(df.get("Keluar", 0), errors="coerce").fillna(0).sum()
    return masuk, keluar, masuk - keluar


def baca_tanggal_kas(series):
    return series.map(
        lambda nilai: pd.to_datetime(nilai, unit="D", origin="1899-12-30")
        if isinstance(nilai, (int, float))
        else pd.to_datetime(nilai, errors="coerce")
    )


def ringkasan_notifikasi_kas(df, tanggal):
    awal_bulan = pd.Timestamp(tanggal).replace(day=1)
    awal_bulan_berikutnya = awal_bulan + pd.offsets.MonthBegin(1)
    bulan_lalu = awal_bulan - pd.Timedelta(days=1)

    transaksi = df[df["Jenis"].isin(["Pemasukan", "Pengeluaran"])]
    tanggal_transaksi = baca_tanggal_kas(transaksi["Tanggal"])
    jumlah = pd.to_numeric(transaksi["Jumlah"], errors="coerce")
    if tanggal_transaksi.isna().any() or jumlah.isna().any():
        raise ValueError("Ada transaksi dengan tanggal atau jumlah yang tidak valid.")

    pemasukan = transaksi["Jenis"].eq("Pemasukan")
    sebelum_bulan = tanggal_transaksi < awal_bulan
    bulan_ini = (tanggal_transaksi >= awal_bulan) & (tanggal_transaksi < awal_bulan_berikutnya)
    saldo_lalu = jumlah[sebelum_bulan & pemasukan].sum() - jumlah[sebelum_bulan & ~pemasukan].sum()
    masuk = jumlah[bulan_ini & pemasukan].sum()
    keluar = jumlah[bulan_ini & ~pemasukan].sum()
    rincian = transaksi.loc[bulan_ini].assign(
        Tanggal=tanggal_transaksi[bulan_ini], Jumlah=jumlah[bulan_ini]
    ).sort_values("Tanggal", kind="stable")
    baris = [
        f"📊 Ringkasan Kas Masjid {awal_bulan:%m/%Y}",
        f"Saldo akhir bulan lalu ({bulan_lalu:%m/%Y}): {rupiah(saldo_lalu)}",
    ]
    saldo = saldo_lalu
    if rincian.empty:
        baris.append("\nBelum ada transaksi untuk periode ini.")
    for transaksi_kas in rincian.itertuples(index=False):
        kategori = str(transaksi_kas.Kategori or "").strip()
        keterangan = str(transaksi_kas.Keterangan or "").strip()
        deskripsi = " — ".join(teks for teks in (kategori, keterangan) if teks)
        judul = " — ".join(teks for teks in (transaksi_kas.Jenis, deskripsi) if teks)
        perubahan = transaksi_kas.Jumlah if transaksi_kas.Jenis == "Pemasukan" else -transaksi_kas.Jumlah
        tanda = "+" if perubahan >= 0 else "−"
        saldo_baru = saldo + perubahan
        baris.append(f"\n{transaksi_kas.Tanggal:%d/%m/%Y} | {judul}")
        baris.append(f"{rupiah(saldo)} {tanda} {rupiah(abs(perubahan))} = {rupiah(saldo_baru)}")
        saldo = saldo_baru
    baris.extend([
        f"\nTotal pemasukan bulan ini: {rupiah(masuk)}",
        f"Total pengeluaran bulan ini: {rupiah(keluar)}",
        f"Saldo akhir periode: {rupiah(saldo)}",
    ])
    return "\n".join(baris)


def saldo_kas_sampai_akhir_bulan(sh, nama_sheet, awal_bulan_berikutnya):
    ws = sh.worksheet(nama_sheet)
    catatan = ws.get_all_records(value_render_option="UNFORMATTED_VALUE")
    if not catatan:
        return 0

    data = pd.DataFrame(catatan)
    if nama_sheet == "Kas Masjid":
        data = data[data["Jenis"].isin(["Pemasukan", "Pengeluaran"])]
        jumlah = pd.to_numeric(data["Jumlah"], errors="raise")
        perubahan = jumlah.where(data["Jenis"].eq("Pemasukan"), -jumlah)
    else:
        masuk = pd.to_numeric(data["Masuk"].replace("", 0), errors="raise")
        keluar = pd.to_numeric(data["Keluar"].replace("", 0), errors="raise")
        perubahan = masuk - keluar

    tanggal = baca_tanggal_kas(data["Tanggal"])
    if tanggal.isna().any():
        raise ValueError(f"Ada tanggal transaksi yang tidak valid di {nama_sheet}.")
    return perubahan[tanggal < awal_bulan_berikutnya].sum()


def buat_laporan_bulanan_barzaji(sh, tanggal_transaksi):
    awal_bulan_berikutnya = pd.Timestamp(tanggal_transaksi).normalize() + pd.offsets.MonthBegin(1)
    akhir_bulan = awal_bulan_berikutnya - pd.Timedelta(days=1)
    saldo_masjid, saldo_madrasah, saldo_rajaban = (
        saldo_kas_sampai_akhir_bulan(sh, nama, awal_bulan_berikutnya)
        for nama in ("Kas Masjid", "Kas Madrasah", "Kas Rajaban")
    )
    tanggal_laporan = format_tanggal(akhir_bulan.date()).split(", ", 1)[1]
    return f"""📊 *LAPORAN KAS BULANAN*
🕌 *MASJID JAMI AL-FALAH*

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Alhamdulillah, berikut kami sampaikan laporan kas Masjid Jami Al-Falah per tanggal {tanggal_laporan}.

💰 *Kas Masjid*
{rupiah(saldo_masjid)}

🎓 *Kas Madrasah*
{rupiah(saldo_madrasah)}

🏮 *Kas Rajaban*
{rupiah(saldo_rajaban)}

🙏 Kami mengucapkan terima kasih kepada seluruh jamaah, masyarakat, para donatur, pengurus DKM, serta semua pihak yang telah berpartisipasi dalam memakmurkan Masjid Jami Al-Falah.

Semoga setiap infak, sedekah, tenaga, dan dukungan yang diberikan menjadi amal jariyah yang terus mengalir pahalanya serta mendapat balasan terbaik dari Allah SWT.

🌐 Informasi lengkap:
{LINK_APP}

Wassalamu'alaikum Warahmatullahi Wabarakatuh."""


def tampilkan_laporan_barzaji(pesan):
    st.subheader("Laporan WhatsApp untuk Grup Al-Barzaji")
    st.caption("Salin pesan berikut, buka grup, lalu tempel dan kirim dari akun WhatsApp Akang.")
    st.code(pesan, language=None, wrap_lines=True)
    st.link_button("Buka Grup Al-Barzaji", GRUP_AL_BARZAJI)


SHEET_PENGUMUMAN = "Pengumuman Aplikasi"


@st.cache_data(ttl=20, show_spinner=False)
def baca_pengumuman_google():
    sh, _ = koneksi_google_sheet_write()
    if sh is None:
        return []
    try:
        return sh.worksheet(SHEET_PENGUMUMAN).get_all_records(numericise_ignore=["all"])
    except (gspread.WorksheetNotFound, gspread.exceptions.APIError, requests.RequestException):
        return []


def load_pengumuman():
    online = pd.DataFrame(baca_pengumuman_google(), columns=KOLOM_PENGUMUMAN)
    if os.path.exists(PENGUMUMAN_FILE):
        try:
            lama = pd.read_csv(PENGUMUMAN_FILE).reindex(columns=KOLOM_PENGUMUMAN)
            online = pd.concat([lama, online], ignore_index=True)
        except (OSError, pd.errors.ParserError, pd.errors.EmptyDataError):
            pass
    online["MasaAktifJam"] = pd.to_numeric(online["MasaAktifJam"], errors="coerce").fillna(24).astype(int)
    return online.drop_duplicates().sort_values("Tanggal", kind="stable")


@st.cache_resource
def kunci_pengumuman():
    return Lock()


def simpan_pengumuman(tanggal, judul, isi, masa_aktif):
    sh, _ = koneksi_google_sheet_write()
    if sh is None:
        raise RuntimeError("Google Sheets belum terhubung.")
    with kunci_pengumuman():
        try:
            ws = sh.worksheet(SHEET_PENGUMUMAN)
        except gspread.WorksheetNotFound:
            ws = sh.add_worksheet(title=SHEET_PENGUMUMAN, rows=100, cols=len(KOLOM_PENGUMUMAN))
        judul_kolom = ws.row_values(1)
        if judul_kolom and judul_kolom != KOLOM_PENGUMUMAN:
            raise RuntimeError("Kolom penyimpanan pengumuman tidak sesuai.")
        baris = [tanggal, judul, isi, masa_aktif]
        ws.append_rows([baris] if judul_kolom else [KOLOM_PENGUMUMAN, baris], value_input_option="RAW")
    baca_pengumuman_google.clear()


def filter_pengumuman_aktif(df):
    """Tampilkan pengumuman yang belum kadaluarsa.
    Default masa aktif 24 jam. MasaAktifJam = 0 berarti permanen.
    """
    if df.empty:
        return df.copy()

    hasil = df.copy()
    hasil["TanggalParse"] = pd.to_datetime(hasil["Tanggal"], errors="coerce")
    hasil["MasaAktifJam"] = pd.to_numeric(hasil.get("MasaAktifJam", 24), errors="coerce").fillna(24).astype(int)

    sekarang = waktu_wib()
    permanen = hasil["MasaAktifJam"] <= 0
    belum_expired = hasil["TanggalParse"] + pd.to_timedelta(hasil["MasaAktifJam"], unit="h") >= sekarang

    hasil = hasil[permanen | belum_expired].drop(columns=["TanggalParse"], errors="ignore")
    return hasil[KOLOM_PENGUMUMAN]

def init_jamaah():
    if not os.path.exists(JAMAAH_FILE):
        pd.DataFrame(DATA_JAMAAH_AWAL, columns=KOLOM_JAMAAH).to_csv(JAMAAH_FILE, index=False)

def load_sheet_csv(sheet_name):
    """Baca Google Sheet publik via CSV dengan Anti-Delay / Anti-Cache."""
    try:
        anti_delay = str(datetime.now().timestamp()).replace(".", "")
        url = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?tqx=out:csv&sheet={urllib.parse.quote(sheet_name)}&nocache={anti_delay}"
        return pd.read_csv(url, dtype=str).fillna("")
    except Exception:
        return pd.DataFrame()

def load_kas():
    """Membaca Kas Masjid langsung dari Google Sheet"""
    df = load_sheet_csv("Kas Masjid")
    if df.empty:
        return pd.DataFrame(columns=KOLOM_KAS)

    # Konversi data ke format yang benar
    df["Jumlah"] = pd.to_numeric(df["Jumlah"], errors="coerce").fillna(0)
    
    # Memastikan kolom sesuai dengan KOLOM_KAS
    for k in KOLOM_KAS:
        if k not in df.columns:
            df[k] = 0 if k == "Jumlah" else ""
            
    return df[KOLOM_KAS]

def rapikan_jamaah_df(df):
    for k in KOLOM_JAMAAH:
        if k not in df.columns:
            df[k] = ""
    df = df[KOLOM_JAMAAH].copy()
    df["Nama"] = df["Nama"].astype(str).str.strip()
    df["JenisKelamin"] = df["JenisKelamin"].astype(str).str.strip()
    df["JenisKelamin"] = df["JenisKelamin"].replace({
        "L": "Laki-laki", "l": "Laki-laki", "LAKI-LAKI": "Laki-laki", "Laki Laki": "Laki-laki",
        "P": "Perempuan", "p": "Perempuan", "PEREMPUAN": "Perempuan"
    })
    df["NoWA"] = df["NoWA"].astype(str).apply(normalisasi_wa)
    df["Aktif"] = df["Aktif"].astype(str).str.strip().replace({"": "Ya", "YA": "Ya", "ya": "Ya"})
    df["Catatan"] = df["Catatan"].astype(str).replace({"": "-"})
    df = df[df["Nama"] != ""].copy()
    return df

def load_jamaah():
    # Prioritas utama: Google Sheet Jamaah
    online = load_sheet_csv("Jamaah")
    if not online.empty:
        return rapikan_jamaah_df(online)

    # Fallback: CSV lokal lama
    init_jamaah()
    try:
        df = pd.read_csv(JAMAAH_FILE, dtype=str).fillna("-")
        for k in KOLOM_JAMAAH:
            if k not in df.columns:
                df[k] = "-"
        return rapikan_jamaah_df(df)
    except Exception:
        return pd.DataFrame(DATA_JAMAAH_AWAL, columns=KOLOM_JAMAAH)

def load_setting_wa():
    df = load_sheet_csv("Setting WA")
    if df.empty or "Key" not in df.columns or "Value" not in df.columns:
        return {}
    return dict(zip(df["Key"].astype(str), df["Value"].astype(str)))

KOLOM_SETTING_PENGAJIAN = ["Kegiatan", "PengisiManual", "Tempat", "Jam", "Catatan"]

DEFAULT_SETTING_PENGAJIAN = pd.DataFrame([
    ["Pengajian Salasaan", "", "Madrasah Al-Mutmainnah", "Ba'da Isya", "Tanpa nama ustadz di pesan WA"],
    ["Pengajian Malam Rebo", "", "Masjid/Madrasah Al-Falah", "19:30 - 21:30 WIB", "Kosongkan pengisi manual untuk memakai rotasi"],
    ["Pengajian Senenan Ibu-Ibu", "", "Madrasah Al-Falah", "07:30 - 09:00 WIB", "Kosongkan pengisi manual untuk memakai rotasi"],
], columns=KOLOM_SETTING_PENGAJIAN)

def load_setting_pengajian():
    df = load_sheet_csv("Setting Pengajian")
    if df.empty:
        return DEFAULT_SETTING_PENGAJIAN.copy()
    for k in KOLOM_SETTING_PENGAJIAN:
        if k not in df.columns:
            df[k] = ""
    return df[KOLOM_SETTING_PENGAJIAN].copy()

def get_setting_pengajian(kegiatan, kolom, default=""):
    try:
        df = load_setting_pengajian()
        row = df[df["Kegiatan"].astype(str).str.lower().str.strip() == str(kegiatan).lower().strip()]
        if row.empty:
            return default
        val = str(row.iloc[0].get(kolom, "")).strip()
        return val if val else default
    except Exception:
        return default

def simpan_setting_pengajian_google(df):
    try:
        sh, info = koneksi_google_sheet_write()
        if sh is None:
            return False, info
        try:
            ws = sh.worksheet("Setting Pengajian")
        except Exception:
            ws = sh.add_worksheet(title="Setting Pengajian", rows=20, cols=5)
        ws.clear()
        ws.append_row(KOLOM_SETTING_PENGAJIAN, value_input_option="USER_ENTERED")
        for _, r in df[KOLOM_SETTING_PENGAJIAN].iterrows():
            ws.append_row([str(r.get(c, "")) for c in KOLOM_SETTING_PENGAJIAN], value_input_option="USER_ENTERED")
        return True, "Pengaturan pengajian berhasil disimpan."
    except Exception as e:
        return False, str(e)

def save_jamaah(df):
    # Fallback lokal lama, tetap disimpan untuk cadangan.
    df.to_csv(JAMAAH_FILE, index=False)


def simpan_jamaah_google(nama, jk, nowa, aktif, catatan):
    """Simpan data jamaah langsung ke Google Sheet tab Jamaah."""
    try:
        sh, info = koneksi_google_sheet_write()
        if sh is None:
            return False, info

        ws = sh.worksheet("Jamaah")
        ws.append_row(
            [str(nama).strip(), str(jk).strip(), normalisasi_wa(nowa), str(aktif).strip(), str(catatan).strip() or "-"],
            value_input_option="USER_ENTERED"
        )
        return True, "Data jamaah berhasil disimpan ke Google Sheet."
    except Exception as e:
        return False, str(e)

def normalisasi_wa(nomor):
    nomor = str(nomor).replace("+", "").replace("-", "").replace(" ", "").strip()
    if nomor.startswith("0"):
        nomor = "62" + nomor[1:]
    return nomor

def wa_nomor_link(nomor, text):
    return f"https://wa.me/{normalisasi_wa(nomor)}?text=" + urllib.parse.quote(text)

PENUTUP_DAKWAH = [
    "Mari kita luangkan waktu untuk menghadiri majelis ilmu, mempererat ukhuwah Islamiyah, serta bersama-sama menambah ilmu agama demi meraih ridha Allah SWT.",
    "Majelis ilmu adalah salah satu jalan menuju rahmat Allah. Semoga Allah SWT memudahkan langkah kita untuk menghadirinya.",
    "Semoga setiap langkah menuju majelis ilmu menjadi sebab bertambahnya keberkahan hidup kita.",
    "Dengan penuh kerendahan hati, mari kita hidupkan majelis ilmu sebagai sarana memperkuat iman dan silaturahmi.",
    "Semoga Allah SWT menggerakkan hati kita untuk mencintai majelis ilmu dan memudahkan langkah menuju kebaikan.",
]

def kalimat_penutup_dakwah():
    try:
        return PENUTUP_DAKWAH[waktu_wib().isocalendar()[1] % len(PENUTUP_DAKWAH)]
    except Exception:
        return PENUTUP_DAKWAH[0]

def pesan_salasaan():
    return f"""🕌 PENGAJIAN SALASAAN

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Insya Allah malam ini akan dilaksanakan Pengajian Salasaan untuk bapak-bapak.

📍 Tempat:
Madrasah Al-Mutmainnah

🕢 Waktu:
Ba'da Shalat Isya

{kalimat_penutup_dakwah()}

Semoga Allah SWT memberikan kemudahan langkah, kesehatan, dan keberkahan kepada kita semua.

Jazakumullahu khairan katsiran.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

🕌 DKM Masjid Jami Al-Falah"""

def pesan_senenan(pengisi):
    return f"""🌸 PENGAJIAN SENENAN IBU-IBU

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Insya Allah besok pagi akan dilaksanakan Pengajian Senenan Ibu-Ibu.

👳 Pengisi:
{pengisi}

🕢 Waktu:
07.30 WIB - 09.00 WIB

📍 Tempat:
Madrasah Al-Falah

{kalimat_penutup_dakwah()}

Semoga Allah SWT memberikan kemudahan langkah, kesehatan, dan keberkahan kepada kita semua.

Jazakumullahu khairan katsiran.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

🕌 DKM Masjid Jami Al-Falah"""

def pesan_malam_rabu(pengisi):
    return f"""🕌 PENGAJIAN MALAM REBO

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Insya Allah malam ini akan dilaksanakan Pengajian Malam Rebo untuk bapak-bapak.

👳 Pengisi:
{pengisi}

🕢 Waktu:
19.30 WIB - 21.30 WIB

📍 Tempat:
Masjid/Madrasah Al-Falah

{kalimat_penutup_dakwah()}

Semoga Allah SWT memberikan kemudahan langkah, kesehatan, dan keberkahan kepada kita semua.

Jazakumullahu khairan katsiran.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

🕌 DKM Masjid Jami Al-Falah"""

def pesan_syahriahan():
    return f"""🤲 SYAHRIAHAN SHOLAWAT

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Insya Allah malam ini akan dilaksanakan Syahriahan Sholawat di Masjid Jami Al-Falah.

👳 Pimpinan:
Aang Deden Kasyful Anwar

🕗 Waktu:
20.00 WIB - selesai

📍 Tempat:
Masjid Jami Al-Falah

Mari bersama-sama menghadiri majelis sholawat, mempererat ukhuwah Islamiyah, dan memohon keberkahan kepada Allah SWT.

Jazakumullahu khairan katsiran.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.

🕌 DKM Masjid Jami Al-Falah"""

def wa_link(text):
    return "https://wa.me/?text=" + urllib.parse.quote(text)

def kirim_telegram(pesan):
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not token:
        try:
            token = st.secrets["TELEGRAM_BOT_TOKEN"]
        except:
            token = None
    if not token:
        return False
    try:
        url = f"https://api.telegram.org/bot{token}/sendMessage"
        respons = requests.post(url, json={"chat_id": CHAT_ID, "text": pesan}, timeout=10)
        return respons.ok and respons.json().get("ok") is True
    except:
        return False


def kirim_laporan_telegram(pesan):
    # Batasi tiap bagian agar aman untuk panjang pesan Telegram, termasuk emoji.
    batas = 2000
    while len(pesan) > batas:
        akhir = pesan.rfind("\n", 0, batas + 1)
        if akhir <= 0:
            akhir = batas
        if not kirim_telegram(pesan[:akhir]):
            return False
        pesan = pesan[akhir:].lstrip("\n")
    return kirim_telegram(pesan)


def kirim_notifikasi_pemasukan_kas(ws, tanggal, pesan):
    ringkasan_tersedia = True
    try:
        data = ws.get_all_records(value_render_option="UNFORMATTED_VALUE")
        ringkasan = ringkasan_notifikasi_kas(pd.DataFrame(data, columns=KOLOM_KAS), tanggal)
    except Exception:
        ringkasan_tersedia = False
        ringkasan = "Ringkasan kas belum bisa dihitung dari Google Sheet."

    return kirim_laporan_telegram(f"{pesan}\n\n{ringkasan}"), ringkasan_tersedia


def tampilkan_status_notifikasi_kas(terkirim, ringkasan_tersedia):
    if not terkirim:
        st.warning("Transaksi sudah disimpan, tetapi pengiriman notifikasi Telegram belum lengkap.")
    elif not ringkasan_tersedia:
        st.warning("Notifikasi transaksi terkirim, tetapi ringkasan kas belum bisa dihitung.")
    else:
        st.rerun()


def ambil_secret(nama, default=""):
    try:
        return st.secrets[nama]
    except Exception:
        return os.getenv(nama, default)

def ambil_service_account_info():
    """Ambil data Service Account dari Streamlit Secrets.
    Mendukung 3 format:
    1) [gcp_service_account]
    2) GOOGLE_SERVICE_ACCOUNT berisi JSON string
    3) key service account ditaruh langsung di root Secrets
    """
    try:
        if "gcp_service_account" in st.secrets:
            return dict(st.secrets["gcp_service_account"])
    except Exception:
        pass

    try:
        if "GOOGLE_SERVICE_ACCOUNT" in st.secrets:
            raw = st.secrets["GOOGLE_SERVICE_ACCOUNT"]
            if isinstance(raw, str):
                return json.loads(raw)
            return dict(raw)
    except Exception:
        pass

    # Format root-level seperti: type, project_id, private_key, client_email, dll.
    keys = [
        "type", "project_id", "private_key_id", "private_key",
        "client_email", "client_id", "auth_uri", "token_uri",
        "auth_provider_x509_cert_url", "client_x509_cert_url", "universe_domain"
    ]
    info = {}
    for k in keys:
        try:
            if k in st.secrets:
                info[k] = st.secrets[k]
        except Exception:
            pass

    if "private_key" in info:
        info["private_key"] = str(info["private_key"]).replace("\\n", "\n")

    if "client_email" in info and "private_key" in info:
        info.setdefault("type", "service_account")
        info.setdefault("token_uri", "https://oauth2.googleapis.com/token")
        return info

    return None


def koneksi_google_sheet_write():
    try:
        info = ambil_service_account_info()
        if not info:
            return None, "Service Account belum ditemukan di Streamlit Secrets"

        scopes = [
            "https://www.googleapis.com/auth/spreadsheets",
            "https://www.googleapis.com/auth/drive",
        ]
        creds = Credentials.from_service_account_info(info, scopes=scopes)
        client = gspread.authorize(creds)
        return client.open_by_key(SHEET_ID), "OK"
    except Exception as e:
        return None, str(e)


def baca_log_wa():
    try:
        sh, info = koneksi_google_sheet_write()
        if sh is None:
            return pd.DataFrame(columns=["Tanggal", "Nama", "NoWA", "JenisPesan", "Status", "Keterangan"])
        ws = sh.worksheet("Log WA")
        data = ws.get_all_records()
        return pd.DataFrame(data)
    except Exception:
        return pd.DataFrame(columns=["Tanggal", "Nama", "NoWA", "JenisPesan", "Status", "Keterangan"])




def tanggal_berikutnya(target_weekday):
    hari_ini = date.today()
    selisih = (target_weekday - hari_ini.weekday()) % 7
    return hari_ini + timedelta(days=selisih)

def index_rotasi_rabu(tgl_rabu):
    start = date(2026, 6, 16)
    return ((tgl_rabu - start).days // 7) % 4

def index_rotasi_senin(tgl_senin):
    start = date(2026, 6, 15)
    return ((tgl_senin - start).days // 7) % 4

def format_tanggal(tgl):
    hari = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
    bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
    return f"{hari[tgl.weekday()]}, {tgl.day} {bulan[tgl.month-1]} {tgl.year}"

@st.cache_data(ttl=3600)
def kalender_hijriah_online(tgl):
    try:
        tanggal_api = tgl.strftime("%d-%m-%Y")
        url = f"https://api.aladhan.com/v1/gToH/{tanggal_api}"
        r = requests.get(url, timeout=10).json()
        h = r["data"]["hijri"]

        nama_bulan_id = {
            "Muharram": "Muharram",
            "Safar": "Safar",
            "Rabīʿ al-awwal": "Rabiul Awal",
            "Rabīʿ al-thānī": "Rabiul Akhir",
            "Jumādá al-ūlá": "Jumadil Awal",
            "Jumādá al-ākhirah": "Jumadil Akhir",
            "Rajab": "Rajab",
            "Shaʿbān": "Sya'ban",
            "Ramaḍān": "Ramadhan",
            "Shawwāl": "Syawal",
            "Dhū al-Qaʿdah": "Dzulqa'dah",
            "Dhū al-Ḥijjah": "Dzulhijjah",
        }

        bulan_en = h["month"]["en"]
        bulan_id = nama_bulan_id.get(bulan_en, bulan_en)
        return f"{int(h['day'])} {bulan_id} {h['year']} H"
    except (requests.RequestException, KeyError, TypeError, ValueError):
        return hijriah_perkiraan(tgl)

def waktu_wib():
    return datetime.now(WIB).replace(tzinfo=None)

def tanggal_bawaan_kotak_amal(hari_ini):
    if hari_ini.day <= 2:
        return hari_ini.replace(day=1) - timedelta(days=1)
    return hari_ini


def daftar_agenda_terdekat():
    sekarang = waktu_wib()
    agenda = []

    # Pengajian Salasaan: Senin malam, pengumuman Senin sore.
    tgl_salasaan = tanggal_berikutnya(0)
    mulai_salasaan = datetime(tgl_salasaan.year, tgl_salasaan.month, tgl_salasaan.day, 19, 30)
    selesai_salasaan = datetime(tgl_salasaan.year, tgl_salasaan.month, tgl_salasaan.day, 21, 30)
    if selesai_salasaan < sekarang:
        mulai_salasaan += timedelta(days=7)
        selesai_salasaan += timedelta(days=7)
    agenda.append({
        "nama": "Pengajian Salasaan",
        "mulai": mulai_salasaan,
        "selesai": selesai_salasaan,
        "pengisi": "Tanpa nama pengisi",
    })

    tgl_selasa = tanggal_berikutnya(1)
    mulai_selasa = datetime(tgl_selasa.year, tgl_selasa.month, tgl_selasa.day, 19, 30)
    selesai_selasa = datetime(tgl_selasa.year, tgl_selasa.month, tgl_selasa.day, 21, 30)

    if selesai_selasa < sekarang:
        mulai_selasa += timedelta(days=7)
        selesai_selasa += timedelta(days=7)

    agenda.append({
        "nama": "Pengajian Malam Rebo",
        "mulai": mulai_selasa,
        "selesai": selesai_selasa,
        "pengisi": pengajian_malam_rabu[index_rotasi_rabu(mulai_selasa.date())],
    })

    tgl_senin = tanggal_berikutnya(0)
    mulai_senin = datetime(tgl_senin.year, tgl_senin.month, tgl_senin.day, 7, 30)
    selesai_senin = datetime(tgl_senin.year, tgl_senin.month, tgl_senin.day, 9, 0)

    if selesai_senin < sekarang:
        mulai_senin += timedelta(days=7)
        selesai_senin += timedelta(days=7)

    agenda.append({
        "nama": "Pengajian Senenan Ibu-Ibu",
        "mulai": mulai_senin,
        "selesai": selesai_senin,
        "pengisi": pengajian_senin[index_rotasi_senin(mulai_senin.date())],
    })

    return sorted(agenda, key=lambda x: x["mulai"])

def status_pengajian_terdekat():
    sekarang = waktu_wib()
    agenda = daftar_agenda_terdekat()

    for item in agenda:
        if item["mulai"] <= sekarang <= item["selesai"]:
            item["target"] = item["selesai"]
            return item, "berjalan"

    for item in agenda:
        if item["mulai"] > sekarang:
            item["target"] = item["mulai"]
            return item, "menunggu"

    agenda[0]["target"] = agenda[0]["mulai"]
    return agenda[0], "menunggu"

def sidik_kredensial_admin(username, password):
    data = json.dumps([username, password], ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def buka_menu_admin():
    username = str(ambil_secret("ADMIN_USERNAME") or "").strip()
    password = str(ambil_secret("ADMIN_PASSWORD") or "")
    if not username or not password:
        st.session_state.pop("admin_session", None)
        st.header("Masuk Admin")
        st.info("Akses admin belum diatur. Isi ADMIN_USERNAME dan ADMIN_PASSWORD di Streamlit Secrets.")
        st.stop()

    kredensial = sidik_kredensial_admin(username, password)
    if st.session_state.get("admin_session") == kredensial:
        if st.sidebar.button("Keluar Admin", key="keluar-alfalah", use_container_width=True):
            st.session_state.pop("admin_session", None)
            st.rerun()
        return

    st.session_state.pop("admin_session", None)
    st.header("Masuk Admin")
    kolom, _ = st.columns([1, 2])
    with kolom, st.form("login_admin", clear_on_submit=True):
        nama_input = st.text_input("Username", autocomplete="username")
        sandi_input = st.text_input("Password", type="password", autocomplete="current-password")
        masuk = st.form_submit_button("Masuk", type="primary", use_container_width=True)

    if masuk:
        calon = sidik_kredensial_admin(nama_input.strip(), sandi_input)
        if hmac.compare_digest(calon, kredensial):
            st.session_state["admin_session"] = kredensial
            st.rerun()
        st.error("Username atau password salah.")
    st.stop()


@st.cache_data
def foto_banner_masjid():
    with Image.open(Path(__file__).with_name("banner.png")) as foto:
        foto.thumbnail((1100, 620))
        hasil = BytesIO()
        foto.convert("RGB").save(hasil, format="JPEG", quality=86)
    return b64encode(hasil.getvalue()).decode("ascii")


def tampilkan_waktu_dashboard(target, sedang_berjalan):
    target_wib = target.replace(tzinfo=timezone(timedelta(hours=7))).isoformat()
    label = "Berakhir dalam" if sedang_berjalan else "Dimulai dalam"
    components.html(f"""
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600&display=swap">
    <style>body {{ margin:0; }}</style>
    <div id="waktu" style="color:#e7edf5;font:500 13px Poppins,sans-serif;margin:0;padding:7px 10px;background:#142d42;border:1px solid #3d6182;border-radius:11px;width:fit-content;"></div>
    <script>
    const target = Date.parse({json.dumps(target_wib)});
    const label = {json.dumps(label)};
    const formatJam = new Intl.DateTimeFormat('id-ID', {{timeZone:'Asia/Jakarta',timeStyle:'medium'}});
    const tampil = document.getElementById('waktu');
    function perbarui() {{
      const sekarang = new Date();
      const sisa = Math.max(0, Math.ceil((target - sekarang) / 1000));
      const hari = Math.floor(sisa / 86400);
      const jam = Math.floor(sisa / 3600) % 24;
      const menit = Math.floor(sisa / 60) % 60;
      const durasi = hari ? `${{hari}} hari ${{jam}} jam` : `${{jam}} jam ${{menit}} menit`;
      tampil.textContent = `${{formatJam.format(sekarang)}} WIB · ${{sisa > 0 ? label + ' ' + durasi : 'Waktu agenda tercapai'}}`;
    }}
    perbarui();
    setInterval(perbarui, 1000);
    </script>
    """, height=39)


st.sidebar.markdown(f'<div class="identitas-masjid">{ikon_svg("masjid")}<span>Masjid Jami<br>Al-Falah</span></div>', unsafe_allow_html=True)
mode = st.sidebar.radio(
    "Mode Aplikasi", ["👥 Jamaah", "🔐 Admin"], horizontal=True, key="mode-alfalah",
    format_func=lambda pilihan: pilihan.split(" ", 1)[1],
)
gaya_dasbor(admin=mode == "🔐 Admin")
menu_jamaah = ["🏠 Dashboard", "👥 Pengurus DKM", "📅 Jadwal Pengajian", "📢 Pengumuman", "📲 Share WhatsApp"]

if mode == "🔐 Admin":
    menu = st.sidebar.radio("Menu Admin", [
        "🏠 Dashboard", "💰 Input Kas", "📦 Input Kotak Amal", "🏫 Kas Madrasah",
        "🎉 Kas Rajaban", "📊 Laporan Kas", "👥 Data Jamaah", "📲 WA Jamaah",
        "⚙️ Pengaturan Pengajian", *menu_jamaah[1:],
    ], key="menu-alfalah", format_func=lambda pilihan: "Iuran PHBI" if pilihan == "🎉 Kas Rajaban" else pilihan.split(" ", 1)[1])
    buka_menu_admin()
else:
    st.session_state.pop("admin_session", None)
    menu = st.sidebar.radio("Menu Jamaah", menu_jamaah, key="menu-alfalah", format_func=lambda pilihan: pilihan.split(" ", 1)[1])

kas_df = load_kas()
kas_madrasah_df = load_kas_sheet_terpisah("Kas Madrasah")
kas_rajaban_df = load_kas_sheet_terpisah("Kas Rajaban")
pengumuman_df = load_pengumuman()
pengumuman_aktif_df = filter_pengumuman_aktif(pengumuman_df)

setting_wa_online = load_setting_wa()
LINK_APP = setting_wa_online.get("LinkApp", LINK_APP)
GRUP_AL_BARZAJI = setting_wa_online.get("GroupBarzaji", GRUP_AL_BARZAJI)

if menu == "🏠 Dashboard":
    sekarang = datetime.now(WIB)
    tanggal_wib = sekarang.date()
    waktu_dashboard = siapkan_waktu_dashboard(sekarang, pengaturan_salat(load_sheet_csv))
    tanggal = escape(f"Cianjur · {format_tanggal(tanggal_wib)} · {kalender_hijriah_online(tanggal_wib)}")
    st.markdown(f"""
    <section class="banner-masjid" style="--foto-masjid:url('data:image/jpeg;base64,{foto_banner_masjid()}')">
        <h1 class="judul-berjalan" tabindex="0">
            <span class="judul-berjalan-rel">
                <span class="judul-berjalan-teks">Selamat Datang di Masjid Jami Al-Falah</span>
                <span class="judul-berjalan-teks" aria-hidden="true">Selamat Datang di Masjid Jami Al-Falah</span>
                <span class="judul-berjalan-teks" aria-hidden="true">Selamat Datang di Masjid Jami Al-Falah</span>
            </span>
        </h1>
        <p>Assalamu'alaikum Warahmatullahi Wabarakatuh.</p>
        <div class="banner-meta">
            <p class="banner-tanggal">{ikon_svg("kalender")} {tanggal}</p>
            <p class="rekening-donasi">{ikon_svg("kas")} <span>Rekening Donasi BSI <strong>7380500447</strong> <span class="rekening-nama">a.n. Masjid Jami Al-Falah</span></span></p>
        </div>
    </section>
    """, unsafe_allow_html=True)

    jam_dasbor(waktu_dashboard)

    pemasukan = kas_df.loc[kas_df["Jenis"].eq("Pemasukan"), "Jumlah"].sum()
    pengeluaran = kas_df.loc[kas_df["Jenis"].eq("Pengeluaran"), "Jumlah"].sum()
    masuk_madrasah, keluar_madrasah, saldo_madrasah = hitung_kas_terpisah(kas_madrasah_df)
    masuk_rajaban, keluar_rajaban, saldo_rajaban = hitung_kas_terpisah(kas_rajaban_df)
    saldo_kas = {
        "Kas Masjid": (pemasukan, pengeluaran, pemasukan - pengeluaran, kas_df),
        "Kas Madrasah": (masuk_madrasah, keluar_madrasah, saldo_madrasah, kas_madrasah_df),
        "Kas Rajaban": (masuk_rajaban, keluar_rajaban, saldo_rajaban, kas_rajaban_df),
    }
    label_kas = {"Kas Rajaban": "Iuran PHBI"}
    with st.container(key="saldo-dasbor"):
        for kolom, (nama_kas, (_, _, saldo, _)), tema in zip(
            st.columns(3, gap="small"), saldo_kas.items(), ("mosque", "book", "lantern"),
        ):
            with kolom:
                kartu_saldo(label_kas.get(nama_kas, nama_kas), rupiah(saldo), tema)

    bagian = st.radio(
        "Bagian dashboard", ["Hari Ini", "Rincian Kas", "Pengajian", "Pengumuman"],
        horizontal=True, label_visibility="collapsed", key="bagian-alfalah",
    )
    if bagian == "Hari Ini":
        agenda, status = status_pengajian_terdekat()
        kiri, kanan = st.columns([3, 2], gap="small")
        with kiri:
            panel_salat(waktu_dashboard)
            with st.container(key="kontak-dkm"):
                st.link_button("Hubungi pengurus DKM", wa_link("Assalamu'alaikum, saya ingin menghubungi pengurus DKM Masjid Jami Al-Falah."))
        with kanan:
            with st.container(border=True, key="panel-agenda"):
                hari_ini = agenda["mulai"].date() == tanggal_wib
                keterangan = "Sedang Berlangsung" if status == "berjalan" else "Pengajian Hari Ini" if hari_ini else "Pengajian Terdekat"
                kelas = "judul-panel-mini agenda-hari-ini" if hari_ini else "judul-panel-mini"
                st.markdown(f'<div class="{kelas}">{ikon_svg("kalender")} {keterangan}</div>', unsafe_allow_html=True)
                nama_agenda = escape(agenda["nama"])
                st.markdown(f"""
                <h4 class="judul-berjalan" tabindex="0">
                    <span class="judul-berjalan-rel">
                        <span class="judul-berjalan-teks">{nama_agenda}</span>
                        <span class="judul-berjalan-teks" aria-hidden="true">{nama_agenda}</span><span class="judul-berjalan-teks" aria-hidden="true">{nama_agenda}</span>
                    </span>
                </h4>
                """, unsafe_allow_html=True)
                mulai = agenda["mulai"]
                selesai = agenda["selesai"]
                tanggal_agenda = escape(format_tanggal(mulai.date()))
                jam_agenda = f"{mulai:%H:%M}–{selesai:%H:%M} WIB"
                pengisi = escape(str(get_setting_pengajian(agenda["nama"], "PengisiManual", agenda["pengisi"])))
                st.markdown(f'<div class="meta-agenda">{ikon_svg("kalender")} {tanggal_agenda}</div>'
                            f'<div class="meta-agenda">{ikon_svg("jam")} {jam_agenda}</div>'
                            f'<div class="meta-agenda">{ikon_svg("orang")} {pengisi}</div>', unsafe_allow_html=True)
                tampilkan_waktu_dashboard(agenda["target"], status == "berjalan")
            tampilkan_papan_pengumuman(pengumuman_aktif_df)
    elif bagian == "Rincian Kas":
        pilihan = st.selectbox("Pilih kas", list(saldo_kas), format_func=lambda nama: label_kas.get(nama, nama))
        masuk, keluar, _, data = saldo_kas[pilihan]
        c1, c2 = st.columns(2)
        c1.metric("Total pemasukan", rupiah(masuk))
        c2.metric("Total pengeluaran", rupiah(keluar))
        tampil = data.tail(20).copy()
        for kolom in ("Jumlah", "Masuk", "Keluar"):
            if kolom in tampil:
                tampil[kolom] = tampil[kolom].map(rupiah)
        st.dataframe(tampil, height=220, hide_index=True, use_container_width=True)
        if pilihan == "Kas Masjid":
            with st.container(border=True, key="panel-tren"):
                tampilkan_tren_kas(kas_df, tanggal_wib, rupiah)
    elif bagian == "Pengajian":
        jadwal = []
        for agenda in daftar_agenda_terdekat():
            mulai = agenda["mulai"]
            selesai = agenda["selesai"]
            pengisi = get_setting_pengajian(agenda["nama"], "PengisiManual", agenda["pengisi"])
            jadwal.append([agenda["nama"], format_tanggal(mulai.date()), f"{mulai:%H:%M}–{selesai:%H:%M} WIB", pengisi])
        jadwal.append(["Syahriahan Sholawat", "Sesuai pengumuman", "20:00 WIB", ""])
        st.dataframe(pd.DataFrame(jadwal, columns=["Kegiatan", "Tanggal", "Waktu", "Pengisi"]),
                     height=180, hide_index=True, use_container_width=True)
    else:
        if pengumuman_aktif_df.empty:
            st.info("Belum ada pengumuman aktif.")
        else:
            terbaru = pengumuman_aktif_df.iloc[-1]
            st.markdown("#### Pengumuman terbaru")
            st.write(terbaru["Judul"])
            st.text(terbaru["Isi"])
            with st.expander("Lihat semua pengumuman aktif"):
                st.dataframe(pengumuman_aktif_df[["Tanggal", "Judul", "Isi"]],
                             height=200, hide_index=True, use_container_width=True)

elif menu == "💰 Input Kas":
    st.subheader("💰 Input Kas Admin")
    with st.form("form_kas"):
        c1, c2, c3 = st.columns(3)
        tanggal = c1.date_input("Tanggal Transaksi", waktu_wib().date())
        jenis = c2.selectbox("Jenis", ["Pemasukan", "Pengeluaran"])
        kategori = c3.selectbox("Kategori", ["Infaq Jumat", "Kotak Amal", "Donatur", "Pembangunan", "Listrik", "Kebersihan", "Lainnya"])
        keterangan = st.text_input("Keterangan")
        jumlah = input_rupiah("Jumlah", key="jumlah_kas_masjid")
        petugas = st.text_input("Petugas", value="Aceng Abdul Roup")
        simpan = st.form_submit_button("💾 Simpan Kas")
        
    if simpan:
        if jumlah is None:
            st.error("Isi jumlah dengan angka rupiah, misalnya 100.000.")
            st.stop()
        try:
            sh, info = koneksi_google_sheet_write()
            if sh is not None:
                ws = sh.worksheet("Kas Masjid")
                ws.append_row(
                    [str(tanggal), str(jenis), str(kategori), str(keterangan), jumlah, str(petugas)],
                    value_input_option="USER_ENTERED"
                )
                st.success("Data kas berhasil disimpan ke Google Sheet!")
                pesan = f"🕌 APP MASJID JAMI AL-FALAH\n\nData Kas Baru\nJenis: {jenis}\nKategori: {kategori}\nTanggal: {tanggal}\nJumlah: {rupiah(jumlah)}\nPetugas: {petugas}\nKeterangan: {keterangan}"
                st.cache_data.clear()
                if jenis == "Pemasukan":
                    tampilkan_status_notifikasi_kas(*kirim_notifikasi_pemasukan_kas(ws, tanggal, pesan))
                else:
                    kirim_telegram(pesan)
                    st.rerun()
            else:
                st.error(f"Gagal koneksi ke Sheet: {info}")
        except Exception as e:
            st.error(f"Error menyimpan: {str(e)}")

elif menu == "📦 Input Kotak Amal":
    st.subheader("📦 Input Kotak Amal Admin")
    st.caption("Bisa untuk kotak amal masjid biasa atau kotak amal Senenan madrasah.")
    st.caption("Saat input tanggal 1–2, tanggal buka bawaan adalah hari terakhir bulan lalu. Sesuaikan dengan tanggal buka kotak.")
    tempat_draf = st.container()

    with st.form("form_kotak_v18_1"):
        c1, c2 = st.columns(2)
        tanggal = c1.date_input("Tanggal Buka Kotak Amal", tanggal_bawaan_kotak_amal(waktu_wib().date()))
        kategori_kotak = c2.selectbox("Jenis Kotak Amal", ["Kotak Amal", "Kotak Amal Senenan"])
        jumlah = input_rupiah("Jumlah Kotak Amal", key="jumlah_kotak_amal")
        keterangan = st.text_input("Keterangan", value="Kotak amal masjid" if kategori_kotak == "Kotak Amal" else "Kotak amal Senenan madrasah")
        petugas = st.text_input("Petugas Penghitung", value="Aceng Abdul Roup")
        simpan = st.form_submit_button("💾 Simpan Kotak Amal")

    if simpan:
        if jumlah is None:
            st.error("Isi jumlah dengan angka rupiah, misalnya 100.000.")
            st.stop()
        try:
            sh, info = koneksi_google_sheet_write()
            if sh is not None:
                ws = sh.worksheet("Kas Masjid")
                ws.append_row(
                    [str(tanggal), "Pemasukan", str(kategori_kotak), str(keterangan), jumlah, str(petugas)],
                    value_input_option="USER_ENTERED"
                )
                
                pesan_admin = f"🕌 APP MASJID JAMI AL-FALAH\n\nPemasukan {kategori_kotak}\nTanggal: {tanggal}\nJumlah: {rupiah(jumlah)}\nPetugas: {petugas}\nKeterangan: {keterangan}"
                status_notifikasi = kirim_notifikasi_pemasukan_kas(ws, tanggal, pesan_admin)
                st.success(f"{kategori_kotak} berhasil disimpan ke Google Sheet!")
                
                st.session_state.pop("laporan_barzaji_kotak", None)
                st.session_state.pop("laporan_barzaji_kotak_gagal", None)
                if kategori_kotak == "Kotak Amal":
                    try:
                        st.session_state["laporan_barzaji_kotak"] = buat_laporan_bulanan_barzaji(sh, tanggal)
                    except Exception:
                        st.session_state["laporan_barzaji_kotak_gagal"] = True

                st.cache_data.clear()
                tampilkan_status_notifikasi_kas(*status_notifikasi)
            else:
                st.error(f"Gagal koneksi ke Sheet: {info}")
        except Exception as e:
            st.error(f"Error menyimpan: {str(e)}")

    with tempat_draf:
        if st.session_state.get("laporan_barzaji_kotak"):
            tampilkan_laporan_barzaji(st.session_state["laporan_barzaji_kotak"])
        elif st.session_state.get("laporan_barzaji_kotak_gagal"):
            st.warning("Kas sudah tersimpan. Coba buat ulang laporan WhatsApp dari menu Laporan Kas.")

elif menu == "🏫 Kas Madrasah":
    st.subheader("🏫 Kas Madrasah")
    st.caption("Input khusus kas madrasah: kotak amal Senenan, donatur madrasah, dan pengeluaran madrasah.")

    with st.form("form_kas_madrasah_v19_2"):
        c1, c2 = st.columns(2)
        tanggal = c1.date_input("Tanggal", date.today(), key="tgl_kas_madrasah")
        jenis = c2.selectbox("Jenis Transaksi", ["Pemasukan", "Pengeluaran"], key="jenis_kas_madrasah")
        jumlah = input_rupiah("Jumlah", key="jumlah_kas_madrasah")
        keterangan = st.text_input("Keterangan", value="Kotak Amal Senenan" if jenis == "Pemasukan" else "Pengeluaran Madrasah")
        petugas = st.text_input("Petugas", value="Aceng Abdul Roup", key="petugas_kas_madrasah")
        simpan = st.form_submit_button("💾 Simpan Kas Madrasah")

    if simpan:
        if jumlah is None:
            st.error("Isi jumlah dengan angka rupiah, misalnya 100.000.")
            st.stop()
        masuk = jumlah if jenis == "Pemasukan" else 0
        keluar = jumlah if jenis == "Pengeluaran" else 0
        ok, info = simpan_kas_sheet_terpisah("Kas Madrasah", tanggal, keterangan, masuk, keluar, petugas)
        if ok:
            st.success(info)
            kirim_telegram(f"🏫 KAS MADRASAH\n\nJenis: {jenis}\nTanggal: {tanggal}\nJumlah: {rupiah(jumlah)}\nPetugas: {petugas}\nKeterangan: {keterangan}")
            st.cache_data.clear()
            st.rerun()
        else:
            st.error(f"Gagal menyimpan: {info}")

    st.divider()
    st.markdown("### 📊 Ringkasan Kas Madrasah")
    kas_madrasah_df = load_kas_sheet_terpisah("Kas Madrasah")
    masuk, keluar, saldo_m = hitung_kas_terpisah(kas_madrasah_df)
    c1, c2, c3 = st.columns(3)
    c1.metric("Total Masuk", rupiah(masuk))
    c2.metric("Total Keluar", rupiah(keluar))
    c3.metric("Saldo", rupiah(saldo_m))
    if kas_madrasah_df.empty:
        st.info("Belum ada data kas madrasah.")
    else:
        tampil = kas_madrasah_df.copy()
        tampil["Masuk"] = tampil["Masuk"].apply(rupiah)
        tampil["Keluar"] = tampil["Keluar"].apply(rupiah)
        st.dataframe(tampil.tail(50), use_container_width=True)

elif menu == "🎉 Kas Rajaban":
    st.subheader("🎉 Iuran PHBI")
    st.caption("Input khusus iuran Rajaban, donasi Rajaban, dan pengeluaran acara PHBI Rajaban.")

    with st.form("form_kas_rajaban_v19_2"):
        c1, c2 = st.columns(2)
        tanggal = c1.date_input("Tanggal", date.today(), key="tgl_kas_rajaban")
        jenis = c2.selectbox("Jenis Transaksi", ["Pemasukan", "Pengeluaran"], key="jenis_kas_rajaban")
        jumlah = input_rupiah("Jumlah", key="jumlah_kas_rajaban")
        keterangan = st.text_input("Keterangan", value="Iuran PHBI Rajaban" if jenis == "Pemasukan" else "Pengeluaran PHBI Rajaban")
        petugas = st.text_input("Petugas", value="Aceng Abdul Roup", key="petugas_kas_rajaban")
        simpan = st.form_submit_button("💾 Simpan Iuran PHBI")

    if simpan:
        if jumlah is None:
            st.error("Isi jumlah dengan angka rupiah, misalnya 100.000.")
            st.stop()
        masuk = jumlah if jenis == "Pemasukan" else 0
        keluar = jumlah if jenis == "Pengeluaran" else 0
        ok, info = simpan_kas_sheet_terpisah("Kas Rajaban", tanggal, keterangan, masuk, keluar, petugas)
        if ok:
            st.success(info)
            kirim_telegram(f"🎉 KAS RAJABAN / PHBI\n\nJenis: {jenis}\nTanggal: {tanggal}\nJumlah: {rupiah(jumlah)}\nPetugas: {petugas}\nKeterangan: {keterangan}")
            st.cache_data.clear()
            st.rerun()
        else:
            st.error(f"Gagal menyimpan: {info}")

    st.divider()
    st.markdown("### 📊 Ringkasan Iuran PHBI")
    kas_rajaban_df = load_kas_sheet_terpisah("Kas Rajaban")
    masuk, keluar, saldo_r = hitung_kas_terpisah(kas_rajaban_df)
    c1, c2, c3 = st.columns(3)
    c1.metric("Total Masuk", rupiah(masuk))
    c2.metric("Total Keluar", rupiah(keluar))
    c3.metric("Saldo", rupiah(saldo_r))
    if kas_rajaban_df.empty:
        st.info("Belum ada data kas Rajaban.")
    else:
        tampil = kas_rajaban_df.copy()
        tampil["Masuk"] = tampil["Masuk"].apply(rupiah)
        tampil["Keluar"] = tampil["Keluar"].apply(rupiah)
        st.dataframe(tampil.tail(50), use_container_width=True)

elif menu == "📊 Laporan Kas":
    st.subheader("📊 Laporan Kas Masjid")
    if kas_df.empty:
        st.info("Belum ada data kas.")
    else:
        kas_df["Tanggal"] = pd.to_datetime(kas_df["Tanggal"], errors="coerce")
        daftar_bulan = sorted(kas_df["Tanggal"].dropna().dt.strftime("%Y-%m").unique(), reverse=True)
        bulan = st.selectbox("Pilih Bulan", daftar_bulan)
        if bulan is None:
            st.warning("Belum ada transaksi dengan tanggal yang valid.")
            st.stop()

        try:
            ringkasan_telegram = ringkasan_notifikasi_kas(kas_df, pd.Timestamp(bulan))
        except ValueError as e:
            st.warning(f"Ringkasan Telegram belum bisa dibuat. {e}")
        else:
            pesan_telegram = f"🕌 APP MASJID JAMI AL-FALAH\n\n{ringkasan_telegram}"
            with st.expander("Lihat ringkasan Telegram"):
                st.text(pesan_telegram)
            if st.button("📤 Kirim Ringkasan Bulanan ke Telegram Admin"):
                if kirim_laporan_telegram(pesan_telegram):
                    st.success("Ringkasan terkirim ke Telegram admin.")
                else:
                    st.error("Pengiriman ringkasan ke Telegram admin belum lengkap.")

        laporan = kas_df[kas_df["Tanggal"].dt.strftime("%Y-%m") == bulan]
        pemasukan_bulan = laporan[laporan["Jenis"] == "Pemasukan"]["Jumlah"].sum()
        pengeluaran_bulan = laporan[laporan["Jenis"] == "Pengeluaran"]["Jumlah"].sum()
        saldo_bulan = pemasukan_bulan - pengeluaran_bulan
        c1, c2, c3 = st.columns(3)
        c1.metric("Pemasukan Bulan Ini", rupiah(pemasukan_bulan))
        c2.metric("Pengeluaran Bulan Ini", rupiah(pengeluaran_bulan))
        c3.metric("Saldo Bulan Ini", rupiah(saldo_bulan))
        tampil = laporan.copy()
        tampil["Jumlah"] = tampil["Jumlah"].apply(rupiah)
        st.dataframe(tampil, use_container_width=True)
        csv = laporan.to_csv(index=False).encode("utf-8")
        st.download_button("⬇️ Download Laporan CSV", csv, f"laporan_kas_{bulan}.csv", "text/csv")

        st.divider()
        if st.button("Siapkan laporan WhatsApp bulanan"):
            sh, _ = koneksi_google_sheet_write()
            try:
                if sh is None:
                    raise RuntimeError("Google Sheet belum tersedia.")
                st.session_state["laporan_barzaji_manual"] = (bulan, buat_laporan_bulanan_barzaji(sh, pd.Timestamp(bulan)))
            except Exception:
                st.session_state.pop("laporan_barzaji_manual", None)
                st.error("Laporan WhatsApp belum bisa dibuat dari Google Sheet.")
        bulan_draf, teks_draf = st.session_state.get("laporan_barzaji_manual", (None, None))
        if bulan_draf == bulan:
            tampilkan_laporan_barzaji(teks_draf)


elif menu == "👥 Data Jamaah":
    st.subheader("👥 Data Jamaah AL-FALAH")
    jamaah_df = load_jamaah()

    j1, j2, j3, j4 = st.columns(4)
    j1.metric("Total Data", len(jamaah_df))
    j2.metric("Laki-laki", len(jamaah_df[jamaah_df["JenisKelamin"] == "Laki-laki"]))
    j3.metric("Perempuan", len(jamaah_df[jamaah_df["JenisKelamin"] == "Perempuan"]))
    j4.metric("Khusus", len(jamaah_df[jamaah_df["Aktif"] == "Khusus"]))

    st.warning("Nomor WhatsApp jamaah hanya tampil di mode Admin. Jangan sebarkan data ini ke halaman publik.")
    st.dataframe(jamaah_df, use_container_width=True)

    st.divider()
    st.markdown("### ➕ Tambah Jamaah")
    with st.form("form_tambah_jamaah_v13"):
        c1, c2 = st.columns(2)
        nama = c1.text_input("Nama Jamaah")
        jk = c2.selectbox("Jenis Kelamin", ["Laki-laki", "Perempuan"])
        nowa = st.text_input("Nomor WhatsApp", placeholder="contoh: 0858xxxx atau 62858xxxx")
        aktif = st.selectbox("Status", ["Ya", "Khusus", "Tidak Aktif"])
        catatan = st.text_input("Catatan", value="-")
        simpan_jamaah = st.form_submit_button("💾 Simpan Jamaah")

    if simpan_jamaah:
        if not nama.strip() or not nowa.strip():
            st.error("Nama dan nomor WhatsApp wajib diisi.")
        else:
            ok, info = simpan_jamaah_google(nama.strip(), jk, nowa.strip(), aktif, catatan.strip())
            if ok:
                st.success(info)
                st.cache_data.clear()
                st.rerun()
            else:
                st.error(f"Gagal menyimpan jamaah ke Google Sheet: {info}")

elif menu == "📲 WA Jamaah":
    st.subheader("📲 Share WhatsApp Jamaah")
    jamaah_df = load_jamaah()

    jenis_info = st.selectbox("Pilih Pengumuman", ["Pengajian Salasaan", "Pengajian Senenan Ibu-Ibu", "Pengajian Malam Rebo", "Syahriahan Sholawat"])

    if jenis_info == "Pengajian Salasaan":
        pesan = pesan_salasaan()
        target = jamaah_df[(jamaah_df["JenisKelamin"] == "Laki-laki") & (jamaah_df["Aktif"] == "Ya")].copy()
        target_label = "Jamaah laki-laki aktif"

    elif jenis_info == "Pengajian Senenan Ibu-Ibu":
        tgl_senin = tanggal_berikutnya(0)
        pengisi_default = get_setting_pengajian("Pengajian Senenan Ibu-Ibu", "PengisiManual", pengajian_senin[index_rotasi_senin(tgl_senin)])
        pengisi = st.text_input("Pengisi", value=pengisi_default)
        pesan = pesan_senenan(pengisi)
        target = jamaah_df[(jamaah_df["JenisKelamin"] == "Perempuan") & (jamaah_df["Aktif"] == "Ya")].copy()
        target_label = "Jamaah perempuan aktif"

    elif jenis_info == "Pengajian Malam Rebo":
        tgl_selasa = tanggal_berikutnya(1)
        pengisi_default = get_setting_pengajian("Pengajian Malam Rebo", "PengisiManual", pengajian_malam_rabu[index_rotasi_rabu(tgl_selasa)])
        pengisi = st.text_input("Pengisi", value=pengisi_default)
        pesan = pesan_malam_rabu(pengisi)
        target = jamaah_df[(jamaah_df["JenisKelamin"] == "Laki-laki") & (jamaah_df["Aktif"] == "Ya")].copy()
        if "aang deden" in str(pengisi).lower():
            khusus = jamaah_df[jamaah_df["Nama"].str.lower().str.contains("aang deden", na=False)].copy()
            target = pd.concat([target, khusus], ignore_index=True).drop_duplicates(subset=["NoWA"])
        target_label = "Jamaah laki-laki aktif"

    else:
        pesan = pesan_syahriahan()
        target = jamaah_df[jamaah_df["Aktif"].isin(["Ya", "Khusus"])].copy()
        target_label = "Semua jamaah aktif"

    st.info(f"Target: {target_label} | Jumlah: {len(target)} penerima")
    st.text_area("Isi pesan siap kirim", value=pesan, height=270)

    ringkasan = f"""🕌 AL-FALAH DIGITAL V20

Pengumuman disiapkan:
{jenis_info}

Target: {target_label}
Jumlah penerima: {len(target)}

Pesan sudah tersedia di menu WA Jamaah."""
    if st.button("🔔 Kirim Ringkasan ke Telegram Admin"):
        if kirim_telegram(ringkasan):
            st.success("Ringkasan terkirim ke Telegram admin.")
        else:
            st.warning("Telegram belum terkirim. Cek TELEGRAM_BOT_TOKEN di Secrets.")

    st.markdown("### Daftar Target")
    st.dataframe(target[["Nama", "JenisKelamin", "NoWA", "Aktif"]], use_container_width=True)

    st.markdown("### Riwayat Log WA")
    log_df = baca_log_wa()
    if log_df.empty:
        st.info("Log WA masih kosong atau belum bisa dibaca.")
    else:
        st.dataframe(log_df.tail(30), use_container_width=True)

    st.markdown("### Bagikan secara manual")
    for _, row in target.iterrows():
        st.link_button(f"📱 Manual ke {row['Nama']}", wa_nomor_link(row["NoWA"], pesan), use_container_width=True)

    st.markdown("### Grup AL-BARZAJI")
    st.markdown(f"[👥 Buka Grup AL-BARZAJI]({GRUP_AL_BARZAJI})")

elif menu == "⚙️ Pengaturan Pengajian":
    tab_pengajian, tab_salat = st.tabs(["Pengajian", "Jadwal Salat & WIS"])
    with tab_pengajian:
        st.subheader("⚙️ Pengaturan Pengajian")
        st.caption("Ganti pengisi pengajian dari dashboard tanpa membuka GitHub. Kosongkan Pengisi Manual untuk memakai rotasi otomatis.")

        df_set = load_setting_pengajian().copy()
        edited = st.data_editor(
            df_set,
            num_rows="fixed",
            use_container_width=True,
            hide_index=True,
            column_config={
                "Kegiatan": st.column_config.TextColumn("Kegiatan", disabled=True),
                "PengisiManual": st.column_config.TextColumn("Pengisi Manual / Pengganti"),
                "Tempat": st.column_config.TextColumn("Tempat"),
                "Jam": st.column_config.TextColumn("Jam"),
                "Catatan": st.column_config.TextColumn("Catatan"),
            },
        )

        if st.button("💾 Simpan Pengaturan Pengajian", use_container_width=True):
            ok, info = simpan_setting_pengajian_google(pd.DataFrame(edited))
            if ok:
                st.success(info)
                st.cache_data.clear()
                st.rerun()
            else:
                st.error(f"Gagal menyimpan pengaturan: {info}")

        st.info("Catatan: Pengajian Salasaan tidak mencantumkan nama ustadz di pesan WA. Syahriahan tetap manual.")
    with tab_salat:
        tampilkan_pengaturan_salat(koneksi_google_sheet_write)

elif menu == "👥 Pengurus DKM":
    halaman_struktur_dkm(koneksi_google_sheet_write, admin=mode == "🔐 Admin")

elif menu == "📅 Jadwal Pengajian":
    st.subheader("📅 Jadwal Pengajian Lengkap")
    df_jadwal = pd.DataFrame([
        ["Pengajian Salasaan", "Senin Malam Selasa", "Ba'da Isya", "Tanpa nama pengisi di pesan"],
        ["Pengajian Malam Rebo", "Selasa Malam Rabu", "19:30 - 21:30 WIB", "Ihin → Nanang → Jujun → Aang Deden / bisa diganti manual"],
        ["Pengajian Senenan Ibu-Ibu", "Senin Pagi", "07:30 - 09:00 WIB", "Nanang → Aang Deden → Ihin → Ihin / bisa diganti manual"],
        ["Syahriahan Sholawat", "Manual", "20:00 - selesai", "Dikirim manual dari menu Pengumuman / Share WhatsApp"]
    ], columns=["Kegiatan", "Hari", "Waktu", "Keterangan"])
    st.dataframe(df_jadwal, use_container_width=True)

elif menu == "📢 Pengumuman" and mode != "🔐 Admin":
    st.subheader("📢 Pengumuman")
    if pengumuman_aktif_df.empty:
        st.info("Belum ada pengumuman aktif.")
    else:
        for item in pengumuman_aktif_df.iloc[::-1].itertuples(index=False):
            with st.expander(str(item.Judul)):
                st.caption(str(item.Tanggal))
                st.text(str(item.Isi))

elif menu == "📢 Pengumuman":
    st.subheader("📢 Buat Pengumuman")
    st.caption("V18: pengumuman otomatis hilang dari dashboard setelah masa aktif habis. Arsip tetap tersimpan.")

    with st.form("form_pengumuman"):
        judul = st.text_input("Judul Pengumuman")
        isi = st.text_area("Isi Pengumuman")
        masa_label = st.selectbox(
            "Masa Tampil di Dashboard",
            ["1 Hari / 24 Jam", "3 Hari", "7 Hari", "30 Hari", "Permanen"],
            index=0
        )
        simpan = st.form_submit_button("💾 Simpan Pengumuman")

    if simpan:
        if not judul.strip() or not isi.strip():
            st.error("Judul dan isi pengumuman wajib diisi.")
        else:
            masa_map = {
                "1 Hari / 24 Jam": 24,
                "3 Hari": 72,
                "7 Hari": 168,
                "30 Hari": 720,
                "Permanen": 0,
            }
            try:
                simpan_pengumuman(
                    waktu_wib().strftime("%Y-%m-%d %H:%M:%S"),
                    judul.strip(), isi.strip(), masa_map[masa_label],
                )
            except Exception:
                st.error("Pengumuman belum tersimpan di Google Sheets. Coba simpan lagi setelah koneksi tersedia.")
            else:
                pengumuman_df = load_pengumuman()
                st.success("Pengumuman tersimpan dan tampil di Papan Pengumuman pada dashboard.")

    pengumuman_aktif_df = filter_pengumuman_aktif(pengumuman_df)

    st.markdown("### ✅ Pengumuman Aktif di Dashboard")
    if pengumuman_aktif_df.empty:
        st.info("Belum ada pengumuman aktif.")
    else:
        st.dataframe(pengumuman_aktif_df.tail(10), use_container_width=True)

    st.markdown("### 🗂️ Arsip Semua Pengumuman")
    if pengumuman_df.empty:
        st.info("Belum ada arsip pengumuman.")
    else:
        st.dataframe(pengumuman_df.tail(50), use_container_width=True)

elif menu == "📲 Share WhatsApp":
    st.subheader("📲 Share WhatsApp")

    if mode != "🔐 Admin":
        st.info("Menu ini untuk membagikan informasi masjid secara manual.")
        teks = st.text_area("Teks yang akan dibagikan", value=f"""Assalamu'alaikum Warahmatullahi Wabarakatuh

Pengumuman Masjid Jami Al-Falah
Kp. Caringin

Informasi jadwal dan pengumuman terbaru:
{LINK_APP}

Grup Jamaah AL-BARZAJI:
{GRUP_AL_BARZAJI}

Jazakumullahu khairan.""", height=220)
        st.markdown(f"[📤 Bagikan ke WhatsApp]({wa_link(teks)})")
        st.code(teks)
    else:
        st.caption("Siapkan pesan lalu pilih penerimanya sendiri di WhatsApp.")

        jenis_broadcast = st.selectbox(
            "Jenis Pesan",
            ["Pengumuman Terakhir", "Pesan Custom", "Pengajian Salasaan", "Pengajian Senenan Ibu-Ibu", "Pengajian Malam Rebo", "Syahriahan Sholawat"]
        )

        judul_pesan = "Pengumuman Masjid Jami Al-Falah"
        isi_default = ""

        if jenis_broadcast == "Pengumuman Terakhir":
            pengumuman_aktif_df = filter_pengumuman_aktif(pengumuman_df)
            if pengumuman_aktif_df.empty:
                st.warning("Belum ada pengumuman aktif. Buat dulu di menu 📢 Pengumuman atau gunakan Pesan Custom.")
                isi_default = ""
            else:
                terakhir = pengumuman_aktif_df.tail(1).iloc[0]
                judul_pesan = str(terakhir.get("Judul", "Pengumuman Masjid Jami Al-Falah"))
                isi_peng = str(terakhir.get("Isi", ""))
                isi_default = f"""Assalamu'alaikum Warahmatullahi Wabarakatuh.

{judul_pesan}

{isi_peng}

🌐 Aplikasi AL-FALAH Digital:
{LINK_APP}

Jazakumullahu khairan.

🕌 DKM Masjid Jami AL-FALAH"""

        elif jenis_broadcast == "Pesan Custom":
            judul_pesan = st.text_input("Judul Pesan", value="Pengumuman Masjid Jami AL-FALAH")
            isi_default = f"""Assalamu'alaikum Warahmatullahi Wabarakatuh.

{judul_pesan}

Silakan isi pengumuman di sini.

🌐 Aplikasi AL-FALAH Digital:
{LINK_APP}

Jazakumullahu khairan.

🕌 DKM Masjid Jami AL-FALAH"""

        elif jenis_broadcast == "Pengajian Salasaan":
            judul_pesan = "Pengajian Salasaan"
            isi_default = pesan_salasaan()

        elif jenis_broadcast == "Pengajian Senenan Ibu-Ibu":
            tgl_senin = tanggal_berikutnya(0)
            pengisi_default = get_setting_pengajian("Pengajian Senenan Ibu-Ibu", "PengisiManual", pengajian_senin[index_rotasi_senin(tgl_senin)])
            pengisi = st.text_input("Pengisi", value=pengisi_default)
            judul_pesan = "Pengajian Senenan Ibu-Ibu"
            isi_default = pesan_senenan(pengisi)

        elif jenis_broadcast == "Pengajian Malam Rebo":
            tgl_selasa = tanggal_berikutnya(1)
            pengisi_default = get_setting_pengajian("Pengajian Malam Rebo", "PengisiManual", pengajian_malam_rabu[index_rotasi_rabu(tgl_selasa)])
            pengisi = st.text_input("Pengisi", value=pengisi_default)
            judul_pesan = "Pengajian Malam Rebo"
            isi_default = pesan_malam_rabu(pengisi)

        else:
            judul_pesan = "Syahriahan Sholawat"
            isi_default = pesan_syahriahan()

        st.markdown("### ✍️ Preview dan Edit Pesan")
        pesan_final = st.text_area("Pesan yang akan dikirim", value=isi_default, height=320)

        st.link_button("📤 Bagikan ke WhatsApp", wa_link(pesan_final), disabled=not pesan_final.strip())
        st.link_button("Buka Grup Al-Barzaji", GRUP_AL_BARZAJI)

        with st.expander("Riwayat Log WA"):
            log_df = baca_log_wa()
            if log_df.empty:
                st.info("Belum ada riwayat Log WA.")
            else:
                st.dataframe(log_df.tail(50), use_container_width=True)
