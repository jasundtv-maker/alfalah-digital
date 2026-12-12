// Port of the original waktu_salat.py fallback (NOAA/Meeus).
export const zone='Asia/Jakarta';
export const names=['Imsak','Subuh','Terbit','Dhuha','Istiwa','Dzuhur','Ashar','Maghrib','Isya'];
const required=new Set(['Subuh','Dzuhur','Ashar','Maghrib','Isya']);
const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
const {sin,cos,tan,asin,acos,atan}=Math;
export function solar(t){const c=(t/86400000+2440587.5-2451545)/36525;
const L=rad((280.46646+c*(36000.76983+c*.0003032))%360),M=rad(357.52911+c*(35999.05029-.0001537*c)),e=.016708634-c*(.000042037+.0000001267*c);
const C=rad(sin(M)*(1.914602-c*(.004817+.000014*c))+sin(2*M)*(.019993-.000101*c)+sin(3*M)*.000289),omega=rad(125.04-1934.136*c);
const lambda=L+C-rad(.00569+.00478*sin(omega)),eps=rad(23+(26+(21.448-c*(46.815+c*(.00059-.001813*c)))/60)/60+.00256*cos(omega)),y=tan(eps/2)**2;
return [4*deg(y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)-.5*y*y*sin(4*L)-1.25*e*e*sin(2*M)),asin(sin(eps)*sin(lambda))]}
export function offset(t,lon=107.1382){return (4*(lon-105)+solar(t)[0])*60000}
export function dateWib(t){return new Date(t+7*3600000).toISOString().slice(0,10)}
export function formatTime(t,seconds=false){return new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',...(seconds?{second:'2-digit'}:{}),hourCycle:'h23'}).format(t)}
const rounded=t=>Math.floor((t+30000)/60000)*60000;
function elevation(noon,lat,lon,angle,pm=false){let t=noon;const p=rad(lat);for(let i=0;i<3;i++){const d=solar(t)[1],h=typeof angle==='function'?angle(p,d):rad(angle),v=(sin(h)-sin(p)*sin(d))/(cos(p)*cos(d));t=noon-offset(t,lon)+(pm?1:-1)*240000*deg(acos(Math.max(-1,Math.min(1,v))))}return t}
export function dayRows(date,lat=-6.825,lon=107.1382){const noon=Date.parse(date+'T12:00:00+07:00');let transit=noon;for(let i=0;i<3;i++)transit=noon-offset(transit,lon);
const sub=elevation(noon,lat,lon,-20);
const values=[sub-600000,sub,elevation(noon,lat,lon,-.833),elevation(noon,lat,lon,3.5),transit,transit+120000,elevation(noon,lat,lon,(p,d)=>atan(1/(1+tan(Math.abs(p-d)))),true),elevation(noon,lat,lon,-.833,true),elevation(noon,lat,lon,-18,true)];
return names.map((name,i)=>{const precise=name==='Istiwa',timestamp=precise?values[i]:rounded(values[i]),wis=timestamp+offset(timestamp,lon);return {name,required:required.has(name),timestamp,wib:formatTime(precise?timestamp+500:timestamp,precise),wis:formatTime(precise?wis+500:rounded(wis),precise)}})}
function officialRows(date, fallback, official) {
  if (!official) return null
  const officialTimes = names.filter(name=>name!=='Istiwa').map(name=>official[name.toLowerCase()])
  if (!officialTimes.every((value,index)=>typeof value==='string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)
    && (index===0 || value.slice(0,5)>officialTimes[index-1].slice(0,5)))) return null
  return fallback.map(row=>{
    if(row.name==='Istiwa') return row
    const timestamp=Date.parse(date+'T'+official[row.name.toLowerCase()].slice(0,5)+':00+07:00')
    return {...row,timestamp,wib:formatTime(timestamp),wis:formatTime(rounded(timestamp+offset(timestamp)))}
  })
}
export function dashboard(date, official = {}, fetched = {}, corrections = {}) {
  const start=Date.parse(date+'T00:00:00+07:00')
  const label=new Intl.DateTimeFormat('id-ID',{timeZone:zone,dateStyle:'short',timeStyle:'short'})
  return {
    date,
    days:[-1,0,1].map(n=>{
      const d=dateWib(start+n*86400000)
      const fallback=dayRows(d)
      const rows=officialRows(d,fallback,official[d])
      const base=rows??fallback
      const candidate=base.map(row=>{
        const minutes=corrections[row.name]
        if(row.name==='Istiwa'||!Number.isInteger(minutes)||Math.abs(minutes)>15||minutes===0) return row
        const timestamp=row.timestamp+minutes*60000
        return {...row,timestamp,wib:formatTime(timestamp),wis:formatTime(rounded(timestamp+offset(timestamp)))}
      })
      const ordered=candidate.filter(row=>row.name!=='Istiwa')
      const adjusted=ordered.every((row,index)=>index===0||ordered[index-1].timestamp<row.timestamp)?candidate:base
      return {date:d,source:rows?'Kemenag RI · SIHAT Kabupaten Cianjur':'Estimasi astronomis lokal · NOAA/Meeus',
        updated:label.format(rows ? new Date(fetched[d.slice(0,7)] ?? Date.now()) : new Date())+' WIB',
        corrected:adjusted.some((row,index)=>row.timestamp!==base[index].timestamp),rows:adjusted}
    }),
    offsets:[-1,0,1,2].map(n=>{const t=start+n*86400000;return [t,offset(t)]}),
  }
}
