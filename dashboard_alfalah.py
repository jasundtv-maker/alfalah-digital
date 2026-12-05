from base64 import b64encode
from functools import lru_cache
from html import escape
from pathlib import Path

import altair as alt
import pandas as pd
import streamlit as st


ROOT = Path(__file__).parent
IKON = {
    "masjid": '<path d="M5 21V10m14 11V10M3 21h18M8 21v-7h8v7m-8-7V9c0-3 4-4 4-7 0 3 4 4 4 7v5m-4 7v-4"/>',
    "buku": '<path d="M12 6c-2-2-5-2-9-2v15c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2v15M6 8h3m-3 4h3m6-4h3m-3 4h3"/>',
    "kalender": '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h2m3 0h2m3 0h1m-11 4h2m3 0h2"/>',
    "jadwal": '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 6 2 2 4-4"/>',
    "matahari": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
    "dhuha": '<circle cx="12" cy="9" r="4"/><path d="M12 1v2m-8 6H2m20 0h-2M5 3l2 2m10 0 2-2M4 18h16m-13 3h10"/>',
    "imsak": '<path d="M10 3a7 7 0 0 0 1 14 7 7 0 0 1-1-14zm5 6h1m4 5h1M3 21h18"/>',
    "fajar": '<path d="M4 17h16M7 17a5 5 0 0 1 10 0M12 4v3M5 9l2 2m10 0 2-2M3 21h18"/>',
    "terbit": '<path d="M3 17h18M7 17a5 5 0 0 1 10 0m-5-7V3m-3 3 3-3 3 3M4 10l2 2m12 0 2-2M5 21h14"/>',
    "senja": '<path d="M3 17h18M7 17a5 5 0 0 1 10 0m-5-14v7m-3-3 3 3 3-3M4 10l2 2m12 0 2-2M5 21h14"/>',
    "bulan": '<path d="M20 15a8 8 0 0 1-11-11 8.2 8.2 0 1 0 11 11zM17 4v5m-2.5-2.5h5"/>',
    "istiwa": '<circle cx="12" cy="7" r="3"/><path d="M3 20h18M12 12v8m-7-11h2m10 0h2M12 1v1m-7 2 1 1m12 0 1-1"/>',
    "ashar": '<path d="M3 20h18M6 20l5-5m3-1a4.5 4.5 0 1 1 6-6m-5-5V1m5 2 2-1m-1 12 2 1M8 8H5"/>',
    "jam": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "orang": '<circle cx="12" cy="8" r="3"/><path d="M4 21v-2c0-3 3.6-5 8-5s8 2 8 5v2"/>',
    "grup": '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 6a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v1"/>',
    "pengurus": '<circle cx="12" cy="7" r="3"/><path d="M5 21v-1a7 5 0 0 1 14 0v1M3 9a2 2 0 0 0 0 4m18-4a2 2 0 0 1 0 4M2 19v-2m20 2v-2"/>',
    "mihrab": '<path d="M4 22V11c0-4 5-5 8-9 3 4 8 5 8 9v11H4zm4 0V12c0-3 2-4 4-6 2 2 4 3 4 6v10"/>',
    "kunci": '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    "rumah": '<path d="m2 11 10-8 10 8M5 9v12h5v-7h4v7h5V9"/>',
    "kas": '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h1m10 0h1"/>',
    "kotak": '<path d="M5 8 7 4h10l2 4m-3 4h-8M4 8h16v12H4z"/>',
    "grafik": '<path d="M3 3v18h18M7 17v-4m4 4V9m4 8v-6m4 6V5"/>',
    "pesan": '<path d="M21 11a9 8 0 0 1-9 8c-1 0-2 0-3-.5L4 21l1.5-5A8 8 0 1 1 21 11zM8 10h8m-8 4h5"/>',
    "pengaturan": '<circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"/>',
    "pengumuman": '<path d="M3 10v4h5l11 4V6L8 10H3zm5 4 2 6H7l-2-6m16-4v4"/>',
    "bagikan": '<circle cx="6" cy="12" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="m8 11 8-5m-8 7 8 5"/>',
    "lentera": '<path d="M9 5V3h6v2m-7 2h8l2 3-2 9H8l-2-9 2-3zm1 14h6m-3-10v5m-2-2h4"/>',
    "keluar": '<path d="M12 3v9m5-7a8 8 0 1 1-10 0"/>',
}
MOTIF = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="none" stroke="#42cfe9" stroke-opacity=".34" stroke-width="1" d="m32 3 8 13 15 1-1 15 8 8-13 8-1 14-15-8-13 8-1-15-15-1 8-14-8-13 15-1zM0 0l16 16m48 48L48 48M0 64l16-16M64 0 48 16"/></svg>'
SILUET = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 95"><path fill="#041e1b" d="M0 95V80h32V50l5-7 5 7v45h15V72q12-14 24 0v23h19V60q38-48 76 0v35h19V76q12-16 24 0v19h19V43l5-9 5 9v52h20V64q12-18 25 0v31zm137-59V22h3v14z"/><path fill="#42cfe9" d="M141 11a6 6 0 1 0 4 8 5 5 0 0 1-4-8z"/></svg>'


def ikon_svg(nama, warna="currentColor"):
    return (f'<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" '
            f'stroke="{warna}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">{IKON[nama]}</svg>')


def uri_svg(svg):
    return "data:image/svg+xml;base64," + b64encode(svg.encode()).decode()


@lru_cache(maxsize=None)
def aset_svg(nama):
    return uri_svg((ROOT / "assets" / f"banking-{nama}.svg").read_text(encoding="utf-8"))


def aturan_ikon(pemilih, ikon):
    return "\n".join(f'{pemilih} [role="radiogroup"] > :nth-child({urutan}) label p::before {{background-image:url("{uri_svg(ikon_svg(nama, "#d9c38e"))}");}}'
                     for urutan, nama in enumerate(ikon, start=1))


def gaya_dasbor(admin=False):
    ikon_menu = ["rumah", "pengurus", "jadwal", "pengumuman", "bagikan"]
    if admin:
        ikon_menu[1:1] = ["kas", "kotak", "buku", "kalender", "grafik", "grup", "pesan", "pengaturan"]
    aturan = "\n".join((aturan_ikon(".st-key-menu-alfalah", ikon_menu),
                         aturan_ikon(".st-key-mode-alfalah", ["grup", "kunci"]),
                         aturan_ikon(".st-key-bagian-alfalah", ["kalender", "kas", "buku", "pengumuman"])))
    st.markdown(f'''<style>{(ROOT / "dashboard_alfalah.css").read_text(encoding="utf-8")}
    :root{{--motif-alfalah:url("{uri_svg(MOTIF)}");--siluet-alfalah:url("{uri_svg(SILUET)}");
    --gelombang-alfalah:url("{aset_svg('wave')}");--masjid-grafis:url("{aset_svg('mosque')}");--lentera-alfalah:url("{aset_svg('lantern')}");--mihrab-alfalah:url("{uri_svg(ikon_svg('mihrab', '#42cfe9'))}");
    --ikon-keluar:url("{uri_svg(ikon_svg('keluar', '#d9c38e'))}");--ikon-kontak:url("{uri_svg(ikon_svg('pesan', '#d9c38e'))}");}}{aturan}</style>''', unsafe_allow_html=True)


realtime = st.components.v2.component(
    "alfalah_realtime",
    html='<div class="waktu-dashboard"></div>',
    css=(ROOT / "dashboard_waktu.css").read_text(encoding="utf-8"),
    js=(ROOT / "dashboard_realtime.js").read_text(encoding="utf-8"),
)


def jam_dasbor(payload):
    realtime(key="jam-alfalah", data={"view": "clock", **payload, "clock": ikon_svg("jam"),
                                       "sun": ikon_svg("matahari")}, on_hari_berganti_change=lambda: None)


def panel_salat(payload):
    nama_ikon = {"Imsak": "imsak", "Subuh": "fajar", "Terbit": "terbit", "Dhuha": "dhuha",
                 "Istiwa": "istiwa", "Dzuhur": "matahari", "Ashar": "ashar", "Maghrib": "senja", "Isya": "bulan"}
    ikon = {nama: ikon_svg(ikon) for nama, ikon in nama_ikon.items()}
    realtime(key="salat-alfalah", data={"view": "prayer", **payload, "icons": ikon,
                                       "mosque": ikon_svg("masjid"), "clock": ikon_svg("jam")})


def kartu_saldo(nama, nominal, tema):
    st.markdown(f'''<article class="kartu-saldo kartu-{tema}" style="--ornamen-kartu:url('{aset_svg(tema)}')">
        <div class="dekorasi-bank" aria-hidden="true">
            <span class="chip-kartu"></span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
                <path d="M5 9q3 3 0 6m4-8q5 5 0 10m4-12q7 7 0 14m4-16q9 9 0 18"/>
            </svg>
        </div>
        <p>{escape(nama)}</p><strong>{escape(nominal)}</strong>
    </article>''', unsafe_allow_html=True)


def tampilkan_papan_pengumuman(data):
    with st.container(border=True, key="papan-pengumuman"):
        st.markdown(f'<div class="judul-panel-mini">{ikon_svg("pengumuman")} Papan Pengumuman</div>', unsafe_allow_html=True)
        if data.empty:
            st.caption("Belum ada pengumuman aktif.")
            return
        terbaru = data.iloc[-1]
        tanggal = pd.to_datetime(terbaru["Tanggal"], errors="coerce")
        tanggal_teks = f'<time>{ikon_svg("kalender")}{tanggal:%d/%m/%Y · %H:%M} WIB</time>' if pd.notna(tanggal) else ""
        st.markdown(f'<article class="pengumuman-utama">{tanggal_teks}<h3>{escape(str(terbaru["Judul"]))}</h3>'
                    f'<p>{escape(str(terbaru["Isi"]))}</p></article>', unsafe_allow_html=True)
        for item in data.iloc[:-1].iloc[::-1].itertuples(index=False):
            with st.expander(str(item.Judul)):
                st.text(str(item.Isi))


def data_tren_kas(df, tanggal, hari, rupiah):
    periode = pd.date_range(end=tanggal, periods=hari)
    jenis = df["Jenis"]
    tanggal_kas = pd.to_datetime(df["Tanggal"], errors="coerce").dt.normalize()
    perubahan = df["Jumlah"].where(jenis.eq("Pemasukan"), -df["Jumlah"])
    transaksi = jenis.isin(["Pemasukan", "Pengeluaran"])
    saldo_awal = perubahan[transaksi & (tanggal_kas < periode[0])].sum()
    masuk = df.loc[jenis.eq("Pemasukan"), "Jumlah"].groupby(tanggal_kas).sum().reindex(periode, fill_value=0)
    keluar = df.loc[jenis.eq("Pengeluaran"), "Jumlah"].groupby(tanggal_kas).sum().reindex(periode, fill_value=0)
    data = pd.DataFrame({"Tanggal": periode, "Saldo": (saldo_awal + (masuk - keluar).cumsum()).array,
                         "Pemasukan": masuk.array, "Pengeluaran": keluar.array})
    for kolom in ("Saldo", "Pemasukan", "Pengeluaran"):
        data[f"{kolom} Rupiah"] = data[kolom].map(rupiah)
    return data


def tampilkan_tren_kas(df, tanggal, rupiah):
    kiri, kanan = st.columns([3, 2], vertical_alignment="center")
    kiri.markdown(f'<div class="judul-panel-mini">{ikon_svg("grafik")} Tren Kas Masjid</div>', unsafe_allow_html=True)
    periode = kanan.selectbox("Periode grafik", ["7 hari", "30 hari", "1 tahun"], label_visibility="collapsed")
    if df.empty:
        st.info("Belum ada data kas masjid.")
        return
    data = data_tren_kas(df, tanggal, {"7 hari": 7, "30 hari": 30, "1 tahun": 365}[periode], rupiah)
    sumber = alt.Chart(data).encode(
        x=alt.X("Tanggal:T", title=None, axis=alt.Axis(format="%d/%m", tickCount=5, labelAngle=0)),
        y=alt.Y("Saldo:Q", title=None, scale=alt.Scale(zero=True), axis=alt.Axis(format="~s", tickCount=4)),
        tooltip=[alt.Tooltip("Tanggal:T", format="%d/%m/%Y", title="Tanggal"),
                 *[alt.Tooltip(f"{kolom} Rupiah:N", title=kolom) for kolom in ("Saldo", "Pemasukan", "Pengeluaran")]],
    )
    area = sumber.mark_area(interpolate="monotone", color=alt.Gradient(
        gradient="linear", x1=0, y1=1, x2=0, y2=0,
        stops=[alt.GradientStop(color="rgba(181,161,122,0.02)", offset=0),
        alt.GradientStop(color="rgba(181,161,122,0.20)", offset=1)]), clip=True).encode(y2=alt.datum(0))
    titik = alt.OverlayMarkDef(color="#d9c38e", filled=True, size=34) if len(data) <= 7 else False
    garis = sumber.mark_line(interpolate="monotone", color="#d9c38e", strokeWidth=2.5, point=titik)
    hover = sumber.mark_point(opacity=0, size=110)
    chart = (area + garis + hover).properties(height=112, background="transparent").configure_view(stroke=None)
    st.altair_chart(chart.configure_axis(gridColor="#9db0c425", labelColor="#9db0c4", labelFont="Poppins"), width="stretch", theme=None)
    st.caption(f"Pemasukan {rupiah(data['Pemasukan'].sum())} · Pengeluaran {rupiah(data['Pengeluaran'].sum())}")
