import {falls,summary} from './falls-model.mjs';
import {clockZone,skyLink,registerPlanner,switchPlanner} from './planning.mjs';
import {photoPair,dayAt,durationText,daylight,dailyEvents,daylightWindows,snapshotState,weatherSummary,readSavedCoasts} from './daylight-model.mjs';
import {photoPlaces} from './photo-places.mjs';
const $=id=>document.getElementById(id),el=(t,text,cls)=>{const n=document.createElement(t);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};let data,station,weatherToken=0,saved=[];const savedKey='coolcode:tide-and-dark:coasts:v1';
const place=()=>photoPlaces.find(p=>p.id===$('day-photo-place').value);
const clock=t=>Number.isFinite(+t)?new Intl.DateTimeFormat('en-CA',{timeZone:clockZone(station.zone,t),hour:'numeric',minute:'2-digit'}).format(+t):'Unavailable';
function mode(value,transfer=false){
 const day=value==='day';
 if(transfer&&!$(value+'-planner').hidden)return;
 $('day-planner').hidden=!day;
 $('night-planner').hidden=day;
 $('day-mode').setAttribute('aria-pressed',String(day));
 $('night-mode').setAttribute('aria-pressed',String(!day));
 const u=new URL(location.href);
 u.searchParams.set('mode',value);
 history.replaceState(null,'',u);
 if(transfer)switchPlanner(value);
}
$('day-mode').onclick=()=>mode('day',true);
$('night-mode').onclick=()=>mode('night',true);
const initial=new URLSearchParams(location.search);
mode(initial.get('mode')==='night'||!initial.has('mode')&&initial.has('moon')?'night':'day');

function receiveNight(selection){
 const available=data.stations.some(s=>s.id===selection.station);
 $('day-transfer').hidden=available;
 if(available&&selection.station!==station.id){
  $('day-station').value=selection.station;
  $('day-photo-place').value='';
  resetWeather();
 }
 if(selection.date)$('day-date').value=selection.date;
 $('day-near').value=selection.near;
 render();
}
function render(){station=data.stations.find(s=>s.id===$('day-station').value);if(!station)return;const day=$('day-date').value,near=+$('day-near').value,state=snapshotState(data);$('day-source').textContent='Official CHS predictions · retrieved '+new Date(data.retrieved).toLocaleString('en-CA',{timeZone:clockZone(station.zone,Date.parse(data.retrieved))})+' · '+station.zone;const outside=!day||!$('day-date').validity.valid;$('day-results').hidden=outside;$('day-warning').hidden=state==='current'&&!outside;$('day-warning').textContent=outside?'Official predictions cover '+$('day-date').min+' to '+$('day-date').max+'. Choose a date in that range or use the independent dark-sky model.':state==='expired'?'This official prediction capture has expired. The saved dates can still be inspected; current planning requires a refreshed capture.':state==='old'?'These predictions were retrieved more than 48 hours ago. Check the current official tide tables.':'';syncLinks(day,near);
 renderWharf(day,outside,state);
 if(outside)return;
 const fall=falls(station).get(day);
 $('daily-drop').textContent=fall?'Largest predicted fall starting on '+day+' · '+summary(fall,station.zone):summary(null);
 const sky=place()||station,light=daylight(sky,day,window.SunCalc);$('day-sunrise').textContent=clock(light.sunrise);$('day-sunset').textContent=clock(light.sunset);$('day-length').textContent=durationText(light.sunset-light.sunrise);
 const windows=daylightWindows(station,day,window.SunCalc,near,sky);$('day-windows').replaceChildren(...windows.map(w=>{const c=el('article',undefined,'card');c.append(el('h3',clock(w.start)+' – '+clock(w.end)),el('p','Daylight within '+near+' minutes of the predicted low.'),el('p','Low at '+clock(Date.parse(w.low.time))+' · '+w.low.height.toFixed(2)+' m above chart datum','hint'));return c}));if(!windows.length)$('day-windows').textContent='No overlap between daylight and the chosen interval around a predicted low. Try another day or a wider interval.';
 $('day-tides').replaceChildren(...dailyEvents(station,day).map(e=>{const tr=el('tr');tr.append(el('td',e.kind==='low'?'Low':e.kind==='high'?'High':'Extremum'),el('td',clock(Date.parse(e.time))),el('td',e.height.toFixed(2)+' m'),el('td',e.quality==='1'?'Source QC: good':e.quality==='2'?'Source QC: not evaluated':'Source QC: '+(e.quality||'unknown')));return tr}));

}
function renderWharf(day,outside,state) {
  const plan=$('wharf-plan'), last=$('day-date').max, preset=place();
  if (state==='expired' || state==='unavailable') {
    plan.textContent='A fresh tide edition is needed to plan two upcoming visits.';
    return;
  }
  if (outside) {
    plan.textContent='Choose a local date within the official tide coverage above.';
    return;
  }
  const pair=photoPair(station,day,last,window.SunCalc,preset||station);
  const reference=station.name+' · CHS '+station.code+' · '+station.zone+' local time';
  plan.replaceChildren(el('p',reference,'hint'));
  if (preset) plan.append(el('p','Sunsets at '+preset.name+'. '+preset.note,'hint'));
  if (state==='old') plan.append(el('p','Tide data are over 48 hours old. Check the current CHS tables.','callout'));
  if (!pair) {
    plan.append(el('p','No matching future pair from '+day+' through '+last+'. Try an earlier start date or check the next tide edition.'));
    return;
  }
  plan.append(el('p','Take both photos '+pair.minutes+' minutes before sunset. Heights are predictions at the tide events, in metres above chart datum.'));
  const cards=el('div',undefined,'cards');
  for (const visit of pair.visits) {
    const card=el('article',undefined,'card');
    const date=new Intl.DateTimeFormat('en-CA',{dateStyle:'full',timeZone:clockZone(station.zone,visit.photo)}).format(visit.photo);
    const link=el('a','Check evening light in Nightfinder');
    link.setAttribute('aria-label',link.textContent+' for '+date);
    link.href=skyLink(station.id,visit.day,preset?.id);
    const kind=visit.event.kind==='high'?'High':'Low';
    const sketch=el('img');
    sketch.alt=kind==='High'?'Near high tide, the water covers the dark band on the piling.':
      'Near low tide, a strip of wet timber shows above the reflection.';
    sketch.width=880;
    sketch.height=613;
    sketch.loading='lazy';
    sketch.src='./assets/wharf-'+visit.event.kind+'.webp';
    card.append(sketch,el('h3',date),el('strong','Photo at '+clock(visit.photo)),
      el('p',kind+' tide at '+clock(visit.tide)+' · '+visit.event.height.toFixed(2)+' m'),
      el('p','Sunset at '+clock(visit.sunset)),link);
    cards.append(card);
  }
  plan.append(cards);
}
function showWharf() {
  if (location.hash==='#same-wharf' && !$('day-planner').hidden) {
    $('same-wharf').open=true;
    $('same-wharf').scrollIntoView();
  }
}
window.addEventListener('hashchange',showWharf);
$('same-wharf').addEventListener('toggle',()=>{
  if (!station || !$('same-wharf').open) return;
  const date=$('day-date');
  renderWharf(date.value,!date.value||!date.validity.valid,snapshotState(data));
});

async function weather(){const token=++weatherToken,selected=station;$('day-weather-status').textContent='Loading ECCC weather for '+selected.weather_name+'…';$('day-weather').replaceChildren();$('day-weather-button').disabled=true;try{const response=await fetch('https://api.weather.gc.ca/collections/citypageweather-realtime/items/'+encodeURIComponent(selected.weather_city)+'?f=json',{signal:AbortSignal.timeout(15000),credentials:'omit'});if(!response.ok)throw Error('Weather source returned '+response.status);const w=weatherSummary(await response.json());if(token!==weatherToken)return;const line=[];if(w.temperature!==null)line.push(w.temperature+'°C');if(w.wind!==null)line.push('Wind '+w.wind+' km/h');if(w.gust!==null)line.push('Gusts '+w.gust+' km/h');$('day-weather-status').textContent=(w.stale?'Older/unavailable observation time · ':'Observed ')+(w.time?new Date(w.time).toLocaleString('en-CA',{timeZone:clockZone(selected.zone,Date.parse(w.time))}):'unknown')+' · '+w.station+'. Current regional weather, not the selected future tide date or a shoreline measurement.';$('day-weather').append(el('p',line.join(' · ')||'No numeric current conditions supplied.','big'),el('p',w.condition));if(w.forecastTime)$('day-weather').append(el('p','Forecast issued '+new Date(w.forecastTime).toLocaleString('en-CA',{timeZone:clockZone(selected.zone,Date.parse(w.forecastTime))}),'hint'));for(const f of w.forecasts){const a=el('article');a.append(el('h3',f.period),el('p',f.summary));$('day-weather').append(a)}}catch(e){if(token===weatherToken)$('day-weather-status').textContent='Weather is unavailable. Open Weather Window or the official ECCC forecast to check conditions.'}finally{if(token===weatherToken)$('day-weather-button').disabled=false}}
async function start(){const response=await fetch('./daylight.json');if(!response.ok)throw Error();data=await response.json();if(data.schema!==1||!data.stations?.length)throw Error();for(const s of data.stations)$('day-station').add(new Option(s.name+' · '+s.province,s.id));for(const p of photoPlaces)$('day-photo-place').add(new Option(p.name,p.id));const q=new URLSearchParams(location.search);const chosenPlace=photoPlaces.find(p=>p.id===q.get('photo_place'));if(chosenPlace){$('day-photo-place').value=chosenPlace.id;$('day-station').value=chosenPlace.tide;}if(!chosenPlace&&data.stations.some(s=>s.id===q.get('day_station')))$('day-station').value=q.get('day_station');station=data.stations.find(s=>s.id===$('day-station').value);const min=dayAt(Date.parse(data.start)+12*3600000,station.zone),max=dayAt(Date.parse(data.through)-86400000,station.zone);$('day-date').min=min;$('day-date').max=max;const today=dayAt(Date.now(),station.zone),chosen=q.get('day_date')||today;$('day-date').value=chosen;if(!$('day-date').value)$('day-date').value=today;if(['30','60','90','120'].includes(q.get('day_near')))$('day-near').value=q.get('day_near');$('day-station').onchange=()=>{$('day-photo-place').value='';$('day-transfer').hidden=true;resetWeather();render()};$('day-photo-place').onchange=()=>{const p=place();if(p)$('day-station').value=p.tide;$('day-transfer').hidden=true;resetWeather();render()};$('day-date').onchange=render;$('day-near').onchange=render;$('day-weather-button').onclick=weather;try{saved=readSavedCoasts(localStorage.getItem(savedKey),data.stations.map(s=>s.id),photoPlaces.map(p=>p.id));}catch{}showSaved();render();registerPlanner('day',()=>({station:station.id,date:$('day-date').value,near:$('day-near').value}),receiveNight)}
start().then(showWharf).catch(()=>{$('wharf-plan').textContent='The tide edition is unavailable. Try again later.';showWharf();$('day-source').textContent='The official tide capture could not be loaded. The independent night-photography model remains available.'});

function resetWeather(){weatherToken++;$('day-weather').replaceChildren();$('day-weather-status').textContent='Weather is loaded only when requested.';$('day-weather-button').disabled=false;}
function syncLinks(day,near){
  // Offer a dated, replayable plan. The dial has its own edition and time controls.
  const demo=['00490','07735'].includes(station.code);
  const dial=$('tide-dial');
  dial.href='/tide-and-dark/tidedial/?station='+station.code+(demo?'&at=2026-12-18T10:00Z':'#lookup');
  dial.textContent=demo?'Replay the '+station.name+' tide clock · Dec 18, 2026 →':
    'Set up a tide clock for '+station.name+' · Choose dates in Tide Dial →';
  const p=place(),sky=p||station;$('day-photo-note').textContent=p?p.note:'Sky calculations and tide predictions use the selected CHS station coordinates.';$('day-light-place').textContent='Daylight at '+sky.name;$('day-tide-place').textContent='Official predicted tides · '+station.name+' (CHS '+station.code+')';$('day-official').href='https://tides.gc.ca/en/stations/'+station.code;$('day-weather-link').href='https://coolcode.ca/weatherwindow/?lat='+sky.lat+'&lon='+sky.lon;$('day-weather-button').textContent='Check regional weather near '+station.name;$('day-photo-sky').href=skyLink(station.id,day,p?.id);$('day-photo-sky').textContent=p?'Golden/blue light, Moon and cloud-aware sessions for '+p.name+' in Nightfinder ↗':'Open Nightfinder for golden/blue light and cloud-aware observing ↗';const u=new URL(location.href);u.searchParams.set('day_station',station.id);u.searchParams.set('day_date',day);u.searchParams.set('day_near',String(near));if(p)u.searchParams.set('photo_place',p.id);else u.searchParams.delete('photo_place');history.replaceState(null,'',u);}
function showSaved(){$('day-saved').replaceChildren(new Option('Choose a saved location…',''),...saved.map((p,i)=>new Option(p.name,String(i))));}
function persist(){try{localStorage.setItem(savedKey,JSON.stringify(saved));return true;}catch{$('day-save-status').textContent='Browser storage is unavailable. Copy the page URL to keep this selection.';return false;}}
$('day-save').onclick=()=>{if(!station)return;const p=place(),name=$('day-save-name').value.trim()||(p||station).name,row={name,station:station.id,place:p?.id||''};try{readSavedCoasts(JSON.stringify([row]),data.stations.map(s=>s.id),photoPlaces.map(p=>p.id));const i=saved.findIndex(s=>s.name===name);if(i>=0)saved[i]=row;else{if(saved.length>=20)throw Error('Delete a saved location before adding more than 20.');saved.push(row);}showSaved();if(persist())$('day-save-status').textContent='Saved '+name+' in this browser. Dates remain your current selection.';}catch(e){$('day-save-status').textContent=e.message;}};
$('day-load-saved').onclick=()=>{const i=$('day-saved').value;if(i==='')return;const p=saved[Number(i)];if(!p)return;$('day-photo-place').value=p.place;$('day-station').value=p.station;$('day-save-name').value=p.name;$('day-transfer').hidden=true;resetWeather();render();$('day-save-status').textContent='Loaded '+p.name+'.';};
$('day-delete-saved').onclick=()=>{const i=$('day-saved').value;if(i==='')return;saved.splice(Number(i),1);showSaved();if(persist())$('day-save-status').textContent='Removed this saved location.';};
