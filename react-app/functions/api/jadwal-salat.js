const base = 'https://bimasislam.kemenag.go.id/api/sihat/'
const city = 'KAB. CIANJUR'

async function sihat(path, params = {}) {
  const url = new URL(path, base)
  url.search = new URLSearchParams(params).toString()
  const response = await fetch(url, {signal: AbortSignal.timeout(4000)})
  if (!response.ok) throw new Error('SIHAT tidak tersedia')
  return response.json()
}

export async function onRequestGet({request}) {
  const month = new URL(request.url).searchParams.get('bulan')
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month ?? '')) {
    return Response.json({error:'bulan_tidak_valid'}, {status:400})
  }
  const [thn,bln] = month.split('-')
  try {
    const province = (await sihat('provinsi')).data.find(row => row.name === 'JAWA BARAT')?.id
    if (!province) throw new Error('Provinsi tidak ditemukan')
    const district = (await sihat('kabko',{prov:province})).data.find(row => row.name === city)?.id
    if (!district) throw new Error('Kabupaten tidak ditemukan')
    const schedule = await sihat('jadwal',{prov:province,kabko:district,thn,bln})
    if (schedule.status !== 1 || schedule.kabko !== city || !Object.keys(schedule.data ?? {}).length) {
      throw new Error('Jadwal Cianjur tidak tersedia')
    }
    return Response.json(
      {rows:schedule.data, fetchedAt:new Date().toISOString()},
      {headers:{'Cache-Control':'public, max-age=3600'}},
    )
  } catch {
    return Response.json({error:'sihat_tidak_tersedia'},{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
