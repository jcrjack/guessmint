import {Unzip, UnzipInflate, strFromU8} from 'fflate';
import companies from './companies.json' with {type:'json'};
import archive from './closing-prices.json' with {type:'json'};
import {stockScore, stockSamples, stockRevealIndex, stockBounds} from '../public/stock-rules.js';

const symbols = ['AAPL', 'MSFT', 'GOOGL', 'NVDA'];
const dataURL = 'https://www.kaggle.com/api/v1/datasets/download/unmoved/magnificent-7-past-10-years-prices-updated-daily';
const json = (body,status=200) => Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
const dayMS = 86400000;
export const londonDay = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(Date.now());

export function readArchive(bytes) {
  // Kaggle uses ZIP64. Limit the actual decoded bytes, including when sizes are unknown.
  const reader=new Unzip(file=>{
    if(file.name!=='mag7.csv')return;
    file.ondata=(error,chunk)=>{
      if(error)throw error;
      if(csv.length+chunk.length>1500000)throw Error('Oversized CSV');
      csv+=strFromU8(chunk);
    };
    file.start();
  });
  let csv='';
  reader.register(UnzipInflate);
  for(let i=0;i<bytes.length;i+=16384){
    reader.push(bytes.subarray(i,i+16384),i+16384>=bytes.length);
  }
  const [header,...lines] = csv.trim().split(/\r?\n/);
  const fields = header.split(',');
  const indices = symbols.map(symbol=>fields.indexOf(symbol));
  if(fields[0]!=='Date'||indices.includes(-1))throw Error('Missing company');
  return lines.map(line=>{
    const row=line.split(',');
    return [row[0],...indices.map(i=>Number(row[i]))];
  });
}

export function prepare(rows,day) {
  const history=rows.filter(([date,...prices])=>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && date<day && prices.length===symbols.length &&
    prices.every(value=>Number.isFinite(value)&&value>0)
  ).sort(([a],[b])=>a.localeCompare(b));
  const end=Date.parse(history.at(-1)?.[0]);
  const year=history.filter(row=>Date.parse(row[0])>=end-365*dayMS);
  if(year.length<230 || year.length>255 || end-Date.parse(year[0][0])<355*dayMS)throw Error('Incomplete year');
  for(let i=1;i<year.length;i++){
    const gap=Date.parse(year[i][0])-Date.parse(year[i-1][0]);
    if(gap<=0||gap>8*dayMS)throw Error('Missing or duplicate sessions');
  }
  const points=Array.from({length:stockSamples},(_,i)=>year[Math.round(i*(year.length-1)/(stockSamples-1))]);
  return Object.fromEntries(symbols.map((symbol,i)=>[symbol,{
    dates:points.map(row=>row[0]),
    actual:points.map(row=>Math.round((row[i+1]/points[0][i+1]-1)*1000)/10)
  }]));
}

async function dailyCharts(day) {
  try {
    const response=await fetch(dataURL,{signal:AbortSignal.timeout(8500)});
    if(!response.ok)throw Error('Feed unavailable');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length>3000000)throw Error('Unexpected archive size');
    const fresh=prepare(readArchive(bytes),day);
    if(fresh.AAPL.dates.at(-1)>=archive.at(-1)[0])return fresh;
  }catch{
    console.warn('Using the dated historical stock archive.');
  }
  return prepare(archive,day);
}

export class MarketDay {
  constructor(state) {
    this.db=state.storage.sql;
    this.db.exec('CREATE TABLE IF NOT EXISTS edition(id INTEGER PRIMARY KEY, charts TEXT NOT NULL)');
    this.db.exec('CREATE TABLE IF NOT EXISTS picks(symbol TEXT,player TEXT,data TEXT,PRIMARY KEY(symbol,player))');
  }
  async charts(day){
    const row=this.db.exec('SELECT charts FROM edition WHERE id=1').toArray()[0];
    if(row)return JSON.parse(row.charts);
    if(!this.loading){
      this.loading=dailyCharts(day).then(charts=>{
        this.db.exec('INSERT INTO edition VALUES(1,?)',JSON.stringify(charts));
        return charts;
      }).finally(()=>{this.loading=null;});
    }
    return this.loading;
  }
  async fetch(req){
    const url=new URL(req.url);
    const day=url.searchParams.get('day');
    const round=Number(url.searchParams.get('round')||0);
    const after=Number(url.searchParams.get('after')||0);
    if(!Number.isInteger(round)||round<0||round>2||!Number.isSafeInteger(after)||after<0)return json({error:'Unknown chart.'},400);
    const token=(req.headers.get('x-backit-token')||'').toLowerCase();
    if(!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(token))return json({error:'Reload the game to play.'},401);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+token));
    const player=Array.from(new Uint8Array(hash)).join('-');
    const symbol=symbols[(Math.floor(Date.parse(day)/dayMS)+round)%symbols.length];
    const company=companies[symbol];
    const id=day+'/'+symbol;
    const {actual,dates}=(await this.charts(day))[symbol];
    const visible=actual.slice(0,stockRevealIndex+1);
    if(req.method==='POST'){
      const body=await req.json().catch(()=>null);
      if(body?.id!==id)return json({error:'Today’s charts changed. Reopen Stock Graph.'},409);
      const bounds=stockBounds(visible);
      if(!Array.isArray(body.guess)||body.guess.length!==stockSamples-visible.length||
         body.guess.some(n=>!Number.isFinite(n)||n<bounds.min||n>bounds.max)){
        return json({error:'Complete the line first.'},400);
      }
      this.db.exec('INSERT OR IGNORE INTO picks VALUES(?,?,?)',symbol,player,JSON.stringify(body.guess));
    }
    const pick=this.db.exec('SELECT data FROM picks WHERE symbol=? AND player=?',symbol,player).toArray()[0];
    let result=null;
    if(pick){
      const guess=JSON.parse(pick.data);
      const others=this.db.exec('SELECT rowid,data FROM picks WHERE symbol=? AND player<>? AND rowid>? ORDER BY rowid LIMIT 51',symbol,player,after).toArray();
      result={...stockScore(actual,guess),guess,actual:actual.slice(visible.length),company,
        lines:others.slice(0,50).map(row=>JSON.parse(row.data)),
        after:others.length>50?others[49].rowid:null};
    }
    if(req.method==='POST')return json(result);
    const reports=company.years.filter(y=>Date.parse(y.end)+90*dayMS<=Date.parse(dates[stockRevealIndex]));
    const clue=company.clueDate<=dates[stockRevealIndex]?{
      reports,
      checkpoints:[23,35].map(index=>({index,low:Math.floor(actual[index]/10)*10})),
      event:company.event,url:company.url,plan:company.plan,planSource:company.planSource
    }:null;
    return json({available:true,challenge:{id,symbol,name:company.name,round,kind:'stock',dates,visible,result,clue}});
  }
}
