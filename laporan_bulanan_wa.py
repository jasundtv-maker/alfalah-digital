import os
import json
import requests
import gspread

from google.oauth2.service_account import Credentials
from datetime import datetime, timedelta

SHEET_ID = "18Af7MohqKRI0IU9XuGCCmXeSaPfqOv8_DWrGH65Zqtc"

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID")

def waktu_wib():
    return datetime.utcnow() + timedelta(hours=7)

def buka_sheet():
    creds_json = json.loads(os.environ["GOOGLE_SERVICE_ACCOUNT"])
    scopes = [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive"
    ]
    creds = Credentials.from_service_account_info(creds_json, scopes=scopes)
    gc = gspread.authorize(creds)
    
    # Mencoba membuka spreadsheet dengan ID, jika gagal coba berdasarkan nama file
    try:
        return gc.open_by_key(SHEET_ID)
    except Exception as e:
        print(f"Gagal membuka dengan ID, mencoba mencari berdasarkan nama... Error: {e}")
        return gc.open("Data Jamaah Al-Falah")

def hitung_kas_madrasah(sh):
    ws = sh.worksheet("Kas Madrasah")
    data = ws.get_all_records()
    masuk = sum(float(row.get("Masuk", 0) or 0) for row in data)
    keluar = sum(float(row.get("Keluar", 0) or 0) for row in data)
    return masuk - keluar

def hitung_kas_rajaban(sh):
    ws = sh.worksheet("Kas Rajaban")
    data = ws.get_all_records()
    masuk = sum(float(row.get("Masuk", 0) or 0) for row in data)
    keluar = sum(float(row.get("Keluar", 0) or 0) for row in data)
    return masuk - keluar

def hitung_kas_masjid(sh):
    ws = sh.worksheet("Kas Masjid")
    data = ws.get_all_records()
    pemasukan = 0
    pengeluaran = 0
    for row in data:
        jenis = str(row.get("Jenis", "")).strip().lower()
        jumlah = float(row.get("Jumlah", 0) or 0)
        if jenis == "pemasukan":
            pemasukan += jumlah
        elif jenis == "pengeluaran":
            pengeluaran += jumlah
    return pemasukan - pengeluaran

def format_rupiah(nilai):
    return f"Rp {int(nilai):,}".replace(",", ".")

def kirim_telegram(pesan):
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    requests.post(url, data={"chat_id": TELEGRAM_CHAT_ID, "text": pesan}, timeout=30)

def buat_pesan(kas_masjid, kas_madrasah, kas_rajaban):
    return f"""📊 LAPORAN KAS BULANAN
🕌 MASJID JAMI AL-FALAH

Assalamu'alaikum Warahmatullahi Wabarakatuh.

Alhamdulillah, berikut kami sampaikan laporan kas saat ini:

💰 Kas Masjid: {format_rupiah(kas_masjid)}
🎓 Kas Madrasah: {format_rupiah(kas_madrasah)}
🏮 Kas Rajaban: {format_rupiah(kas_rajaban)}

🙏 Terima kasih kepada seluruh jamaah & donatur.
🌐 Info: https://kas-masjid-alfalah.streamlit.app

Wassalamu'alaikum."""

def main():
    sh = buka_sheet()
    pesan = buat_pesan(hitung_kas_masjid(sh), hitung_kas_madrasah(sh), hitung_kas_rajaban(sh))
    kirim_telegram(pesan)


if __name__ == "__main__":
    main()
