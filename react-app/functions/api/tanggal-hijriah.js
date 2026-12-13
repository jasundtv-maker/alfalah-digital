export async function onRequestGet({request}) {
  const date = new URL(request.url).searchParams.get('tanggal') ?? ''
  const timestamp = Date.parse(date + 'T00:00:00Z')
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== date) {
    return Response.json({error:'tanggal_tidak_valid'}, {status:400})
  }

  const [year, month, day] = date.split('-')
  try {
    const response = await fetch(`https://api.aladhan.com/v1/gToH/${day}-${month}-${year}`, {
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error('Aladhan tidak tersedia')
    const result = await response.json()
    const hijri = result.data?.hijri
    const hijriDay = Number(hijri?.day)
    const hijriMonth = Number(hijri?.month?.number)
    const hijriYear = Number(hijri?.year)
    if (result.data?.gregorian?.date !== `${day}-${month}-${year}` ||
        !Number.isInteger(hijriDay) || hijriDay < 1 || hijriDay > 30 ||
        !Number.isInteger(hijriMonth) || hijriMonth < 1 || hijriMonth > 12 ||
        !Number.isInteger(hijriYear) || hijriYear < 1) {
      throw new Error('Tanggal Hijriah tidak valid')
    }
    return Response.json({date, day:hijriDay, month:hijriMonth, year:hijriYear}, {
      headers:{'Cache-Control':'public, max-age=3600'},
    })
  } catch {
    return Response.json({error:'hijriah_tidak_tersedia'}, {
      status:503, headers:{'Cache-Control':'no-store'},
    })
  }
}
