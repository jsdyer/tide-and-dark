// Rebuild the dated comparison from the original CHS edition. Never substitute the daily feed.
import {readFileSync} from 'node:fs';
import {falls} from '../web/falls-model.mjs';
const original=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(original.retrieved!=='2026-12-28T19:26:42Z'||original.stations.length!==7)throw Error('Use the Dec 28 capture');
const days=Array.from({length:14},(_,i)=>new Date(Date.UTC(2026,11,28+i)).toISOString().slice(0,10));
const stations=original.stations.map(station=>{
  const {id,name,province,zone,code}=station, pairs=falls(station);
  return {id,name,province,zone,code,days:days.map(day=>pairs.get(day)??null)};
});
console.log(JSON.stringify({retrieved:original.retrieved,source:original.source,days,stations}));
