import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import SunCalc from '../web/assets/suncalc.js';
import {dayAt,photoPair} from '../web/daylight-model.mjs';

const first='2027-01-01', last='2027-01-03', now=Date.parse('2027-01-01T12:00Z');
const low={kind:'low',height:-0.05,time:'2027-01-02T00:15:00Z'};
const high={kind:'high',height:1.31,time:'2027-01-03T00:25:00Z'};
const station={zone:'America/Vancouver',events:[high,low]};
const sun={getTimes:noon=>({sunrise:+noon-4*3600000,sunset:+noon+6*3600000+46000})};

test('visits use local days, chronological order and the same offset from each displayed sunset',()=>{
  const pair=photoPair(station,first,last,sun,station,now);
  assert.equal(pair.minutes,40);
  assert.equal(pair.error,5*60000);
  assert.deepEqual(pair.visits.map(v=>v.day),[first,'2027-01-02']);
  assert.deepEqual(pair.visits.map(v=>v.event),[low,high]);
  assert.equal(pair.visits[0].photo,Date.parse('2027-01-02T00:20Z'));
  assert.equal(pair.visits[1].photo,Date.parse('2027-01-03T00:20Z'));
});

test('both the photos and the tide events must still be ahead and within the selected range',()=>{
  assert.equal(photoPair(station,'2027-01-02',last,sun,station,now),null);
  assert.equal(photoPair(station,first,first,sun,station,now),null);
  assert.equal(photoPair(station,first,last,sun,station,Date.parse(low.time)),null);
  // The event is still ahead, but the latest possible shot (15 min before sunset) has passed.
  const delayed={...station,events:[high,{...low,time:'2027-01-02T00:55Z'}]};
  assert.equal(photoPair(delayed,first,last,sun,station,Date.parse('2027-01-02T00:46Z')),null);
});

test('insufficient or unsuitable predictions never produce a pair',()=>{
  for (const events of [[],[low],[low,{...high,kind:'unknown'}],[low,{...high,height:-1}],
    [low,{...high,time:'2027-01-02T00:20Z'}],[low,{...high,time:'2027-01-03T05:00Z'}]]) {
    assert.equal(photoPair({...station,events},first,last,sun,station,now),null);
  }
  for (const sunrise of [NaN,Date.parse('2027-01-03T01:00Z')]) {
    const dark={getTimes:noon=>({...sun.getTimes(noon),sunrise})};
    assert.equal(photoPair(station,first,last,dark,station,now),null);
  }
});

test('every offered pair in the rolling edition meets the timing and station limits',()=>{
  const data=JSON.parse(readFileSync('web/daylight.json'));
  const clock=Date.parse(data.retrieved);
  for (const ref of data.stations) {
    const start=dayAt(clock,ref.zone),end=dayAt(Date.parse(data.through)-86400000,ref.zone);
    const pair=photoPair(ref,start,end,SunCalc,ref,clock);
    if (!pair) continue;
    const [a,b]=pair.visits;
    assert.ok(a.day<b.day);
    assert.notEqual(a.event.kind,b.event.kind);
    assert.ok(pair.minutes>=15 && pair.minutes<=90);
    for (const v of pair.visits) {
      assert.ok(ref.events.includes(v.event) && v.day>=start && v.day<=end);
      assert.equal(dayAt(v.photo,ref.zone),v.day);
      assert.ok(v.photo>=v.sunrise && v.photo>clock && v.tide>clock);
      assert.equal(v.sunset-v.photo,pair.minutes*60000);
      assert.ok(Math.abs(v.photo-v.tide)<=30*60000);
    }
  }
});
