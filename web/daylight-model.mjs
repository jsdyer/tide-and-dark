import {clockZone,localDay as dayAt} from './planning.mjs';
export {dayAt};
export function durationText(ms) {
  if(!Number.isFinite(ms)||ms<0)return 'Unavailable';
  const minutes=Math.round(ms/60000);
  return Math.floor(minutes/60)+'h '+minutes%60+'m';
}
export function localNoon(day,zone){const guess=Date.parse(day+'T12:00:00Z');const hour=+new Intl.DateTimeFormat('en-CA',{timeZone:clockZone(zone,guess),hourCycle:'h23',hour:'2-digit'}).format(guess);return guess+(12-hour)*3600000}
export function daylight(station,day,sun){const times=sun.getTimes(new Date(localNoon(day,station.zone)),station.lat,station.lon);return {sunrise:+times.sunrise,sunset:+times.sunset,dawn:+times.dawn,dusk:+times.dusk}}
export function dailyEvents(station,day){return station.events.filter(e=>dayAt(Date.parse(e.time),station.zone)===day)}
export function daylightWindows(station,day,sun,minutes=60,skyLocation=station){const light=daylight(skyLocation,day,sun);if(!Number.isFinite(light.sunrise)||!Number.isFinite(light.sunset))return [];return dailyEvents(station,day).filter(e=>e.kind==='low').map(e=>{const t=Date.parse(e.time);return {low:e,start:Math.max(light.sunrise,t-minutes*60000),end:Math.min(light.sunset,t+minutes*60000)}}).filter(w=>w.end>w.start)}
export function snapshotState(data,now=Date.now()){if(!data||!Number.isFinite(Date.parse(data.retrieved)))return 'unavailable';if(now>=Date.parse(data.through))return 'expired';return now-Date.parse(data.retrieved)>48*3600000?'old':'current'}
export function weatherSummary(feature,now=Date.now()){const p=feature?.properties,c=p?.currentConditions;if(!p||!c)throw Error('No current conditions in this source.');const numeric=x=>{const v=x?.value?.en;return typeof v==='number'&&Number.isFinite(v)?v:null};const time=c.timestamp?.en;return {time,stale:!Number.isFinite(Date.parse(time))||now-Date.parse(time)>3*3600000||Date.parse(time)>now+3600000,temperature:numeric(c.temperature),wind:numeric(c.wind?.speed),gust:numeric(c.wind?.gust),station:c.station?.value?.en||p.name?.en||'Nearby weather station',condition:c.condition?.en||'',forecastTime:p.forecastGroup?.timestamp?.en,forecasts:(p.forecastGroup?.forecasts||[]).slice(0,3).map(f=>({period:f.period?.textForecastName?.en||f.period?.value?.en||'',summary:f.textSummary?.en||''}))}}

export function readSavedCoasts(raw,stationIds,placeIds){const rows=JSON.parse(raw||'[]');if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid saved coastal places.');return rows.filter(r=>r&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=80&&stationIds.includes(r.station)&&(!r.place||placeIds.includes(r.place))).map(r=>({name:r.name,station:r.station,place:r.place||''}));}

// Work in displayed sunset minutes so both appointments can be set on a clock.
export function photoPair(station, first, last, sun, sky=station, now=Date.now()) {
  if (!first || !last || first >= last || !station?.events?.length) return null;
  const minute=60000, lights=new Map(), candidates=[];
  for (const event of station.events) {
    const tide=Date.parse(event.time);
    if (!(tide>now) || !Number.isFinite(event.height) || !['high','low'].includes(event.kind)) continue;
    const day=dayAt(tide,station.zone);
    if (day<first || day>last) continue;
    if (!lights.has(day)) lights.set(day,daylight(sky,day,sun));
    const {sunrise,sunset}=lights.get(day);
    if (!Number.isFinite(sunrise) || !Number.isFinite(sunset)) continue;
    candidates.push({day,event,tide,sunrise,sunset:Math.floor(sunset/minute)*minute});
  }
  // Minimise the larger of the two timing errors. Never interpolate tide heights.
  let best=null;
  for (let minutes=15;minutes<=90;minutes+=5) {
    const shots=candidates.map(c=>({...c,photo:c.sunset-minutes*minute}))
      .filter(c=>c.photo>now && c.photo>=c.sunrise && Math.abs(c.photo-c.tide)<=30*minute
        && dayAt(c.photo,station.zone)===c.day);
    for (const high of shots.filter(c=>c.event.kind==='high')) {
      for (const low of shots.filter(c=>c.event.kind==='low')) {
        if (high.day===low.day || high.event.height<=low.event.height) continue;
        const error=Math.max(Math.abs(high.photo-high.tide),Math.abs(low.photo-low.tide));
        if (!best || error<best.error) {
          best={minutes,error,visits:[high,low].sort((a,b)=>a.photo-b.photo)};
        }
      }
    }
  }
  return best;
}
