import {reviewStocks} from './chart-review.js';
import {stockBounds,stockRevealIndex,stockSamples,stockScore} from './stock-rules.js';

let stockState;
const stockFormat=value=>(value>0?'+':'')+Math.round(value)+'%';
const stockDate=value=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));

export function showStockGame(mount,{api,day,unlimited,escape,share}) {
  const session={mount,api,day,unlimited,escape,share,challenge:null,guess:[],result:null,scores:[]};
  stockState=session;
  mount.innerHTML=`<h2 tabindex="-1">Stock Graph</h2><p>Loading the daily chart…</p>`;
  void (async ()=>{
    try {
      const market=await api('stocks');
      if (stockState!==session || !mount.isConnected) return;
      session.market=market;
      if (market.available && market.challenge) return stockRound(session,market.challenge);
    } catch(error) {
      if(stockState!==session || !mount.isConnected)return;
      mount.innerHTML='<h2>'+ ('Stock Graph')+'</h2><p>'+escape(error.message)+'</p><button class="secondary" data-page="'+('stock')+'">Retry</button>';
      return;
    }
    mount.textContent='Today’s chart is unavailable.';
  })();
}

function briefing(c,esc){
  const profile={
    MSFT:['Microsoft sells software subscriptions like Microsoft 365 and rents computing power through Azure.','More Azure customers can lift sales. Building the data centres to serve them costs cash before those customers start paying.'],
    AAPL:['Apple sells iPhones, Macs and accessories, plus subscriptions like iCloud.','A new iPhone matters most if people upgrade. Subscriptions can keep money coming in even when people hold on to older phones.'],
    GOOGL:['Alphabet owns Google and YouTube. It sells advertising and cloud computing.','More searches can mean more ad sales. AI answers also cost money to run, so watch how much of each dollar of sales becomes profit.'],
    NVDA:['NVIDIA designs chips used in gaming and to train AI systems. Its customers include companies building data centres.','New chip orders can lift revenue quickly. A big customer delaying its spending could slow growth just as quickly.']
  }[c.symbol]||['',''];
  const clue=c.clue;
  const [before,now]=(clue?.reports||[]).slice(-2);
  const pct=n=>(n>0?'+':'')+n.toFixed(1)+'%';
  const money=n=>'$'+(n/1e9).toFixed(1)+'bn';
  const start=c.visible.at(-1);
  const change=(key)=>{const rate=100*(now[key]/before[key]-1);return Math.abs(rate)<.05?'held steady':(rate>0?'rose ':'fell ')+Math.abs(rate).toFixed(1)+'%'};
  const metrics=before?['revenue','profit','eps'].map((key,i)=>{
    const fmt=i===2?v=>'$'+v.toFixed(2):money;
    return '<div><dt>'+['Sales','Net profit','Profit per share'][i]+'</dt><dd>'+pct(100*(now[key]/before[key]-1))+'</dd><small>'+fmt(before[key])+' → '+fmt(now[key])+'</small></div>';
  }).join(''):'';
  const link=(url,title)=>'<a target="_blank" rel="noopener" href="'+esc(url)+'">'+title+'</a>';
  return `<section class="sg-file">
    <p>${profile[0]}</p>
    ${before?`<p class="sg-facts"><b>${before.end.slice(0,4)} → ${now.end.slice(0,4)}</b> · Sales ${change('revenue')}. Profit ${change('profit')}.</p>`:''}
    <details><summary>More clues about ${esc(c.name)}</summary>
    <p>${profile[1]}</p>
    ${metrics?`<small>Annual results · year ended ${stockDate(now.end)}</small><dl>${metrics}</dl>`:''}
    ${before?`<p>For every $100 in sales, ${esc(c.name)} kept $${(now.profit/now.revenue*100).toFixed(1)} in profit, compared with $${(before.profit/before.revenue*100).toFixed(1)} the year before. Profit per share spreads those earnings across shares, including potential new shares.</p>`:''}
    ${clue?`<p>${esc(clue.event)} ${link(clue.url,'Product news')}</p><p>${esc(clue.plan)} ${link(clue.planSource,'Investment plans')}</p>`:''}
    <p>Even strong results can send a share down if investors expected more. These figures give you background, not a rule for where to draw.</p></details>
    </section>
    <section class="sg-guide">
      <p>After three months, $100 in ${esc(c.name)} was worth <b>$${(100+start).toFixed(2)}</b>. Guess the next nine months.</p>
      <strong data-prompt aria-live="polite"></strong>
      <details class="tap-controls"><summary>Use three taps instead</summary>
      <div class="sg-picks">
        <button type="button" data-dir="1">↗ Up</button>
        <button type="button" data-dir="0">→ Flat</button>
        <button type="button" data-dir="-1">↘ Down</button>
      </div>
      <p data-tip></p></details>
    </section>`;
}

function stockRound(session,challenge) {
  const {mount,escape}=session;
  session.challenge=challenge;
  session.guess=challenge.result?.guess??[];
  session.result=challenge.result??null;
  const sample=challenge.dates;
  const hints=challenge.clue?.checkpoints??[];
  let shown=0;
  mount.innerHTML=`<div class="stock-heading"><div><span class="beta-tag">Beta</span> <span class="category">${'Stock '+(challenge.round+1)+' of 3 · '+escape(challenge.symbol)}</span>
    <h2 tabindex="-1">${session.result?escape(challenge.name)+' · Your result':'What happened to '+escape(challenge.name)+'’s share price?'}</h2></div><span class="stock-dates">${stockDate(sample[0])} – ${stockDate(sample.at(-1))}</span></div>
    ${briefing(challenge,escape)}
    <div class="stock-chart" role="group" aria-label="Draw the missing trend"><canvas aria-label="Chart with the opening stretch visible"></canvas></div>
    <div class="stock-legend"><span>Known prices</span><span>Your line</span><span class="actual-key" hidden>Actual prices</span></div>
    <div class="sg-tools">
      <button type="button" class="primary" data-stock="submit" disabled>Reveal my score</button>
      <button type="button" class="secondary" data-stock="clear">Start over</button>
      ${hints.length?'<button type="button" class="secondary" data-hint>Get a hint</button><div class="sg-hints" aria-live="polite"></div>':''}
      <button type="button" class="primary" data-stock="share" hidden>Share score</button>
    </div>
    <p class="stock-result" role="status"></p>
    <details class="stock-keys"><summary>Draw with the keyboard</summary>
      <div class="stock-key-group"><label for="chart-week">Point</label><input id="chart-week" type="range" min="1" max="${stockSamples-stockRevealIndex-1}" value="1">
      <label for="chart-return">Return</label><input id="chart-return" type="range" step="1"><button type="button" class="secondary" data-stock="place">Set point</button></div><output></output></details>
    ${'<small class="stock-source"><a href="https://www.kaggle.com/datasets/unmoved/magnificent-7-past-10-years-prices-updated-daily" target="_blank" rel="noopener">Historical prices from Kaggle</a> · 48 sampled trading days</small>'}
    <div class="stock-actions"></div>`;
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
  const bounds=stockBounds(challenge.visible);
  const labelValue=stockFormat;
  let pending=false;
  session.hideCrowd=false;
  const resolution=10;
  slider.min=bounds.min;
  slider.max=bounds.max;
  slider.value=Math.round(challenge.visible.at(-1)*resolution)/resolution;
  let drag=null;
  const marks=new Map();
  const last=stockSamples-1;
  const initial=challenge.visible.at(-1);
  const actions=mount.querySelector('.stock-actions');
  const finish=document.createElement('button');
  finish.className='secondary';
  finish.textContent='Extend line flat to the end';
  finish.hidden=true;
  actions.append(finish);
  finish.onclick=()=>{
    if(pending||session.result||!session.guess.length)return;
    marks.set(last,session.guess.at(-1));
    updateGuess();
  };

  const hint=mount.querySelector('[data-hint]');
  if(hint)hint.onclick=()=>{
    if(session.result||pending||shown>=hints.length)return;
    const {index,low}=hints[shown++];
    const row=document.createElement('span');
    row.textContent='Aim for the gold mark · '+stockDate(sample[index])+' · '+stockFormat(low)+' to '+stockFormat(low+10);
    mount.querySelector('.sg-hints').append(row);
    hint.textContent='Next hint';
    hint.hidden=shown===hints.length;
    plot();
  };

  let revealed = 1;
  function plot() {
    const ratio=window.devicePixelRatio||1;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if (!width || !height) return;
    const backingWidth=Math.round(width*ratio),backingHeight=Math.round(height*ratio);
    if(canvas.width!==backingWidth || canvas.height!==backingHeight){canvas.width=backingWidth;canvas.height=backingHeight;}
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const left=49,right=width-15,top=17,bottom=height-29;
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
    {
      for(const index of [11,23,35]){
        const month=new Intl.DateTimeFormat('en-GB',{month:'short',timeZone:'UTC'}).format(new Date(sample[index]+'T00:00:00Z'));
        const pos=x(index);
        ctx.fillStyle='#ffffff22';ctx.fillRect(pos,top,1,bottom-top);
        ctx.fillStyle='#e1dccf';
        if(width>=380||(index===23))ctx.fillText(month,pos-10,height-9);
        else ctx.fillText(month,pos-10,9);
      }
      if(!session.result)for(const {index,low} of hints.slice(0,shown)){
        ctx.fillStyle='#ffcb74';ctx.fillRect(x(index)-4,y(low+10),8,Math.max(2,y(low)-y(low+10)));
      }
    }
    const drawLine=(series,index,colour)=>{
      if(series.length<2)return;
      ctx.beginPath();ctx.strokeStyle=colour;ctx.lineWidth=2.6;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.moveTo(x(index),y(series[0]));
      for(let i=1;i<series.length;i++)ctx.lineTo(x(index+i),y(series[i]));
      ctx.stroke();
    };
    drawLine(challenge.visible,0,'#f5edde');
    if(!session.result){
      ctx.beginPath();ctx.fillStyle='#f5edde';ctx.arc(x(stockRevealIndex),y(initial),5,0,Math.PI*2);ctx.fill();
      if(!session.guess.length){
        ctx.fillStyle='#ffda94';
        ctx.font='bold 13px Nunito, sans-serif';
        ctx.fillText('Start here →',x(stockRevealIndex)-12,y(initial)-21);
        ctx.fillRect(right-2,top,3,bottom-top);
      }
    }
    if(!session.hideCrowd)for(const line of session.result?.lines??[])drawLine([initial,...line],stockRevealIndex,'rgba(213,168,237,.35)');
    drawLine([initial,...session.guess],stockRevealIndex,'#f0c787');
    if (session.result) {
      const actual = session.result.actual;
      const count = Math.ceil(actual.length * revealed);
      drawLine([initial, ...actual.slice(0, count)], stockRevealIndex, '#afe593');
    } else if (session.guess.length) {
      const end = stockRevealIndex + session.guess.length;
      ctx.beginPath();
      ctx.arc(x(end), y(session.guess.at(-1)), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffda94';
      ctx.fill();
    }
  }

  const prompt=mount.querySelector('[data-prompt]');
  const tip=mount.querySelector('[data-tip]');
  const picks=mount.querySelector('.sg-picks');
  const targets=[23,35,last];
  function guide(){
    const end=stockRevealIndex+session.guess.length;
    const step=targets.findIndex(i=>i>end);
    for(const button of picks.querySelectorAll('button'))button.disabled=step<0;
    const message = step < 0 ? 'Line complete! Reveal your score.' : 'Draw from the dot to the right edge.';
    if (prompt.textContent !== message) prompt.textContent = message;
    tip.textContent = step < 0 ? 'You can adjust your line on the chart.' :
      'Step '+(step+1)+' of 3 · Each tap draws three months.';
  }
  for(const button of picks.querySelectorAll('button'))button.onclick=()=>{
    if(pending||session.result)return;
    const next=targets.find(i=>i>stockRevealIndex+session.guess.length);
    if(next===undefined)return;
    const level=(session.guess.at(-1)??initial)+Number(button.dataset.dir)*10;
    marks.set(next,Math.max(bounds.min,Math.min(bounds.max,level)));
    updateGuess();
    if(submit.disabled===false)submit.focus?.({preventScroll:true});
  };
  function updateGuess() {
    const entries=[[stockRevealIndex,initial],...[...marks].sort(([a],[b])=>a-b)];
    const guess=[];
    for(let i=1;i<entries.length;i++){
      const [first,a]=entries[i-1], [end,b]=entries[i];
      for(let j=first+1;j<=end;j++)guess.push(Math.round((a+(b-a)*(j-first)/(end-first))*resolution)/resolution);
    }
    session.guess=guess;
    submit.disabled=guess.length!==last-stockRevealIndex;
    finish.hidden=!guess.length||!submit.disabled;
    guide();
    result.textContent=guess.length?'Your endpoint: '+stockFormat(guess.at(-1))+' on '+stockDate(sample[stockRevealIndex+guess.length]):'';
    plot();
  }

  function paintPointer(event) {
    const rect=canvas.getBoundingClientRect();
    const left=49;
    const x=(event.clientX-rect.left-left)/(rect.width-left-15);
    const y=(event.clientY-rect.top-17)/(rect.height-46);
    const index=event.clientX-rect.left>=rect.width-23?last:Math.max(stockRevealIndex,Math.min(last,Math.round(x*last)));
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

  function reveal(animate = false) {
    const guide=mount.querySelector('.sg-guide');
    if(guide)guide.hidden=true;
    if(hint)hint.hidden=true;
    const shownHints=mount.querySelector('.sg-hints');
    if(shownHints)shownHints.hidden=true;
    mount.querySelector('h2').textContent=challenge.name+' · Your result';
    submit.hidden=clear.hidden=keyboard.hidden=finish.hidden=true;
    shareButton.hidden=false;
    mount.querySelector('.actual-key').hidden=false;
    result.textContent=`${session.result.score}/100 · Your guess ended at ${stockFormat(session.guess.at(-1))}. The real price finished at ${stockFormat(session.result.actual.at(-1))} compared with the start of the year shown.`;
    bounds.min=Math.min(bounds.min,...session.result.actual);
    bounds.max=Math.max(bounds.max,...session.result.actual);
    if(session.result.company)reviewStocks(mount,session,challenge,plot,stockRound);
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = performance.now();
      function trace(now) {
        if (!canvas.isConnected) return;
        revealed = Math.max(0, Math.min(1, (now - start) / 800));
        plot();
        if (revealed < 1) requestAnimationFrame(trace);
      }
      trace(start);
    } else {
      plot();
    }
  }
  clear.addEventListener('click',()=>{marks.clear();result.textContent='';updateGuess();});
  shareButton.addEventListener('click',()=>{
    const link=new URL('./',location.href);
    link.searchParams.set('game','stock');
    const complete=session.scores.length===3;
    const chart=complete?'Three-stock average':challenge.symbol;
    const points=complete?Math.round(session.scores.reduce((a,b)=>a+b,0)/3):session.result.score;
    void session.share(`Cureo Stock Graph · ${chart}\n${points}/100 · Can you draw a closer line?`,link.href);
  });
  submit.addEventListener('click',async()=>{
    if(submit.disabled)return;
    pending=true;clear.disabled=true;
    const guess=session.guess.slice();
    submit.disabled=true;
    try {
      session.result=await session.api('stocks/submit?round='+challenge.round,{id:challenge.id,guess});
      session.guess=session.result.guess;
      reveal(true);
    } catch(error) { result.textContent=error.message;pending=false;clear.disabled=false;submit.disabled=false; }
  });
  const resize=new ResizeObserver(()=>{
    if(!canvas.isConnected){resize.disconnect();return;}
    plot();
  });
  resize.observe(canvas);
  document.fonts.ready.then(()=>{if(canvas.isConnected)plot();});
  if(session.result)reveal();else {guide();plot();}
}
