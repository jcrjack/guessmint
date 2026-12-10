import {reviewStocks} from './chart-review.js';
import {currencyBounds,stockBounds,stockRevealIndex,stockSamples,stockScore} from './stock-rules.js';

let stockState;
const stockFormat=value=>(value>0?'+':'')+Math.round(value)+'%';
const stockDate=value=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));

export function showStockGame(mount,{api,day,unlimited,escape,share,currency=false}) {
  const session={mount,api,day,unlimited,escape,share,challenge:null,guess:[],result:null,scores:[]};
  stockState=session;
  mount.innerHTML=`<h2 tabindex="-1">${currency?'Currency Graph':'Stock Graph'}</h2><p>Loading the daily chart…</p>`;
  void (async ()=>{
    try {
      const market=await api(currency?'currency':'stocks');
      if (stockState!==session || !mount.isConnected) return;
      session.market=market;
      if (market.available && market.challenge) return stockRound(session,market.challenge);
    } catch(error) {
      if(stockState!==session || !mount.isConnected)return;
      mount.innerHTML='<h2>'+ (currency?'Currency Graph':'Stock Graph')+'</h2><p>'+escape(error.message)+'</p><button class="secondary" data-page="'+(currency?'currency':'stock')+'">Retry</button>';
      return;
    }
    mount.textContent='Today’s chart is unavailable.';
  })();
}

function stockRound(session,challenge) {
  const {mount,escape}=session;
  session.challenge=challenge;
  session.guess=challenge.result?.guess??[];
  session.result=challenge.result??null;
  const sample=challenge.dates;
  const currency=challenge.kind==='currency';
  mount.innerHTML=`<div class="stock-heading"><div><span class="category">${currency?escape(challenge.symbol):'Stock '+(challenge.round+1)+' of 3 · '+escape(challenge.symbol)}</span>
    <h2 tabindex="-1">${escape(challenge.name)}</h2></div><span class="stock-dates">${stockDate(sample[0])} – ${stockDate(sample.at(-1))}</span></div>
    <p>${currency?'How much was €1 worth? Draw the missing exchange rate from the end of the visible line to the right edge.':'Draw the missing price trend from the opening stretch through the latest close in today’s challenge.'}</p>
    ${challenge.clue?`<details><summary>Read the company clues</summary><p>${escape(challenge.clue.event)} <a href="${escape(challenge.clue.url)}">Product announcement</a></p><p>${escape(challenge.clue.plan)} <a href="${escape(challenge.clue.planSource)}">Investment plan</a></p></details>`:''}
    <div class="stock-chart" role="group" aria-label="Draw the missing trend"><canvas aria-label="Chart with the opening stretch visible"></canvas></div>
    <div class="stock-legend"><span>${currency?'Known rates':'Known prices'}</span><span>Your line</span><span class="actual-key" hidden>${currency?'Actual rates':'Actual prices'}</span></div>
    <details class="stock-keys"><summary>Draw with the keyboard</summary>
      <div class="stock-key-group"><label for="chart-week">Point</label><input id="chart-week" type="range" min="1" max="${stockSamples-stockRevealIndex-1}" value="1">
      <label for="chart-return">${currency?'Exchange rate':'Return'}</label><input id="chart-return" type="range" step="${currency?'0.00001':'1'}"><button type="button" class="secondary" data-stock="place">Set point</button></div><output></output></details>
    <p class="stock-result" role="status"></p>
    <div class="actions"><button type="button" class="primary" data-stock="submit" disabled>Reveal &amp; score</button><button type="button" class="secondary" data-stock="clear">Clear line</button><button type="button" class="primary" data-stock="share" hidden>Share score</button></div>
    ${currency?'<small class="stock-source">Source: ECB statistics. Rates quoted per euro. Chart displays selected published observations.</small>':'<small class="stock-source">Split-adjusted daily closes · Twelve Data</small>'}
    ${!currency&&!challenge.demo&&session.market?.companies?.length?`<div class="stock-extras"><label for="chart-company">Unlimited company charts</label>
      ${session.unlimited?'<select id="chart-company"></select><button class="secondary" type="button" data-stock="extra">Open chart</button>':'<button class="secondary" data-page="unlimited">Explore Unlimited</button>'}</div>`:''}`;
  const canvas=mount.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx)return;
  const result=mount.querySelector('.stock-result');
  const submit=mount.querySelector('[data-stock=submit]');
  const clear=mount.querySelector('[data-stock=clear]');
  const shareButton=mount.querySelector('[data-stock=share]');
  const point=mount.querySelector('#chart-week');
  const slider=mount.querySelector('#chart-return');
  const keyboard=mount.querySelector('.stock-keys');
  const bounds=currency?currencyBounds(challenge.visible):stockBounds(challenge.visible);
  const labelValue=currency?value=>value.toFixed(value>=10?2:4):stockFormat;
  let pending=false;
  session.hideCrowd=false;
  const resolution=currency?1e5:10;
  slider.min=bounds.min;
  slider.max=bounds.max;
  slider.value=Math.round(challenge.visible.at(-1)*resolution)/resolution;
  let drag=null;
  const marks=new Map();
  const last=stockSamples-1;
  const initial=challenge.visible.at(-1);
  const select=mount.querySelector('#chart-company');
  for(const company of session.market?.companies??[]) if(select && company.symbol!==challenge.symbol) select.add(new Option(company.name,company.symbol));

  function plot() {
    const ratio=window.devicePixelRatio||1;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if (!width || !height) return;
    const backingWidth=Math.round(width*ratio),backingHeight=Math.round(height*ratio);
    if(canvas.width!==backingWidth || canvas.height!==backingHeight){canvas.width=backingWidth;canvas.height=backingHeight;}
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const left=currency?62:49,right=width-15,top=17,bottom=height-29;
    const x=index=>left+index*(right-left)/last;
    const y=value=>Math.max(top,Math.min(bottom,bottom-(value-bounds.min)*(bottom-top)/(bounds.max-bounds.min)));
    ctx.fillStyle='#dbeac612';ctx.fillRect(x(stockRevealIndex),top,right-x(stockRevealIndex),bottom-top);
    ctx.font='600 11px Nunito, system-ui, sans-serif';ctx.textBaseline='middle';
    for(let i=0;i<=4;i++){
      const value=bounds.min+i*(bounds.max-bounds.min)/4;
      ctx.strokeStyle='#544f45';ctx.fillStyle='#e1dccf';ctx.beginPath();
      ctx.moveTo(left,y(value));ctx.lineTo(right,y(value));ctx.stroke();ctx.fillText(labelValue(value),3,y(value));
    }
    ctx.fillStyle='#e1dccf';ctx.fillText(stockDate(sample[0]),left,height-9);
    const finalLabel=stockDate(sample.at(-1));ctx.fillText(finalLabel,right-ctx.measureText(finalLabel).width,height-9);
    const drawLine=(series,index,colour)=>{
      if(series.length<2)return;
      ctx.beginPath();ctx.strokeStyle=colour;ctx.lineWidth=2.6;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.moveTo(x(index),y(series[0]));
      for(let i=1;i<series.length;i++)ctx.lineTo(x(index+i),y(series[i]));
      ctx.stroke();
    };
    drawLine(challenge.visible,0,'#f5edde');
    if(!session.hideCrowd)for(const line of session.result?.lines??[])drawLine([initial,...line],stockRevealIndex,'rgba(213,168,237,.35)');
    drawLine([initial,...session.guess],stockRevealIndex,'#f0c787');
    if(session.result)drawLine([initial,...session.result.actual],stockRevealIndex,'#afe593');
  }

  function updateGuess() {
    const entries=[[stockRevealIndex,initial],...[...marks].sort(([a],[b])=>a-b)];
    const guess=[];
    for(let i=1;i<entries.length;i++){
      const [first,a]=entries[i-1], [end,b]=entries[i];
      for(let j=first+1;j<=end;j++)guess.push(Math.round((a+(b-a)*(j-first)/(end-first))*resolution)/resolution);
    }
    session.guess=guess;
    submit.disabled=guess.length!==last-stockRevealIndex;
    plot();
  }

  function paintPointer(event) {
    const rect=canvas.getBoundingClientRect();
    const left=currency?62:49;
    const x=(event.clientX-rect.left-left)/(rect.width-left-15);
    const y=(event.clientY-rect.top-17)/(rect.height-46);
    const index=Math.max(stockRevealIndex,Math.min(last,Math.round(x*last)));
    const value=bounds.max-Math.max(0,Math.min(1,y))*(bounds.max-bounds.min);
    if(index>stockRevealIndex && (!drag || index>=drag.index)){
      if(drag && index>drag.index) for(let i=drag.index+1;i<index;i++)marks.set(i,drag.value+(value-drag.value)*(i-drag.index)/(index-drag.index));
      marks.set(index,value);
      drag={index,value};
      updateGuess();
    }
  }
  canvas.addEventListener('pointerdown',event=>{
    if(pending || session.result || (event.pointerType==='mouse' && event.button!==0))return;
    canvas.setPointerCapture(event.pointerId);
    drag=null;
    paintPointer(event);
  });
  canvas.addEventListener('pointermove',event=>{
    if(canvas.hasPointerCapture(event.pointerId)&&!pending&&!session.result)paintPointer(event);
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  function updateKeyboard() {
    keyboard.querySelector('output').textContent=stockDate(sample[stockRevealIndex+Number(point.value)])+' · '+labelValue(Number(slider.value));
  }
  keyboard.addEventListener('input',updateKeyboard);
  keyboard.querySelector('button').addEventListener('click',()=>{
    if(pending||session.result)return;
    marks.set(stockRevealIndex+Number(point.value),Number(slider.value));
    point.value=Math.min(Number(point.max),Number(point.value)+1);
    updateKeyboard();
    updateGuess();
  });
  updateKeyboard();

  function reveal() {
    submit.hidden=clear.hidden=keyboard.hidden=true;
    shareButton.hidden=false;
    mount.querySelector('.actual-key').hidden=false;
    result.textContent=`${session.result.score}/100 · Typical error ${session.result.average}${currency?'% of the opening rate':' percentage points'}`;
    bounds.min=Math.min(bounds.min,...session.result.actual);
    bounds.max=Math.max(bounds.max,...session.result.actual);
    if(session.result.company)reviewStocks(mount,session,challenge,plot,stockRound);
    plot();
  }
  clear.addEventListener('click',()=>{marks.clear();result.textContent='';updateGuess();});
  shareButton.addEventListener('click',()=>{
    const link=new URL('./',location.href);
    link.searchParams.set('game',currency?'currency':'stock');
    const chart=challenge.demo?'Practice chart':challenge.symbol;
    void session.share(`Cureo ${currency?'Currency Graph':'Stock Graph'} · ${chart}\n${session.result.score}/100 · Can you draw a closer line?`,link.href);
  });
  submit.addEventListener('click',async()=>{
    if(submit.disabled)return;
    pending=true;clear.disabled=true;
    const guess=session.guess.slice();
    submit.disabled=true;
    try {
      session.result=await session.api(currency?'currency':'stocks/submit?round='+challenge.round,{id:challenge.id,guess});
      session.guess=session.result.guess;
      reveal();
    } catch(error) { result.textContent=error.message;pending=false;clear.disabled=false;submit.disabled=false; }
  });
  mount.querySelector('[data-stock=extra]')?.addEventListener('click',async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try {const data=await session.api('stocks?symbol='+encodeURIComponent(select.value));if(mount.isConnected)stockRound(session,data.challenge);}
    catch(error){result.textContent=error.message;button.disabled=false;}
  });
  const resize=new ResizeObserver(()=>{
    if(!canvas.isConnected){resize.disconnect();return;}
    plot();
  });
  resize.observe(canvas);
  document.fonts.ready.then(()=>{if(canvas.isConnected)plot();});
  if(session.result)reveal();else plot();
}
