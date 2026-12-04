import {getStore} from '@netlify/blobs';
import {currencyBounds,stockRevealIndex,stockSamples,stockScore} from '../../public/stock-rules.js';

const pairs=[
  ['GBP','British pound'],['USD','US dollar'],['JPY','Japanese yen'],['CHF','Swiss franc'],
  ['CAD','Canadian dollar'],['AUD','Australian dollar'],['SEK','Swedish krona'],['NZD','New Zealand dollar']
];
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'});
const tokenPattern=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const getJSON=(store,key)=>store.get(key,{type:'json'});

export function parseRates(source) {
  const [head,...rows]=source.trim().split(/\r?\n/);
  const fields=head.split(',').map(value=>value.replace(/["\uFEFF]/g,''));
  const dateColumn=fields.indexOf('TIME_PERIOD');
  const valueColumn=fields.indexOf('OBS_VALUE');
  if(dateColumn<0||valueColumn<0) return [];
  const observations=new Map();
  for(const row of rows) {
    const cells=row.split(',').map(raw=>raw.replace(/"/g,'').trim());
    const date=cells[dateColumn],value=Number(cells[valueColumn]);
    if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(value)&&value>0) observations.set(date,value);
  }
  return [...observations].sort(([a],[b])=>a.localeCompare(b));
}

async function getPuzzle(store,day) {
  const key='chart/'+day;
  const saved=await getJSON(store,key);
  if(saved) return saved;
  const index=Math.floor(Date.parse(day+'T00:00:00Z')/86400000)%pairs.length;
  const [symbol,name]=pairs[index];
  const url=new URL('https://data-api.ecb.europa.eu/service/data/EXR/D.'+symbol+'.EUR.SP00.A');
  url.searchParams.set('format','csvdata');
  url.searchParams.set('detail','dataonly');
  url.searchParams.set('startPeriod','2026-01-01');
  url.searchParams.set('endPeriod',day);
  const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
  if(!response.ok) throw Error('Exchange rates unavailable.');
  const rates=parseRates(await response.text()).filter(([date])=>date<=day);
  if(rates.length<stockSamples) throw Error('Exchange-rate history is incomplete.');
  const selected=Array.from({length:stockSamples},(_,index)=>rates[Math.round(index*(rates.length-1)/(stockSamples-1))]);
  const candidate={id:day,symbol:'EUR/'+symbol,name:'Euro / '+name,kind:'currency',dates:selected.map(([date])=>date),actual:selected.map(([,value])=>value)};
  const {modified}=await store.setJSON(key,candidate,{onlyIfNew:true});
  return modified?candidate:await getJSON(store,key);
}

export default async function currency(request) {
  if(!['GET','POST'].includes(request.method)) return json({error:'Method not allowed.'},405);
  const cookie=request.headers.get('cookie')?.match(/(?:^|;\s*)guessmint_player=([^;]+)/)?.[1];
  const token=tokenPattern.test(cookie??'')?cookie:request.headers.get('x-backit-token');
  if(!tokenPattern.test(token??'')) return json({error:'Open Currency Graph in Curio to play.'},401);
  try {
    const day=dayFormat.format(Date.now());
    const userKey=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token.toLowerCase()))).toString('hex');
    const attempt='result/'+day+'/'+userKey;
    const store=getStore({name:'curio-currency',consistency:'strong'});
    const chart=await getPuzzle(store,day);
    const saved=await getJSON(store,attempt);
    const {actual,...challenge}=chart;
    const visible=actual.slice(0,stockRevealIndex+1);
    if(request.method==='GET')return json({available:true,challenge:{...challenge,visible,result:saved}});
    if(saved) return json(saved);
    const raw=await request.text();
    if(raw.length>1600)return json({error:'The drawing is too large.'},413);
    let body;
    try {body=JSON.parse(raw);} catch {return json({error:'The drawing could not be read.'},400);}
    if(body?.id!==day) return json({error:'Open today’s new chart before submitting.'},409);
    const guess=body.guess;
    const bounds=currencyBounds(visible);
    if(!Array.isArray(guess)||guess.length!==stockSamples-stockRevealIndex-1||guess.some(value=>
      !Number.isFinite(value)||value<bounds.min||value>bounds.max)) return json({error:'Draw the complete line before submitting.'},400);
    const scaled=values=>values.map(value=>(value/actual[0]-1)*100);
    const result={...stockScore(scaled(actual),scaled(guess),4),guess,actual:actual.slice(stockRevealIndex+1)};
    const {modified}=await store.setJSON(attempt,result,{onlyIfNew:true});
    return json(modified?result:await getJSON(store,attempt));
  } catch(error) {
    console.error('Currency Graph unavailable:',error.message);
    return json({error:'Currency Graph is temporarily unavailable. Try again shortly.'},503);
  }
}
