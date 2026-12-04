import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import SunCalc from '../web/assets/suncalc.js';
import {clockZone} from '../web/planning.mjs';
import {durationText,dayAt,localNoon,daylight,dailyEvents,daylightWindows,snapshotState,weatherSummary} from '../web/daylight-model.mjs';
const data=JSON.parse(readFileSync('web/daylight.json')),station=data.stations.find(s=>s.id==='halifax'),day=dayAt(Date.parse(data.retrieved),station.zone);
test('official chart datum and independent model remain separate',()=>{assert.equal(data.datum,'chart datum');assert.ok(station.events.every(e=>Number.isFinite(e.height)&&typeof e.time==='string'));assert.ok(data.stations.length>=7)});
test('daylight intervals clamp both endpoints to sunrise and sunset',()=>{const sun=daylight(station,day,SunCalc),windows=daylightWindows(station,day,SunCalc,120);assert.ok(Number.isFinite(sun.sunrise));for(const w of windows){assert.ok(w.start>=sun.sunrise&&w.end<=sun.sunset);assert.ok(w.end>w.start);assert.equal(w.low.kind,'low')}});
test('station time zones determine selected dates and local noon',()=>{assert.equal(dayAt(Date.parse('2026-11-25T04:00:00Z'),'America/Vancouver'),'2026-11-24');assert.equal(localNoon('2026-11-25','America/Vancouver'),Date.parse('2026-11-25T19:00:00Z'));assert.ok(dailyEvents(station,day).every(e=>dayAt(Date.parse(e.time),station.zone)===day))});
test('expanded and historical station coverage is not constrained to seven entries',()=>{const added={...station,id:'newstation'};assert.deepEqual(dailyEvents(added,day),dailyEvents(station,day));assert.equal(dailyEvents({...station,events:[]},day).length,0)});
test('old capture and expired horizon remain distinct',()=>{assert.equal(snapshotState(data,Date.parse(data.retrieved)),'current');assert.equal(snapshotState(data,Date.parse(data.retrieved)+49*3600000),'old');assert.equal(snapshotState(data,Date.parse(data.through)),'expired')});
test('weather missing quantities stay null and observation time is not forecast time',()=>{const w=weatherSummary({properties:{name:{en:'Halifax'},currentConditions:{timestamp:{en:'2026-11-25T09:00:00Z'},temperature:{value:{en:0}},wind:{speed:{value:{en:null}}}},forecastGroup:{timestamp:{en:'2026-11-25T08:00:00Z'},forecasts:[]}}},Date.parse('2026-11-25T10:00Z'));assert.equal(w.temperature,0);assert.equal(w.wind,null);assert.equal(w.gust,null);assert.equal(w.stale,false);assert.notEqual(w.time,w.forecastTime)});
test('photography sky location changes sunrise while tide extrema retain their station',()=>{const sky={...station,lat:49.304167,lon:-123.144722};const light=daylight(sky,day,SunCalc),windows=daylightWindows(station,day,SunCalc,120,sky);assert.notEqual(daylight(station,day,SunCalc).sunrise,light.sunrise);for(const w of windows){assert.ok(w.start>=light.sunrise&&w.end<=light.sunset);assert.ok(station.events.includes(w.low))}});
test('saved coastal selections accept known locations and reject arbitrary stored routes',async()=>{const {readSavedCoasts}=await import('../web/daylight-model.mjs');const rows=[{name:'My coast',station:'halifax',place:'peggys-cove'},{name:'Invalid',station:'unknown'}];assert.deepEqual(readSavedCoasts(JSON.stringify(rows),['halifax'],['peggys-cove']),[rows[0]]);assert.throws(()=>readSavedCoasts('{}',[],[]));assert.deepEqual(readSavedCoasts(null,[],[]),[])});

test('BC keeps UTC−7 after the final spring change, including local tide grouping',()=>{
  const zone='America/Vancouver',cut=Date.parse('2026-03-08T10:00:00Z');
  assert.equal(clockZone(zone,cut-1),zone);
  assert.equal(clockZone(zone,cut),'Etc/GMT+7');
  assert.equal(clockZone('America/Halifax',cut),'America/Halifax');
  assert.equal(dayAt(Date.parse('2025-12-09T07:10:00Z'),zone),'2025-12-08');
  const events=[{time:'2026-12-09T06:59:59Z'},{time:'2026-12-09T07:00:00Z'}];
  assert.deepEqual(dailyEvents({zone,events},'2026-12-09'),[events[1]]);
});
test('daylight length rounds once before splitting hours and minutes',()=>{
  assert.equal(durationText(8*3600000-5000),'8h 0m');
});
