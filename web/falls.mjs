import {summary, elapsed, localClock} from './falls-model.mjs';
const get = id=>document.getElementById(id);
const {days,stations}=JSON.parse(get('fall-data').textContent);
const left=get('fall-left'), right=get('fall-right'), date=get('fall-date');
const params=new URLSearchParams(location.search);
const pairs=[['saint-john','halifax'],['vancouver','victoria'],['yarmouth','tofino'],['point-atkinson','saint-john']];
const lookup=id=>stations.find(s=>s.id===id);
const element=(tag,label='')=>{
  const node=document.createElement(tag);
  node.textContent=label;
  return node;
};
for(const field of [left,right]){
  for(const station of stations)field.add(new Option(station.name,station.id));
}
const format=new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeZone:'UTC'});
for(const day of days)date.add(new Option(format.format(new Date(day)),day));
const [first,second]=(params.get('falls')||'').split(',');
[left.value,right.value]=first!==second&&lookup(first)&&lookup(second)?[first,second]:pairs[0];
if(days.includes(params.get('high')))date.value=params.get('high');
if(!params.has('falls') && (params.has('day_station')||params.has('photo_place')||params.has('day_date')||location.hash==='#same-wharf'))get('falls').open=false;

function diagram(id,site,pair,scale){
  const target=get(id);
  if(!pair){
    target.textContent='No complete pair';
    return;
  }
  const tube=element('div');
  tube.className='pier';
  tube.setAttribute('aria-hidden','true');
  tube.style.setProperty('--drop',(pair.mm*100/scale)+'%');
  const high=localClock(pair.from,site.zone), low=localClock(pair.to,site.zone);
  const times=element('span',high+' → '+low+(pair.nextDay?' (+1 day)':''));
  target.replaceChildren(element('strong',(pair.mm/1000).toFixed(3)+' m'),tube,times,element('b',elapsed(pair)));
}
function receipt(site,pair) {
  const p=element('p');
  const ref=element('a',site.name+', '+site.province+' · CHS '+site.code);
  ref.href='https://tides.gc.ca/en/stations/'+site.code;
  p.append(ref,element('br'));
  if(pair)p.append(pair.high.toFixed(3)+' m high − '+pair.low.toFixed(3)+' m low = ');
  p.append(summary(pair,site.zone));
  return p;
}
function render(changed=false) {
  for(const item of left.options)item.disabled=item.value===right.value;
  for(const item of right.options)item.disabled=item.value===left.value;
  const [a,b]=[lookup(left.value),lookup(right.value)];
  const day=days.indexOf(date.value), x=a.days[day], y=b.days[day];
  const scale=Math.max(1000, Math.ceil(Math.max(x?.mm||0,y?.mm||0)/1000)*1000);
  diagram('fall-a',a,x,scale);
  diagram('fall-b',b,y,scale);
  const difference=x&&y?Math.abs(x.mm-y.mm):null;
  get('fall-answer').textContent=difference===null?'No complete comparison.':difference===0?'Equal predicted drops.':
    (difference/1000).toFixed(3)+' m more at '+(x.mm>y.mm?a.name:b.name);
  get('fall-source').replaceChildren(receipt(a,x),receipt(b,y));
  const url=new URL(location.href);
  url.searchParams.set('falls',a.id+','+b.id);
  url.searchParams.set('high',date.value);
  url.hash='falls';
  if(changed)history.replaceState(null,'',url);
  get('share-fall').href='?falls='+a.id+','+b.id+'&high='+date.value+'#falls';
}
for(const input of [date,left,right])input.onchange=()=>render(true);
get('next-fall').onclick=()=>{
  const index=pairs.findIndex(([a,b])=>a===left.value&&b===right.value);
  [left.value,right.value]=pairs[(index+1)%pairs.length];
  render(true);
};
render();
get('fall-opening').hidden=true;
get('fall-live').hidden=false;
