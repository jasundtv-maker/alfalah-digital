from datetime import datetime, time, timedelta
from math import acos, asin, atan, ceil, cos, degrees, floor, radians, sin, tan
from zoneinfo import ZoneInfo


WIB = ZoneInfo("Asia/Jakarta")
LOKASI_CIANJUR = (-6.825, 107.1382)
SALAT_WAJIB = ("Subuh", "Dzuhur", "Ashar", "Maghrib", "Isya")
URUTAN_JADWAL = ("Imsak", "Subuh", "Terbit", "Dhuha", "Istiwa", "Dzuhur", "Ashar", "Maghrib", "Isya")


def parameter_matahari(saat):
    """Persamaan NOAA/Meeus. Perata waktu dalam menit: waktu hakiki dikurangi waktu rata-rata."""
    abad = (saat.timestamp() / 86400 + 2440587.5 - 2451545.0) / 36525
    bujur_rata = radians((280.46646 + abad * (36000.76983 + abad * 0.0003032)) % 360)
    anomali = radians(357.52911 + abad * (35999.05029 - 0.0001537 * abad))
    eksentrisitas = 0.016708634 - abad * (0.000042037 + 0.0000001267 * abad)
    pusat = radians(
        sin(anomali) * (1.914602 - abad * (0.004817 + 0.000014 * abad))
        + sin(2 * anomali) * (0.019993 - 0.000101 * abad) + sin(3 * anomali) * 0.000289
    )
    simpul = radians(125.04 - 1934.136 * abad)
    bujur_hakiki = bujur_rata + pusat - radians(0.00569 + 0.00478 * sin(simpul))
    kemiringan = radians(
        23 + (26 + (21.448 - abad * (46.815 + abad * (0.00059 - 0.001813 * abad))) / 60) / 60
        + 0.00256 * cos(simpul)
    )
    y = tan(kemiringan / 2) ** 2
    perata = 4 * degrees(
        y * sin(2 * bujur_rata) - 2 * eksentrisitas * sin(anomali)
        + 4 * eksentrisitas * y * sin(anomali) * cos(2 * bujur_rata)
        - 0.5 * y**2 * sin(4 * bujur_rata) - 1.25 * eksentrisitas**2 * sin(2 * anomali)
    )
    deklinasi = asin(sin(kemiringan) * sin(bujur_hakiki))
    return perata, deklinasi


def offset_istiwa(saat, bujur):
    perata, _ = parameter_matahari(saat)
    return timedelta(minutes=4 * (bujur - 105) + perata)


def waktu_istiwa(saat, bujur):
    return saat.astimezone(WIB) + offset_istiwa(saat, bujur)


def kulminasi_matahari(hari, bujur):
    tengah_hari = datetime.combine(hari, time(12), WIB)
    saat = tengah_hari
    for _ in range(3):
        saat = tengah_hari - offset_istiwa(saat, bujur)
    return saat


def waktu_elevasi(hari, lintang, bujur, elevasi, sore=False):
    tengah_hari = datetime.combine(hari, time(12), WIB)
    saat = tengah_hari
    lat = radians(lintang)
    for _ in range(3):
        _, deklinasi = parameter_matahari(saat)
        sudut = elevasi(lat, deklinasi) if callable(elevasi) else radians(elevasi)
        cos_jam = (sin(sudut) - sin(lat) * sin(deklinasi)) / (cos(lat) * cos(deklinasi))
        sudut_jam = degrees(acos(max(-1, min(1, cos_jam))))
        saat = tengah_hari - offset_istiwa(saat, bujur) + timedelta(minutes=(4 if sore else -4) * sudut_jam)
    return saat


def jadwal_astronomis(hari, lintang, bujur):
    subuh = waktu_elevasi(hari, lintang, bujur, -20)
    istiwa = kulminasi_matahari(hari, bujur)
    return {
        "Imsak": subuh - timedelta(minutes=10),
        "Subuh": subuh,
        "Terbit": waktu_elevasi(hari, lintang, bujur, -0.833),
        "Dhuha": waktu_elevasi(hari, lintang, bujur, 3.5),
        "Istiwa": istiwa,
        "Dzuhur": istiwa + timedelta(minutes=2),
        "Ashar": waktu_elevasi(hari, lintang, bujur, lambda lat, dec: atan(1 / (1 + tan(abs(lat - dec)))), sore=True),
        "Maghrib": waktu_elevasi(hari, lintang, bujur, -0.833, sore=True),
        "Isya": waktu_elevasi(hari, lintang, bujur, -18, sore=True),
    }


def bulatkan_menit(saat):
    return (saat + timedelta(seconds=30)).replace(second=0, microsecond=0)


def hijriah_perkiraan(hari):
    # Kalender Hijriah sipil tabular sebagai cadangan saat API kalender tidak tersedia.
    nama_bulan = ("Muharram", "Safar", "Rabiul Awal", "Rabiul Akhir", "Jumadil Awal", "Jumadil Akhir",
                  "Rajab", "Syakban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah")
    julian = hari.toordinal() + 1721424.5
    epoch = 1948439.5
    tahun = floor((30 * (julian - epoch) + 10646) / 10631)
    awal_tahun = epoch + (tahun - 1) * 354 + (3 + 11 * tahun) // 30
    bulan = max(1, min(12, ceil((julian - awal_tahun - 29) / 29.5) + 1))
    tanggal = int(julian - awal_tahun - ceil(29.5 * (bulan - 1))) + 1
    return f"{tanggal} {nama_bulan[bulan - 1]} {tahun} H (perkiraan)"
