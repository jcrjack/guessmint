export function reviewStocks(mount,session,challenge,replot,nextRound) {
  const result=session.result,company=result.company,esc=session.escape;
  session.scores[challenge.round]=result.score;
  const latest=company.years.at(-1),prior=company.years.at(-2);
  const billions=v=>'$'+(v/1e9).toFixed(1)+'bn';
  const growth=(v,old)=>(100*(v/old-1)).toFixed(1)+'%';
  const panel=document.createElement('section');
  panel.innerHTML='<h3>How did everyone draw it?</h3><p>Player predictions appear in purple.</p><div class="actions"><button class="secondary" data-toggle>Hide player lines</button><button class="secondary" data-more>Load more lines</button></div>'+
    '<h3>Behind the line</h3><p>Price change over the chart: '+result.actual.at(-1)+'%. For the year ended '+esc(latest.end)+', revenue changed '+growth(latest.revenue,prior.revenue)+' and diluted earnings per share changed '+growth(latest.eps,prior.eps)+'.</p>'+
    '<table><thead><tr><th>Year ended</th><th>Revenue</th><th>Profit</th><th>Diluted EPS</th></tr></thead><tbody>'+company.years.map(y=>'<tr><td>'+esc(y.end)+'</td><td>'+billions(y.revenue)+'</td><td>'+billions(y.profit)+'</td><td>$'+y.eps.toFixed(2)+'</td></tr>').join('')+'</tbody></table>'+
    '<p>'+esc(company.event)+' <a href="'+esc(company.url)+'">Company announcement</a></p><p>'+(latest.investment?'Reported capital spending: '+billions(latest.investment)+'. ':'')+'<a href="'+esc(latest.source)+'">Annual filing and investment outlook</a></p><p role="status"></p>';
  mount.append(panel);
  const toggle=panel.querySelector('[data-toggle]'),more=panel.querySelector('[data-more]'),status=panel.querySelector('[role=status]');
  more.hidden=result.after===null;
  toggle.onclick=()=>{session.hideCrowd=!session.hideCrowd;toggle.textContent=session.hideCrowd?'Show player lines':'Hide player lines';replot();};
  more.onclick=async()=>{more.disabled=true;try{
    const page=await session.api('stocks?round='+challenge.round+'&after='+result.after);
    if(page.challenge.id!==challenge.id)throw Error('Today’s charts have changed. Reopen Stock Graph.');
    result.lines.push(...page.challenge.result.lines);result.after=page.challenge.result.after;more.hidden=result.after===null;replot();
  }catch(e){status.textContent=e.message;}finally{more.disabled=false;}};
  if(challenge.round===2){status.textContent='Three-stock average: '+Math.round(session.scores.reduce((sum,n)=>sum+n,0)/3)+'/100';return;}
  const next=document.createElement('button');next.className='primary';next.textContent='Play stock '+(challenge.round+2)+' of 3';panel.append(next);
  next.onclick=async()=>{next.disabled=true;try{
    const data=await session.api('stocks?round='+(challenge.round+1));
    if(data.challenge.id.split('/')[0]!==challenge.id.split('/')[0])throw Error('A new challenge has started. Reopen Stock Graph.');
    nextRound(session,data.challenge);
  }catch(e){status.textContent=e.message;next.disabled=false;}};
}
