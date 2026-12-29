import {clockZone, localDay} from './planning.mjs';

// Only use adjacent extrema in the source sequence. A reversed time,
// an ambiguous event or a missing height cannot form a pair.
export function falls(station) {
  const result = new Map();
  for(let i=1;i<station.events.length;i++){
    const high=station.events[i-1],low=station.events[i];
    if(high.kind!=='high'||low.kind!=='low'||![high.height,low.height].every(Number.isFinite))continue;
    const from=Date.parse(high.time), to=Date.parse(low.time);
    if(!(to>from && high.height>low.height))continue;
    const date=localDay(from,station.zone);
    const nextDay=date!==localDay(to,station.zone);
    const mm=Math.round(1000*high.height)-Math.round(1000*low.height);
    if(!result.has(date)||mm>result.get(date).mm){
      result.set(date,{from:high.time,to:low.time,high:high.height,low:low.height,mm,nextDay});
    }
  }
  return result;
}

export function localClock(when,zone){
  return new Intl.DateTimeFormat('en-CA',{
    hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:clockZone(zone,Date.parse(when))
  }).format(new Date(when));
}

export function elapsed(pair){
  const mins=Math.round((Date.parse(pair.to)-Date.parse(pair.from))/60000);
  return Math.floor(mins/60)+' h '+(mins%60)+' min';
}

export function summary(pair,zone){
  return pair ? (pair.mm/1000).toFixed(3)+' m from '+localClock(pair.from,zone)+' to '+
    localClock(pair.to,zone)+(pair.nextDay?" next day":"")+' ('+elapsed(pair)+')' : 'No complete high-to-low pair on this local date.';
}
