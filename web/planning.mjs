// Older browser time-zone databases still turn Vancouver clocks back in winter.
// The provincial rule starts at the final spring transition. Etc/GMT signs are reversed.
// https://news.gov.bc.ca/releases/2026AG0013-000209
const pacificStart = Date.parse('2026-03-08T10:00:00Z');
export function clockZone(zone, instant) {
  return zone === 'America/Vancouver' && +instant >= pacificStart ? 'Etc/GMT+7' : zone;
}

export function localDay(instant, zone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year:'numeric', month:'2-digit', day:'2-digit', timeZone:clockZone(zone,instant)
  }).formatToParts(instant);
  return ['year','month','day'].map(key=>parts.find(p=>p.type===key).value).join('-');
}

export function skyLink(station, day, photo='') {
  const url = new URL('https://coolcode.ca/nightfinder/');
  if (photo) url.searchParams.set('photo_place',photo);
  else url.searchParams.set('tide_station',station);
  if (day) url.searchParams.set('date',day);
  url.hash = 'photography';
  return url.href;
}

// Both snapshots load independently. Carry only shared settings across a
// deliberate switch, including when the destination snapshot is still loading.
const planners = new Map();
let pending;
export function registerPlanner(name, read, apply) {
  planners.set(name,{read,apply});
  if (pending?.name===name) {
    const {selection}=pending;
    pending=undefined;
    apply(selection);
  }
}
export function switchPlanner(name) {
  const other=name==='day'?'night':'day';
  const selection=planners.get(other)?.read();
  pending=undefined;
  if (!selection) return;
  if (planners.has(name)) planners.get(name).apply(selection);
  else pending={name,selection};
}
