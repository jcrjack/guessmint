import {scheduledQuestions} from './daily-calendar.js';
import {localPool,shuffled,settle,closeAnswers,answerChoices} from './market.js';

export function mixedDeck(seed){
  const categories=new Set();
  return shuffled(seed,localPool).filter(id=>{
    const category=localPool.find(q=>q.id===id).category;
    if(categories.has(category))return false;
    categories.add(category);return true;
  }).slice(0,5);
}

export function mixPanel({day,paid,read,write,escape}){
  const key='cureo:mix:'+(paid?'unlimited':day);
  const fresh=()=>({deck:paid?mixedDeck(crypto.randomUUID()):day==='2026-12-10'?['wide-planets','wide-primes','wide-states','wide-bond','wide-f1']:scheduledQuestions(day),picks:[],reveal:false});
  let state=read(key,null)??fresh();
  const panel=document.createElement('section');panel.className='group-block';
  function display(){
    write(key,state);
    const n=state.picks.length,score=state.picks.reduce((sum,p)=>sum+p.gain,0);
    if(n===5&&!state.reveal){
      const best=state.picks.reduce((a,b)=>a.gain>=b.gain?a:b);
      panel.innerHTML='<h3>Five topics complete</h3><p>'+score+'/500 points. '+(best.gain?'Your best pick was '+escape(best.name)+' (+'+best.gain+').':'You explored all five topics.')+'</p>'+
        (paid?'<button class="secondary">Play another mix</button>':'<p>Come back after midnight UK time for five fresh rounds.</p>');
      if(paid)panel.querySelector('button').onclick=()=>{state=fresh();display();};return;
    }
    const index=state.reveal?n-1:n,id=state.deck[index],q=localPool.find(v=>v.id===id),tiers=answerChoices(id);
    panel.innerHTML='<span class="category">'+(paid?'Unlimited Mix':'Daily Mix')+' · '+(index+1)+'/5 · '+escape(q.category)+'</span><h3>'+escape(q.text)+'</h3>';
    if(state.reveal){
      const pick=state.picks.at(-1);
      panel.innerHTML+='<p>'+escape(pick.name)+' · +'+pick.gain+' points</p><p>A familiar pick: '+escape(tiers[0].answers[0])+'. A deeper cut: '+escape(tiers.at(-1).answers[0])+'.</p><button class="primary">'+(n===5?'See my score':'Next topic')+'</button>';
      panel.querySelector('button').onclick=()=>{state.reveal=false;display();};return;
    }
    panel.innerHTML+='<p>'+q.groups.flat().length+' possible answers. Familiar picks score too. Take your time.</p><form><label>Your answer <input required maxlength="100" autocomplete="off"></label><div class="actions"><button class="primary">Check answer</button><button type="button" class="secondary">Skip</button></div><output aria-live="polite"></output></form>';
    const form=panel.querySelector('form');
    const finish=(name,gain)=>{state.picks.push({name,gain});state.reveal=true;display();};
    form.onsubmit=e=>{e.preventDefault();e.stopPropagation();
      const value=form.querySelector('input').value.trim(),hit=settle(id,100,value);
      if(hit.kind==='hit'){finish(hit.matched,hit.gain);return;}
      const suggestions=closeAnswers(id,value);form.querySelector('output').textContent=suggestions.length?'Did you mean '+suggestions.join(' or ')+'? Try that spelling.':'Try another answer, or skip to see examples.';
    };
    form.querySelector('[type=button]').onclick=()=>finish('Skipped',0);
  }
  display();return panel;
}
