import {useEffect,useState} from 'react'

type HijriDate = {date:string; day:number; month:number; year:number}

const months = [
  'Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir',
  'Rajab', "Sya'ban", 'Ramadhan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah',
]
const formatter = new Intl.DateTimeFormat('id-ID', {
  calendar:'islamic-umalqura', timeZone:'Asia/Jakarta', day:'numeric', month:'numeric', year:'numeric',
})

function estimate(date: string) {
  if (formatter.resolvedOptions().calendar !== 'islamic-umalqura') return null
  const parts = formatter.formatToParts(new Date(date + 'T12:00:00+07:00'))
  const values = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]))
  return {day:values.day, month:values.month, year:values.year}
}

export function HijriDateLabel({date, online}: {date:string; online:boolean}) {
  const [confirmed,setConfirmed] = useState<HijriDate>()

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    void fetch('/api/tanggal-hijriah?tanggal=' + date, {signal:controller.signal})
      .then(async response => {
        if (!response.ok) return
        const value: HijriDate = await response.json()
        if (!controller.signal.aborted && value.date === date && months[value.month - 1]) {
          setConfirmed(value)
        }
      }).catch(() => {})
    return () => controller.abort()
  }, [date,online])

  const current = confirmed?.date === date ? confirmed : null
  const value = current ?? estimate(date)
  if (!value) return null
  return <> · {value.day} {months[value.month - 1]} {value.year} H{!current && ' (perkiraan)'}</>
}
