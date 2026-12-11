import companies from './companies.json' with {type:'json'};
import {stockScore,stockSamples,stockRevealIndex,stockBounds,currencyBounds} from '../public/stock-rules.js';
const pairs={GBP:'pound sterling',USD:'US dollar',JPY:'Japanese yen',CHF:'Swiss franc',CAD:'Canadian dollar',AUD:'Australian dollar',SEK:'Swedish krona',NZD:'New Zealand dollar'};
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const offset=(day,n)=>new Date(Date.parse(day+'T00:00Z')+86400000*n).toISOString().slice(0,10);
export const londonDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());

export function sample(rows,day,currency){
  const start=offset(day,-365),end=offset(day,-1);
  const sorted=[...new Map(rows.filter(([d,v])=>d>=start&&d<=end&&Number.isFinite(v)&&v>0))].sort(([a],[b])=>a.localeCompare(b));
  if(sorted.length<190||sorted[0][0]>offset(start,10)||sorted.at(-1)[0]<offset(end,-10))throw Error('Incomplete chart');
  const selected=Array.from({length:stockSamples},(_,i)=>sorted[Math.round(i*(sorted.length-1)/(stockSamples-1))]);
  return {dates:selected.map(([d])=>d),actual:selected.map(([,v])=>currency?v:Math.round((v/sorted[0][1]-1)*1000)/10)};
}
async function load(symbol,day,currency,env){
  const start=offset(day,-365),end=offset(day,-1);
  const url=new URL(currency?'https://data-api.ecb.europa.eu/service/data/EXR/D.'+symbol+'.EUR.SP00.A':'https://api.twelvedata.com/time_series');
  url.search=new URLSearchParams(currency?{format:'csvdata',detail:'dataonly',startPeriod:start,endPeriod:end}:{symbol,interval:'1day',adjust:'splits',start_date:start,end_date:end,outputsize:'366',apikey:env.TWELVE_DATA_API_KEY});
  const response=await fetch(url,{signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error('Feed unavailable');
  if(currency){
    const [head,...lines]=(await response.text()).trim().replace(/"/g,'').split(/\r?\n/);
    const cols=head.split(','),d=cols.indexOf('TIME_PERIOD'),p=cols.indexOf('OBS_VALUE');
    return sample(lines.map(line=>line.split(',')).map(row=>[row[d],Number(row[p])]),day,true);
  }
  const feed=await response.json();
  if(feed.meta?.currency!=='USD'||feed.meta?.symbol!==symbol)throw Error('Unexpected instrument');
  return sample(feed.values.map(v=>[v.datetime,Number(v.close)]),day,false);
}
export class MarketDay{
  constructor(state,env){
    this.db=state.storage.sql;this.env=env;this.loading=new Map();
    this.db.exec('CREATE TABLE IF NOT EXISTS charts(symbol TEXT PRIMARY KEY,data TEXT)');
    this.db.exec('CREATE TABLE IF NOT EXISTS picks(symbol TEXT,player TEXT,data TEXT,PRIMARY KEY(symbol,player))');
  }
  async chart(symbol,day,currency){
    const cached=this.db.exec('SELECT data FROM charts WHERE symbol=?',symbol).toArray()[0];
    if(cached)return JSON.parse(cached.data);
    if(!this.loading.has(symbol))this.loading.set(symbol,load(symbol,day,currency,this.env).then(data=>{
      this.db.exec('INSERT INTO charts VALUES(?,?)',symbol,JSON.stringify(data));return data;
    }).finally(()=>this.loading.delete(symbol)));
    return this.loading.get(symbol);
  }
  async fetch(req){
    const url=new URL(req.url),day=url.searchParams.get('day'),currency=url.pathname==='/api/currency';
    const round=Number(url.searchParams.get('round')||0);
    if(!Number.isInteger(round)||round<0||round>(currency?0:2))return json({error:'Unknown chart.'},400);
    const token=req.headers.get('x-backit-token')||'';
    if(!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(token))return json({error:'Reload the game to play.'},401);
    const pool=Object.keys(currency?pairs:companies),index=Math.floor(Date.parse(day)/86400000);
    const symbol=pool[(index+round)%pool.length],id=day+'/'+symbol;
    if(!currency&&!this.env.TWELVE_DATA_API_KEY)return json({error:'Stock Graph is waiting for its price feed. Currency Graph is available in Games.'},503);
    try{
      const {actual,dates}=await this.chart(symbol,day,currency),visible=actual.slice(0,stockRevealIndex+1);
      const bounds=currency?currencyBounds(visible):stockBounds(visible);
      if(req.method==='POST'){
        const body=await req.json().catch(()=>({}));
        if(body?.id!==id)return json({error:'A new chart is ready. Open the game again.'},409);
        if(!Array.isArray(body.guess)||body.guess.length!==stockSamples-visible.length||body.guess.some(n=>!Number.isFinite(n)||n<bounds.min||n>bounds.max))return json({error:'Draw the complete line first.'},400);
        this.db.exec('INSERT OR IGNORE INTO picks VALUES(?,?,?)',symbol,token,JSON.stringify(body.guess));
      }
      const pick=this.db.exec('SELECT data FROM picks WHERE symbol=? AND player=?',symbol,token).toArray()[0];
      let result=null;
      if(pick){
        const guess=JSON.parse(pick.data),scale=a=>currency?a.map(v=>100*(v/actual[0]-1)):a;
        result={...stockScore(scale(actual),scale(guess),currency?4:22),actual:actual.slice(visible.length),guess};
        if(!currency){
          const after=Number(url.searchParams.get('after')||0);
          if(!Number.isSafeInteger(after)||after<0)return json({error:'Invalid page.'},400);
          const rows=this.db.exec('SELECT rowid,data FROM picks WHERE symbol=? AND rowid>? ORDER BY rowid LIMIT 51',symbol,after).toArray();
          result.lines=rows.slice(0,50).map(row=>JSON.parse(row.data));
          result.after=rows.length>50?rows[49].rowid:null;
          result.company=companies[symbol];
        }
      }
      if(req.method==='POST')return json(result);
      return json({available:true,challenge:{id,symbol:currency?'EUR/'+symbol:symbol,name:currency?'Euro / '+pairs[symbol]:companies[symbol].name,round,clue:!currency&&companies[symbol].clueDate<=dates[stockRevealIndex]?{event:companies[symbol].event,url:companies[symbol].url,plan:companies[symbol].plan,planSource:companies[symbol].planSource}:null,kind:currency?'currency':'stock',dates,visible,result}});
    }catch{return json({error:'Could not load a full year of prices. Try again shortly.'},503);}
  }
}
