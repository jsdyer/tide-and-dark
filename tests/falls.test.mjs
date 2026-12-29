import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {falls, elapsed, summary} from '../web/falls-model.mjs';
const archive=JSON.parse(readFileSync(new URL('../web/winter.json',import.meta.url)));
const day=(id,date=0)=>archive.stations.find(s=>s.id===id).days[date];

test('the saved CHS comparison retains the height difference and both local times',()=>{
  assert.equal(day('saint-john').mm,7329);
  assert.equal(day('halifax').mm,1675);
  assert.equal(elapsed(day('saint-john')),'6 h 21 min');
  assert.equal(summary(day('victoria'),'America/Vancouver'),'1.448 m from 16:13 to 01:18 next day (9 h 5 min)');
  for (const station of archive.stations) {
    assert.equal(station.days.length,14);
    for(const event of station.days)assert.equal(Math.round((event.high-event.low)*1000),event.mm);
  }
});
test('adjacent extrema, zero crossing, ties, missing low, and overnight drop',()=>{
  const event=(hour,kind,height)=>({time:'2026-12-'+hour+':00:00Z',kind,height});
  const events=[event('28T02','high',1),event('28T05','low',0),
    event('28T10','high',1),event('28T16','low',-.5),
    event('28T22','high',1.5),event('29T01','low',0),
    event('29T06','high',2),event('29T12','low',null),
    event('29T13','high',1),event('29T14','unknown',2),event('29T20','low',-1)];
  const pairs=falls({events,zone:'UTC'});
  assert.equal(pairs.size,1);
  assert.equal(pairs.get('2026-12-28').mm,1500);
  assert.equal(pairs.get('2026-12-28').from,events[2].time);
  assert.equal(falls({events:events.slice(4),zone:'UTC'}).get('2026-12-28').nextDay,true);
});
