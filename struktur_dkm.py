from html import escape
from threading import Lock

import pandas as pd
import streamlit as st
from gspread.exceptions import WorksheetNotFound


SHEET_DKM = "Struktur DKM"
KOLOM_DKM = ("Tingkat", "Jabatan", "Nama")
TINGKAT_DKM = ("Pelindung, Pembina & Penasihat", "Ketua DKM", "Pengurus Inti", "Bidang")
STRUKTUR_AWAL = (
    (
        ("Pelindung", ("Dadan Haris (Kepala Desa Sukasari)",)),
        ("Pembina", ("Aah HJ Encep Bahrul Ulum",)),
        ("Penasihat", ("Pih Uce",)),
    ),
    (("Ketua DKM", ("Rd. Aang Deden Kasyful Anwar",)),),
    (
        ("Wakil Ketua", ("Iden Tajuni",)),
        ("Sekretaris", ("Ustadz Ihin",)),
        ("Bendahara", ("Aceng Abdul Roup",)),
    ),
    (
        ("Bidang Pendidikan dan Pengajian", ("Usep", "Bim-Bim", "Dede Adol", "M. Oleh")),
        ("Bidang Humas dan Informasi", ("Wa Hamid", "Ahmad Fauzi", "Ruslan Abdul Gani", "Yudi")),
        ("Bidang Sosial dan Kemanusiaan", ("Wa Adu", "M. Ajang", "M. Ece", "Abda", "M. Iman", "Ceng Sasa")),
        ("Bidang Sarana dan Prasarana", ("Agus Sobur", "Dede Eon", "Jiun", "Dede Ro’i", "Andri", "Empay")),
        ("Bidang Kebersihan", ("Baba", "Ujang", "Endat")),
        ("Bidang Ibadah dan Dakwah", ("Aang Deden", "Ustadz Ihin", "Ustadz Nanang", "Ustadz Jujun", "Pih Uce")),
        ("Bidang Keamanan", ("Ace Pu’ad", "Nyanyang (Gonyol)", "M. Emon")),
    ),
)
BARIS_AWAL = tuple(
    (tingkat, jabatan, nama)
    for tingkat, kelompok in zip(TINGKAT_DKM, STRUKTUR_AWAL)
    for jabatan, anggota in kelompok
    for nama in anggota
)


def baca_struktur_dkm(sh):
    try:
        ws = sh.worksheet(SHEET_DKM)
    except WorksheetNotFound:
        return None, ()
    isi = ws.get_values("A:C")
    if not isi:
        return ws, ()
    if tuple(isi[0]) != KOLOM_DKM:
        raise ValueError("Kolom sheet Struktur DKM harus berurutan Tingkat, Jabatan, dan Nama.")
    baris = tuple(tuple(row + [""] * (len(KOLOM_DKM) - len(row))) for row in isi[1:])
    return ws, baris


def validasi_struktur_dkm(data):
    hasil = []
    terdaftar = set()
    for urutan, row in enumerate(data.fillna("").itertuples(index=False, name=None), start=1):
        tingkat, jabatan, nama = (str(nilai).strip() for nilai in row)
        if not any((tingkat, jabatan, nama)):
            continue
        if tingkat not in TINGKAT_DKM or not jabatan or not nama:
            raise ValueError(f"Lengkapi Tingkat, Jabatan, dan Nama di baris {urutan}.")
        identitas = (tingkat, jabatan.casefold(), nama.casefold())
        if identitas in terdaftar:
            raise ValueError(f"Baris {urutan} mengulang nama pada jabatan yang sama.")
        terdaftar.add(identitas)
        hasil.append((tingkat, jabatan, nama))
    if not hasil:
        raise ValueError("Masukkan setidaknya satu nama pengurus.")
    return hasil


@st.cache_resource
def kunci_struktur_dkm():
    return Lock()


def simpan_struktur_dkm(sh, baris_baru, sebelumnya):
    with kunci_struktur_dkm():
        ws, tersimpan = baca_struktur_dkm(sh)
        if tersimpan != sebelumnya:
            raise ValueError("Struktur sudah diperbarui di sesi lain. Tutup editor dan buka kembali sebelum menyimpan.")
        if ws is None:
            ws = sh.add_worksheet(title=SHEET_DKM, rows=max(100, len(baris_baru) + 1), cols=3)
        isi = [list(KOLOM_DKM), *map(list, baris_baru)]
        isi += [["", "", ""] for _ in range(len(tersimpan) - len(baris_baru))]
        if len(isi) > ws.row_count:
            ws.add_rows(len(isi) - ws.row_count)
        ws.update(isi, range_name=f"A1:C{len(isi)}", raw=True)


@st.cache_data(ttl=45, show_spinner=False)
def muat_bagan_dkm(_koneksi_google):
    try:
        sh, _ = _koneksi_google()
        if sh is None:
            raise RuntimeError("Google Sheet belum terhubung.")
        _, tersimpan = baca_struktur_dkm(sh)
        baris = validasi_struktur_dkm(pd.DataFrame(tersimpan, columns=KOLOM_DKM)) if tersimpan else BARIS_AWAL
        return baris, True
    except Exception:
        return BARIS_AWAL, False


def halaman_struktur_dkm(koneksi_google, admin):
    if st.session_state.pop("struktur_dkm_tersimpan", False):
        st.success("Struktur DKM tersimpan dan sudah tampil di menu Jamaah.")

    edit = admin and st.toggle("Edit struktur organisasi", key="edit_struktur_dkm")
    if edit:
        try:
            sh, _ = koneksi_google()
            if sh is None:
                raise RuntimeError("Google Sheet belum terhubung.")
            if "struktur_dkm_sebelumnya" not in st.session_state:
                _, tersimpan = baca_struktur_dkm(sh)
                st.session_state["struktur_dkm_sebelumnya"] = tersimpan
        except Exception:
            st.error("Struktur DKM belum bisa dibuka untuk diedit dari Google Sheets.")
        else:
            sebelumnya = st.session_state["struktur_dkm_sebelumnya"]
            versi = st.session_state.get("struktur_dkm_versi", 0)
            st.caption("Satu baris untuk satu nama. Tambahkan atau hapus baris, lalu klik Simpan struktur.")
            with st.form("form_struktur_dkm"):
                draf = st.data_editor(
                    pd.DataFrame(sebelumnya or BARIS_AWAL, columns=KOLOM_DKM),
                    key=f"tabel_struktur_dkm_{versi}", num_rows="dynamic", hide_index=True,
                    height=380, width="stretch",
                    column_config={
                        "Tingkat": st.column_config.SelectboxColumn(options=list(TINGKAT_DKM), required=True),
                        "Jabatan": st.column_config.TextColumn(required=True),
                        "Nama": st.column_config.TextColumn(required=True),
                    },
                )
                simpan = st.form_submit_button("Simpan struktur", type="primary")
            if simpan:
                try:
                    simpan_struktur_dkm(sh, validasi_struktur_dkm(draf), sebelumnya)
                except ValueError as e:
                    st.error(str(e))
                except Exception:
                    st.error("Google Sheets belum dapat menyimpan perubahan. Draf masih tersedia di editor.")
                else:
                    muat_bagan_dkm.clear()
                    st.session_state.pop("struktur_dkm_sebelumnya", None)
                    st.session_state["struktur_dkm_versi"] = versi + 1
                    st.session_state["struktur_dkm_tersimpan"] = True
                    st.rerun()
    else:
        st.session_state.pop("struktur_dkm_sebelumnya", None)

    baris, data_tersedia = muat_bagan_dkm(koneksi_google)
    if not data_tersedia:
        st.info("Google Sheets belum dapat dibaca. Bagan menampilkan susunan awal.")
    tampilkan_bagan_dkm(baris)


def tampilkan_bagan_dkm(baris):
    tingkat_jabatan = {tingkat: {} for tingkat in TINGKAT_DKM}
    for tingkat, jabatan, nama in baris:
        tingkat_jabatan[tingkat].setdefault(jabatan, []).append(nama)

    kelompok = []
    for tingkat, kelas in zip(TINGKAT_DKM, ("pembina", "ketua", "inti", "bidang")):
        kartu = []
        for jabatan, nama_pengurus in tingkat_jabatan[tingkat].items():
            nama_nama = "".join(f"<li>{escape(nama)}</li>" for nama in nama_pengurus)
            kartu.append(f'<article class="dkm-kartu"><h3>{escape(jabatan)}</h3><ul>{nama_nama}</ul></article>')
        if kartu:
            kelompok.append(f'<section class="dkm-tingkat dkm-{kelas}" style="--jumlah:{len(kartu)}" aria-label="{escape(tingkat)}">{"".join(kartu)}</section>')

    st.markdown(f"""
<section class="dkm-bagan" aria-labelledby="judul-dkm">
<header><h2 id="judul-dkm">Struktur Organisasi DKM Masjid Jami Al-Falah</h2>
<p>Kp. Caringin RT 005 RW 005, Desa Sukasari, Kecamatan Karangtengah, Kabupaten Cianjur, Jawa Barat</p></header>
<div class="dkm-hierarki">{"".join(kelompok)}</div>
</section>
<style>
.dkm-bagan {{ container-type:inline-size; color:#16362b; background:linear-gradient(145deg,#fffefa,#f7efdc);
    border:1px solid #c5a45b; border-radius:18px; padding:clamp(.95rem,2.5vw,2rem); }}
.dkm-bagan header {{ text-align:center; border-bottom:1px solid #c0a47285; padding:.15rem 0 1rem; margin-bottom:1.2rem; }}
.dkm-bagan header h2 {{ font:700 clamp(1.35rem,2.8vw,2.55rem)/1.12 Georgia,serif; padding:0; margin:0; color:#123c2b; }}
.dkm-bagan header p {{ margin:.5rem auto 0; max-width:64ch; color:#3c4e43; font-size:.88rem; }}
.dkm-hierarki {{ --garis:#4b715a; max-width:1250px; margin:auto; }}
.dkm-tingkat {{ position:relative; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); gap:.7rem;
    width:min(92%,59rem); margin-inline:auto; text-align:center; }}
.dkm-tingkat + .dkm-tingkat {{ margin-top:1.75rem; }}
.dkm-tingkat + .dkm-tingkat::before {{ position:absolute; content:""; width:2px; height:1.75rem; background:var(--garis); left:50%; bottom:100%; }}
.dkm-ketua {{ width:min(100%,26rem); }}
.dkm-kartu {{ position:relative; min-width:0; color:#fffefa; background:linear-gradient(125deg,#133d2d,#19563d);
    border:1px solid #c1a052; border-radius:11px; padding:.72rem .6rem; overflow-wrap:anywhere; }}
.dkm-inti .dkm-kartu {{ background:linear-gradient(125deg,#1c6246,#257954); }}
.dkm-kartu h3 {{ color:#f2d686; font-size:1rem; line-height:1.22; padding:0; margin:0 0 .24rem; }}
.dkm-kartu ul {{ padding:0; margin:0; list-style:none; font-size:.92rem; line-height:1.35; }}
.dkm-kartu li + li {{ margin-top:.28rem; }}
.dkm-tingkat:not(.dkm-bidang) .dkm-kartu {{ display:grid; align-content:center; text-align:center; }}
.dkm-tingkat:not(.dkm-bidang) .dkm-kartu :is(h3, ul, li) {{
    padding-inline:0; margin-inline:0; text-indent:0; text-align:center;
}}
.dkm-tingkat:not(.dkm-bidang) .dkm-kartu :is(ul, li) {{ list-style:none; }}
.dkm-inti .dkm-kartu::before, .dkm-bidang .dkm-kartu::before {{ position:absolute; content:""; background:var(--garis);
    height:.7rem; width:2px; left:50%; bottom:100%; }}
.dkm-inti::after, .dkm-bidang::after {{ position:absolute; content:""; height:2px; background:var(--garis);
    top:-.7rem; left:calc(50% / var(--jumlah)); right:calc(50% / var(--jumlah)); }}
.dkm-bidang {{ width:100%; grid-template-columns:repeat(auto-fit,minmax(min(100%,7.2rem),1fr)); text-align:left; }}
.dkm-bidang .dkm-kartu {{ background:#fffcf4; color:#173629; padding:0; }}
.dkm-bidang h3 {{ color:#fffefa; background:#154632; padding:.6rem .5rem; margin:0;
    min-height:3.9rem; display:flex; align-items:center; justify-content:center; text-align:center; }}
.dkm-bidang ul {{ margin:.65rem .5rem .7rem .6rem; padding-left:.6rem; border-left:1px solid #869581; }}
.dkm-bidang li {{ position:relative; padding-left:.55rem; }}
.dkm-bidang li::before {{ content:""; position:absolute; left:-.23rem; top:.43em; width:.38rem; height:.38rem;
    background:#588364; border:1px solid #d2ad54; border-radius:50%; }}
@container (max-width: 900px) {{
    .dkm-bidang::after, .dkm-bidang .dkm-kartu::before {{ display:none; }}
    .dkm-bidang {{ grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); }}
}}
@container (max-width: 520px) {{
    .dkm-tingkat {{ width:100%; }}
    .dkm-inti::after, .dkm-inti .dkm-kartu::before {{ display:none; }}
}}
</style>
""", unsafe_allow_html=True)
