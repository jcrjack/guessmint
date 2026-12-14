import { answerChoices, dailyDeck, dailyEdition, dateKey, legacyTiers, midnight, publicPrompt, questionInventory, rank, resolveSubmission, roundTime, shuffled, startingCash, tiers, localPool } from './market.js';
import { showStockGame } from './stock.js';

const byId = id => document.getElementById(id);
const game = byId('game');
const rail = byId('rail');
const memory = new Map();
const streakKey='curio:daily-completions';
const invite = new URL(location.href).searchParams.get('room')?.toUpperCase().slice(0,5) ?? '';
const unlimitedLink=new URL(location.href).searchParams.get('unlimited');
const prefilledPromo=new URL(location.href).searchParams.get('promo')?.slice(0,32) ?? '';
const checkoutReturn=unlimitedLink==='return';
const requestedGame=new URL(location.href).searchParams.get('game');
let page=checkoutReturn||unlimitedLink==='1'?'unlimited':invite?'multi':requestedGame==='currency'?'stock':['stock','daily'].includes(requestedGame)?requestedGame:'games';
let unlimited=null;
let practice=null;
const categoryNames={geography:'Geography',sports:'Sports','films-tv':'Films & TV',gaming:'Gaming'};
let online = false;
let inventory=questionInventory();
let key = dateKey();
let daily = readDaily();
let room = null;
let multiplayerAccess=null;
let roomAccessError='';
let local = null;
let board={leaders:[],total:0,you:null};
let dailyReveal = null;
let busy = false;
let offset = 0;
let dailyOffset = 0;
let quoteChart = null;
let opening = true;
const browserToken = read('rallybell:v1:token',null) ?? globalThis.crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,n => (Number(n) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(n) / 4).toString(16));
write('rallybell:v1:token',browserToken);

function read(storageKey,fallback) {
  try { return JSON.parse(localStorage.getItem(storageKey)) ?? memory.get(storageKey) ?? fallback; }
  catch { return memory.get(storageKey) ?? fallback; }
}

function write(storageKey,value) {
  memory.set(storageKey,value);
  try { localStorage.setItem(storageKey,JSON.stringify(value)); } catch {}
}

function daysAgo(day,offset) {
  return new Date(Date.parse(day+'T00:00:00Z')-offset*86400000).toISOString().slice(0,10);
}

function currentStreak() {
  const saved=read(streakKey,[]);
  const stored=Array.isArray(saved)?saved:[];
  const completed=new Set(stored);
  if(daily.index===5) {
    completed.add(key);
    if(!stored.includes(key)) write(streakKey,[...completed].sort().slice(-366));
  }
  const start=completed.has(key)?0:1;
  let count=0;
  while(completed.has(daysAgo(key,count+start))) count++;
  return count;
}

function dailyStorage(kind) {
  const edition=dailyEdition(key);
  return 'rallybell:'+(edition==='rally1'?'v1':edition)+':'+kind+':'+key;
}

function readDaily() {
  const saved = read(dailyStorage('daily'),{balance:startingCash,trades:[]});
  return {...saved,key,index:saved.trades.length, question:saved.deadline ? dailyQuestion(saved.trades.length) : null};
}

function offlineDeck() {
  return read(dailyStorage('deck'),null) ?? dailyDeck(key);
}

function dailyQuestion(index) {
  const id = offlineDeck()[index];
  return id ? publicPrompt(id) : null;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function api(path,body,signal) {
  const response = await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',signal,
    headers:{'x-backit-token':browserToken,...(body ? {'content-type':'application/json'} : {})},
    body:body ? JSON.stringify(body) : undefined});
  const data = await response.json().catch(()=>null);
  if (!data) throw new Error('The game service could not complete this request. Please try again.');
  if (!response.ok) {
    const failure=new Error(data.error ?? 'Could not reach the market.');
    failure.status=response.status;
    throw failure;
  }
  return data;
}

function rvalue(value) {
  return (value > 0 ? '+' : '')+String(value).replace('-', '−');
}

function focusGame(target='h2') {
  game.querySelector(target)?.focus();
}

function note(message) {
  byId('status').textContent = message;
}

function showRetry() {
  if (!byId('answer')) render();
  const input=byId('answer');
  if (!input) return;
  input.value='';
  input.setAttribute('aria-invalid','true');
  input.focus();
  note('Incorrect. Enter another answer before time runs out.');
}

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2});
function cash(value) { return usd.format(value); }
function cashChange(value) { return (value<0?'−':value>0?'+':'')+cash(Math.abs(value)); }
function portfolioReturn(value) { return Math.round((value-startingCash)*1000/startingCash)/10; }

function summary(values,label='Round progress',cursor=values.length) {
  const marks = Array.from({length:5},(_,i)=> {
    const kind = values[i]?.kind;
    return `<span class="${kind ?? (i===cursor?'here':'')}"></span>`;
  }).join('');
  return `<div class="segments" role="img" aria-label="${label}">${marks}</div>`;
}

function renderRail() {
  const localPlayer = local?.players[local.turn];
  const value = page==='unlimited' ? practice?.balance ?? startingCash : page==='daily' ? daily.balance : (page==='multi' ? (room?.balance ?? localPlayer?.balance ?? startingCash) : startingCash);
  const change = portfolioReturn(value);
  const progress = page==='daily' ? summary(daily.trades,`${daily.index} of 5 rounds complete`) : '';
  const returns = page==='multi' && room?.legacy ? legacyTiers : tiers;
  rail.innerHTML = `<section class="rail-card balance-card"><div class="micro">${page==='multi' && localPlayer?'PORTFOLIO · '+escapeHtml(localPlayer.name):'PORTFOLIO VALUE'}</div>
    <div class="row portfolio"><div><b>${cash(value)}</b></div><strong class="change ${change<0?'negative':''}">${rvalue(change)}%</strong></div>
    ${progress}${page==='daily' ? '<p class="day-reset">Next market in <strong class="timer" id="daily-clock">—</strong></p>' : ''}</section>
    <section class="rail-card watch-card"><div class="micro">ANSWER RETURNS</div><div class="watches">${returns.map(tier=>`<div class="watch"><span>${tier.label}</span><b>+${tier.gain}%</b></div>`).join('')}</div></section>`;
}

function renderRanking(rows,limit=12) {
  return `<ol class="podium">${rows.slice(0,limit).map(entry=>`<li class="${entry.you?'you':''}"><span>#${entry.place}</span><strong>${escapeHtml(entry.name)}${entry.you?' (you)':''}</strong><span>${cash(entry.balance)}</span></li>`).join('')}</ol>`;
}

function tradeForm(balance,kind) {
  const legacy=kind==='online' && room?.legacy;
  return `<form id="trade" data-form="${kind}" class="trade-fields">
    <div class="field"><label for="answer">Your answer</label><input id="answer" name="answer" placeholder="Type any correct answer" maxlength="90" autocomplete="off" aria-describedby="status" required></div>
    <div class="order-ticket"><span>${legacy?'Round investment':'Return applies to your full portfolio'}</span><strong>${cash(legacy?Math.min(100,balance):balance)}</strong></div>
    <div class="actions"><button class="primary" type="submit">Check answer</button><button class="secondary" type="button" data-act="pass">Sit out</button></div>
  </form>`;
}

function confirmationMarkup(confirmation) {
  return `<section class="confirmation" aria-labelledby="confirmation-title">
    <h3 id="confirmation-title" tabindex="-1">Did you mean…?</h3>
    <p>You entered <strong>${escapeHtml(confirmation.answer)}</strong>. Confirm a spelling before it’s scored.</p>
    <div class="actions">${confirmation.options.map((answer,index)=>
      `<button class="primary" type="button" data-act="confirm" data-choice="${index}">${escapeHtml(answer)}</button>`
    ).join('')}<button class="secondary" type="button" data-act="confirm" data-choice="-1">Try another answer</button></div>
  </section>`;
}

function activeTrade(balance,kind,confirmation) {
  return confirmation ? confirmationMarkup(confirmation) : tradeForm(balance,kind);
}

function answersMarkup(answers,expanded=true) {
  const isOpen=answers.some(entry=>entry.examples);
  const total=answers.reduce((sum,entry)=>sum+entry.answers.length,0);
  return `<details class="examples" ${expanded&&total<=20?'open':''}><summary>${isOpen?'Example answers and returns':'All '+total+' correct answers and returns'}</summary><ul>${answers.map(entry=>`<li><strong>${entry.label} +${entry.gain}%</strong> · ${escapeHtml(entry.answers.join(', '))}</li>`).join('')}</ul></details>`;
}

function reviewMarkup(rounds) {
  return `<section class="review" aria-label="Round review"><h3>Review the answers</h3>${rounds.map((round,index)=>
    `<div class="review-round"><p>${index+1}. ${escapeHtml(round.question?.text ?? 'Round '+(index+1))}</p>${answersMarkup(round.answers,false)}</div>`
  ).join('')}</section>`;
}

function quoteMarkup(result) {
  const gain=result.kind==='hit' ? result.gain : 0;
  const tier=result.kind==='hit' ? result.tier : -1;
  const settle=tier>=0 && !reduceMotion.matches;
  return `<section class="trade-quote ${gain<0?'quote-loss':''}" aria-label="Rarity and return" tabindex="-1">
    <div class="quote-meta"><span>MARKET REVEAL</span><strong class="quote-meter">${settle?'Calculating…':rvalue(gain)+'%'}</strong></div>
    <canvas id="quote-chart" data-gain="${gain}" data-tier="${tier}" data-legacy="${!!result.legacy}" aria-hidden="true"></canvas>
    <div class="quote-caption" aria-hidden="true"><span>Opening bell</span><span>Closing price</span></div>
  </section>`;
}

function revealMarkup(result,answers) {
  const headline = result.kind==='hit' ? result.label+' · '+escapeHtml(result.matched) :
    ({miss:'Incorrect answer',timeout:'Time’s up',pass:'You sat out'}[result.kind]);
  const explanation = result.kind==='hit'
    ? (result.corrected ? 'Spelling corrected. ' : '') + '+'+result.gain+(result.legacy?'% on your investment.':'% on your full portfolio.')+
      (result.sample ? ' '+result.previousPicks+' of '+result.sample+' past correct picks chose this answer.' : '')
    : ({miss:'That answer doesn’t fit this prompt.',timeout:'Time ran out before you found a correct answer. Your balance stays the same.'}[result.kind] ?? '');
  return `${quoteMarkup(result)}<div class="feedback quote-result ${result.kind}" tabindex="-1"><div class="row"><strong>${headline}</strong><strong class="feedback-delta">${cashChange(result.delta)}</strong></div>
  ${explanation ? `<p>${explanation}</p>` : ''}</div>${answersMarkup(answers)}`;
}

function heading(question,index,timed=false,continuous=false) {
  return `<div class="row"><span class="category">${question.category}</span><span class="micro">${continuous?'Question '+(index+1):'Round '+(index+1)+' / 5'}</span></div>
    ${timed?'<div class="round-clock"><div class="round-track" aria-hidden="true"><span id="round-progress"></span></div><strong class="timer" id="round-clock" role="timer" aria-live="off">30s</strong></div>':''}
    <h2 tabindex="-1">${question.text}</h2>`;
}

function unlimitedOffer() {
  return `<section class="paywall" aria-labelledby="unlimited-heading">
    <h3 id="unlimited-heading">Curio Unlimited</h3>
    <p>Play more general knowledge matches in private lobbies with friends, plus solo category packs.</p>
    <div class="actions"><button class="primary" data-page="unlimited">${unlimited?.active?'Play Unlimited':'Explore Unlimited'}</button>
      ${online&&unlimited?.enabled&&!unlimited?.active?'<button class="secondary" data-act="checkout">Unlock · £4.99 one-off</button>':''}</div>
  </section>`;
}

function unlimitedContent() {
  const options=Object.entries(categoryNames).map(([id,name])=>{
    const count=unlimited?.categories?.[id];
    return `<button class="category-card" data-act="practice-start" data-category="${id}" ${unlimited?.active?'':'disabled'}>
      <strong>${escapeHtml(name)}</strong>${count?`<span>${count} questions</span>`:''}</button>`;
  }).join('');
  if (practice && unlimited?.active) {
    const active=heading(practice.question,practice.index%5,!practice.result);
    return active+(practice.result
      ? revealMarkup(practice.result,practice.result.answers)+
        `<div class="actions"><button class="primary" data-act="practice-next">${practice.index%5===4?'Start a new portfolio':'Next question'}</button><button class="secondary" data-act="practice-menu">Change category</button></div>`
      : activeTrade(practice.balance,'unlimited',practice.confirmation)+
        '<div class="actions"><button class="secondary" data-act="practice-menu">Change category</button></div>');
  }
  const access=unlimited?.active
    ? `<p>Pick a category. Each five-question set starts with a fresh $1,000 portfolio.</p>
        <details class="recovery"${checkoutReturn?' open':''}><summary>Save your recovery key</summary>
        <p>Save this key to restore access if you change devices or browsers. Keep it private.</p>
        <input aria-label="Your Unlimited recovery key" readonly value="${escapeHtml(unlimited.recovery ?? '')}">
        <div class="actions"><button class="secondary" data-act="copy-recovery">Copy recovery key</button></div></details>`
    : `
      <div class="actions">${online&&unlimited?.enabled?'<button class="primary" data-act="checkout">Unlock Unlimited · £4.99 one-off</button>':'<span class="muted">Checkout is currently unavailable.</span>'}</div>
      ${online&&unlimited?.promoAvailable?`<details class="recovery"${prefilledPromo?' open':''}><summary>Have a discount code?</summary>
        <form data-form="promo"><label for="promo-code">Discount code</label><input id="promo-code" name="code" value="${escapeHtml(prefilledPromo)}" required maxlength="32" autocapitalize="characters" autocomplete="off" aria-describedby="status"><div class="actions"><button class="secondary" type="submit">Apply code and open checkout</button></div></form></details>`:''}
      ${checkoutReturn?'<p>We’ll unlock your packs as soon as Stripe confirms payment.</p><div class="actions"><button class="secondary" data-act="check-payment">Check payment status</button></div>':''}
      ${online?'<details class="recovery"><summary>Already purchased? Restore access</summary><form data-form="restore"><label for="restore-key">Recovery key</label><input id="restore-key" name="code" required maxlength="40" autocomplete="off"><div class="actions"><button class="secondary" type="submit">Restore Unlimited</button></div></form></details>':''}`;
  return `<h2 tabindex="-1">Curio Unlimited</h2>
    <section class="unlimited-lobby"><h3>General knowledge lobbies with friends</h3>
      <p>Host a private room or join with a friend’s room code. Everyone answers five general knowledge questions and competes for the highest portfolio. Unlimited lets you keep playing after your free daily match.</p>
      <div class="actions"><button class="secondary" data-page="multi">${unlimited?.active?'Open a lobby':'Try multiplayer'}</button></div></section>
    <h3 class="practice-title">Solo category packs</h3><div class="category-grid">${options}</div>${access}
    <div class="actions"><button class="secondary" data-page="games">Back to games</button></div>`;
}

async function getUnlimited() {
  if (online) unlimited=await api('unlimited');
}

async function openCheckout(code) {
  const attempt=await api('unlimited/checkout',code?{code}:{});
  const url=new URL(attempt.url);
  if (url.protocol!=='https:' || url.hostname!=='buy.stripe.com') throw new Error('Could not reach checkout.');
  location.assign(url.href);
}

function dailyContent() {
  if (dailyReveal) return heading(dailyReveal.question,dailyReveal.index)+
    revealMarkup(dailyReveal.result,dailyReveal.result.answers)+
    `<div class="actions"><button class="primary" data-act="next">${daily.index===5?'See results':'Next round'}</button></div>`;
  if (!online && !offlineDeck().length && !daily.trades.length) return '<h2 tabindex="-1">The market is offline</h2><p>Refresh to try the daily again, or play a local round with friends.</p><div class="actions"><button class="secondary" data-page="multi">Pass-and-play</button></div>';
  if (daily.question) return heading(daily.question,daily.index,true)+activeTrade(daily.balance,'daily',daily.confirmation);
  if (daily.index<5) return `<span class="category">ROUND ${daily.index+1} / 5</span><h2 tabindex="-1">${daily.index ? 'Ready for the next prompt?' : 'The opening bell'}</h2>
    <p>You have 30 seconds and unlimited guesses. Correct answers grow your whole portfolio.</p>
    <div class="actions"><button class="primary" data-act="open-daily">${daily.index ? 'Start round '+(daily.index+1) : 'Start daily challenge'}</button></div>`;
  const wins = daily.trades.filter(result=>result.kind==='hit').length;
  return `<div class="category">CLOSING BELL</div><h2 tabindex="-1">Daily market closed</h2><div class="result-score">${cash(daily.balance)}</div>
    <p class="return-line">${rvalue(portfolioReturn(daily.balance))}% return · ${wins}/5 correct</p>
    <div class="actions"><button class="primary" data-act="share">Share result</button><button class="secondary" data-page="multi">Play with friends</button></div>
    ${online && !daily.posted ? '<form data-form="post"><div class="field"><label for="leader-name">Nickname for today’s rankings</label><input id="leader-name" name="name" maxlength="18" required></div><div class="actions"><button class="secondary" type="submit">Post to world leaderboard</button></div></form>' : ''}
    ${daily.posted ? '<p class="posted">Your score is on today’s world leaderboard.</p>' : ''}
    ${unlimitedOffer()}
    ${reviewMarkup(daily.trades)}`;
}

function multiplayerHome() {
  if (multiplayerAccess && !multiplayerAccess.available) {
    const canResume=multiplayerAccess.resume;
    return `<div class="category">MULTIPLAYER</div><h2 tabindex="-1">Free match used</h2>
      <p>Your next free multiplayer match opens at midnight UK time.</p>
      ${unlimitedOffer()}
      <div class="actions">${canResume?'<button class="primary" data-act="resume">Rejoin today’s match</button>':''}
        <button class="secondary" data-page="daily">Play the daily quiz</button></div>`;
  }
  return `<div class="category">MULTIPLAYER</div><h2 tabindex="-1">General knowledge multiplayer</h2>
    <p>Host a private lobby or join friends with a code. Play five questions together. Biggest portfolio wins. ${multiplayerAccess ? 'One free online match a day.' : 'Share this device to play.'}</p>
    ${multiplayerAccess ? `<div class="room-options"><form class="group-block" data-form="create"><h3>Host a game</h3><div class="field"><label for="host-name">Your nickname</label><input id="host-name" name="name" maxlength="18" required></div><div class="actions"><button class="primary">Create room</button></div></form>
    <form class="group-block" data-form="join"><h3>Join friends</h3><div class="field"><label for="join-code">Room code</label><input id="join-code" name="code" value="${escapeHtml(invite)}" maxlength="5" required></div><div class="field"><label for="join-name">Your nickname</label><input id="join-name" name="name" maxlength="18" required></div><div class="actions"><button class="secondary">Join room</button></div></form></div>`
    : (roomAccessError ? '<p role="status">Could not connect to online rooms.</p><button class="secondary" data-page="multi">Retry connection</button>' : '<p>Checking online room access…</p>')}
    <form data-form="local"><div class="field"><label for="local-names">Pass-and-play nicknames</label><input id="local-names" name="names" placeholder="e.g. Sam, Charlie, Alex" maxlength="140" required></div><div class="actions"><button class="${multiplayerAccess?'secondary':'primary'}">Start pass-and-play</button></div></form>`;
}

function onlineContent() {
  if (room.phase==='lobby') return `<div class="category">WAITING ROOM</div><h2 tabindex="-1">Invite your friends</h2>
    <div class="room-code">${room.code}</div><p><span id="members">${room.members}</span>/12 players · At least two to start</p>${renderRanking(room.board)}
    <div class="actions"><button class="secondary" data-act="invite">Copy invite</button>
      ${room.host ? '<button class="primary" id="start-room" data-act="start">Start market</button>' : '<p>Waiting for the host to start.</p>'}
      <button class="secondary" data-act="leave">Leave room</button></div>`;
  if (room.phase==='done') return ending(room.board,room.review);
  const active = heading(room.question,room.index,room.phase==='play');
  if (room.phase==='reveal') return active+revealMarkup(room.trade,room.answers)+renderRanking(room.board,5);
  const status = `<p class="label-count"><span id="room-ready">${room.ready}</span>/${room.members} players locked in</p>`;
  return active+(room.locked ? '<p>Your investment is locked. Waiting for the market to settle.</p>' : activeTrade(room.balance,'online',room.confirmation))+status;
}

function localContent() {
  if (local.round===5) return ending(rank(local.players),local.deck.map(id=>({question:publicPrompt(id),answers:answerChoices(id)})));
  const question = publicPrompt(local.deck[local.round]);
  if (local.phase==='reveal') return heading(question,local.round)+
    `<p>All investments settled. Here’s the leaderboard after round ${local.round+1}.</p>`+renderRanking(rank(local.players))+
    localRoundMarkup()+answersMarkup(answerChoices(local.deck[local.round]))+
    `    <div class="actions"><button class="primary" data-act="local-next">${local.round===4?'See winner':'Next round'}</button></div>`;
  const name = escapeHtml(local.players[local.turn].name);
  if (local.phase==='handoff') return `<div class="category">ROUND ${local.round+1} / 5</div><h2 tabindex="-1">Pass to ${name}</h2><p>Keep your answer and investment to yourself until everyone has played.</p>
    <div class="actions"><button class="primary" data-act="local-ready">I’m ready</button></div>`;
  return heading(question,local.round,true)+`<p>${name}’s investment</p>`+activeTrade(local.players[local.turn].balance,'local',local.confirmation);
}

function localRoundMarkup() {
  const relevant = [...local.players].sort((left,right)=>
    (right.trade.gain ?? 0)-(left.trade.gain ?? 0) || right.trade.delta-left.trade.delta
  );
  return quoteMarkup(relevant[0].trade)+`<ul class="round-trades">${local.players.map(({name,trade})=>
    `<li><span>${escapeHtml(name)} · ${trade.kind==='hit' ? escapeHtml(trade.matched)+(trade.corrected?' (spelling corrected)':'') :
    ({miss:'Incorrect',pass:'Sat out',timeout:'Time expired'}[trade.kind])}</span><strong>${cashChange(trade.delta)}</strong></li>`
  ).join('')}</ul>`;
}

function ending(rows,review) {
  const tied = rows.filter(entry=>entry.place===1);
  const winner = tied.map(entry=>escapeHtml(entry.name)).join(' &amp; ');
  return `<div class="category">FINAL STANDINGS</div><h2 tabindex="-1">${winner} ${tied.length>1?'tie for first':'wins the market'}</h2>
    <p>Closing portfolio · ${cash(tied[0].balance)}</p>${renderRanking(rows)}
    
    <div class="actions"><button data-act="leave" class="primary">Back to multiplayer</button></div>${reviewMarkup(review ?? [])}`;
}

function boardContent() {
  const best=read('rallybell:portfolio:best',null);
  if (!online) {
    const local=best ? renderRanking([{...best,name:'Your device best',place:1}]) : '';
    return `<span class="category">DAILY RANKINGS</span><h2 tabindex="-1">World leaderboard</h2>${local}<p>Shared rankings are unavailable in this preview.</p>`;
  }
  const rows=board.leaders.length ? renderRanking(board.leaders,50) : '<p>No scores posted yet today.</p>';
  const rankMessage=board.you
    ? `<p class="posted">Your world rank today is #${board.you.place} of ${board.total}.</p>`
    : '<p>Finish the daily and post your score to get ranked.</p>';
  return `<span class="category">DAILY RANKINGS</span><h2 tabindex="-1">World leaderboard</h2>${rankMessage}${rows}
    <div class="actions"><button class="secondary" data-page="daily">Daily challenge</button></div>`;
}

const gameCatalog=[
  {page:'daily',title:'Daily Market',category:'TRIVIA',detail:'Find a rare answer and grow your portfolio in five rounds.',action:'Play daily'},
  {page:'stock',title:'Stock Graph',category:'THREE DAILY CHARTS',detail:'Draw the missing nine months. How close will you get to the real share price?',action:'Play Stock Graph'}
];

function dailyAction() {
  return daily.index===5?'View today’s result':daily.index||daily.question?'Continue today’s game':'Play today’s Daily Market';
}

function gamesContent(day,streak) {
  const featured=gameCatalog.map(card=>`<article class="catalog-card ${card.page==='daily'?'catalog-featured':''}">
    <div class="catalog-art ${card.page}" aria-hidden="true">
      ${card.page==='stock' ? '<canvas width="760" height="220"></canvas>' : '<span></span>'.repeat(6)}
    </div>
    <div class="catalog-body"><span class="micro">${card.category}</span><h3>${card.title}${card.page==='stock'?' <span class="beta-tag">Beta</span>':''}</h3><p>${card.detail}</p>
    <button class="primary" data-page="${card.page}">${card.action}</button></div></article>`).join('');
  return `<div class="game-jumps" role="navigation" aria-label="Jump to games">
      <a href="#daily-section">Daily</a><a href="#soon-title">Christmas</a>
      <a href="#group-section">Multiplayer</a><a href="#arcade-section">Arcade</a>
    </div>
    <section class="daily-strip" aria-label="Today on Cureo"><div><span class="micro">TODAY</span><strong>${day}</strong></div>
    <div><span class="micro">NEXT DAILY IN</span><strong class="timer" id="daily-clock">—</strong></div>
    ${streak?`<div><span class="micro">YOUR STREAK</span><strong>${streak} ${streak===1?'day':'days'}</strong></div>`:''}</section>
    <section class="games-section" aria-labelledby="daily-section"><h2 id="daily-section" tabindex="-1">Daily games</h2><p class="beta-note"><span class="beta-tag">Beta</span> Everyone can play. We’re still improving these games using your feedback.</p><div class="game-catalog">${featured}</div></section>
    <section class="games-section" aria-labelledby="soon-title"><h2 id="soon-title">Christmas games</h2>
      <article class="friends-card present-preview">
        <svg viewBox="0 0 132 84" width="132" height="84" aria-hidden="true">
        <defs><g id="parcel"><rect x="-16" y="0" width="32" height="28" rx="3" fill="currentColor"/><rect x="-18" y="-5" width="36" height="9" rx="2" fill="currentColor"/><path d="M-16 5H16" stroke="#24211e" opacity=".24"/><path d="M0 28V-5C-26-24-4-29 0-5C5-29 25-23 0-5" fill="none" stroke="#f7dfab" stroke-width="4"/></g></defs>
        <use href="#parcel" transform="translate(23 44) rotate(-6)" color="#35614e"/><use href="#parcel" transform="translate(66 32) rotate(8)" color="#a43931"/><use href="#parcel" transform="translate(110 44) rotate(4)" color="#35614e"/>
        </svg>
        <div><span class="micro">FREE · SOLO OR TWO PLAYERS</span><h3>The Wrong Present <span class="beta-tag">Beta</span></h3><p>One present doesn’t fit the clue. Can you spot it before your mate does?</p></div>
      <a class="primary present-link" href="/wrong-present/">Play The Wrong Present</a></article></section>
    <section class="games-section" aria-labelledby="group-section"><h2 id="group-section">Multiplayer</h2>
      <div class="friends-card"><div><h3>General Knowledge</h3><p>Create a private lobby and send your friends the room code.</p></div>
      <button class="secondary" data-page="multi">Play with friends</button></div></section>
    <section class="games-section" aria-labelledby="arcade-section"><h2 id="arcade-section">Arcade</h2>
      <div class="friends-card lap-card" style="margin-bottom:12px"><span class="lap-preview" aria-hidden="true"></span><div><h3>Last Lap <span class="beta-tag">Beta</span></h3><p>Spin five F1 seasons. Name a race winner in 20 seconds. A one-win driver earns the most points.</p></div>
      <a class="secondary" href="/last-lap/" style="display:inline-flex;align-items:center;min-height:44px;text-decoration:none">Play Last Lap</a></div>
      <div class="arcade-storefront" aria-hidden="true">
        <div class="arcade-market-sign"><span>01 · ARCADE</span><strong>Cureo Market</strong></div>
        <svg viewBox="0 0 348 128" class="arcade-market-art" fill="none" focusable="false">
          <path d="M16 113h316" stroke="#a9967e" stroke-linecap="round" stroke-dasharray="10 5"/>
          <path d="M34 113V45h279v68H34Z" fill="#cfad82" stroke="#42352a" stroke-width="2"/>
          <path d="M46 53h93v48H46zM207 53h94v48h-94z" fill="#fff3d8" stroke="#42352a" stroke-width="2"/>
          <path d="M149 53h48v60h-48z" fill="#335844" stroke="#42352a" stroke-width="2"/>
          <path d="M156 59h34v36h-34z" fill="#a0b8a5" stroke="#42352a" stroke-width="2"/>
          <path d="m159 84 14-21m-9 25 7-10" stroke="#e8efdf" stroke-linecap="round"/>
          <path d="M184 101h5" stroke="#f2d6a0" stroke-width="2" stroke-linecap="round"/>
          <path d="M48 76h89m-89 17h89m72-17h90m-90 17h90" stroke="#8e684b" stroke-width="2"/>
          <path d="M53 74v-12h8v12m4 0V59h10v15m5 0v-9h7v9m5 0V59h8v15m6 0V62h10v12m6 0v-9h10v9" fill="#b96e46" stroke="#845b3c" stroke-width="1.4"/>
          <path d="M54 82h14v9H54zm19-2h13v11H73zm19 4h15v7H92zm21-2h16v9h-16z" fill="#7b9877"/>
          <path d="M213 66h13v8h-13zm17-6h10v14h-10zm15 4h8v10h-8zm13-5h10v15h-10zm15 2h11v13h-11zm15 5h8v8h-8z" fill="#739479"/>
          <path d="M214 84h14v7h-14zm19-3h12v10h-12zm17 1h15v9h-15zm20-2h10v11h-10zm15 4h10v7h-10z" fill="#b96e46"/>
          <path d="M52 13h243l22 26v10H30V39l22-26Z" fill="#f4deb5" stroke="#42352a" stroke-width="2" stroke-linejoin="round"/>
          <path d="M52 14h25L63 39v9H31v-9l21-25Zm51 0h25l-6 25v9H92v-9l11-25Zm50 0h26v34h-29v-9l3-25Zm51 0h25l8 25v9h-29v-9l-4-25Zm51 0h25l17 25v9h-30v-9l-12-25Z" fill="#4b7457"/>
          <path d="M31 39h285" stroke="#42352a" stroke-opacity=".45"/>
          <path d="M25 103h42v12H25zM277 103h49v12h-49z" fill="#a4754c" stroke="#42352a" stroke-width="1.6"/>
          <path d="M29 102c0-7 8-7 9 0m2 0c0-8 9-8 9 0m2 0c0-6 8-6 9 0" fill="#a74731" stroke="#903f28" stroke-width="1.2"/>
          <path d="M282 102c1-7 8-9 9 0m2 0c0-8 9-9 10 0m1 0c2-7 9-8 11 0" fill="#ce8748" stroke="#946536" stroke-width="1.2"/>
          <path d="M145 114h56" stroke="#723e2f" stroke-width="4" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="friends-card"><div><h3>Trolley Trouble: Night Shift <span class="beta-tag">Beta</span></h3><p>Play the Daily Shift for free. Knock rival trolleys out of the aisle and use food for power-ups.</p></div>
      <a class="secondary" href="/trolley-trouble/" style="display:inline-flex;align-items:center;min-height:44px;text-decoration:none">Play Trolley Trouble</a></div>
      <div class="friends-card" style="margin-top:12px"><div><h3>Jiggle World Tour <span class="beta-tag">Beta</span></h3><p>Play through seven worlds and unlock new hands and gloves along the way.</p></div>
      <a class="secondary" href="/jiggle/" style="display:inline-flex;align-items:center;min-height:44px;text-decoration:none">Play Jiggle</a></div>
      <div class="friends-card" style="margin-top:12px"><div><h3>Boot Bounce <span class="beta-tag">Beta</span></h3><p>Time your kicks, earn coins for better boots and play across three football grounds.</p></div>
      <a class="secondary" href="/boot-bounce/" style="display:inline-flex;align-items:center;min-height:44px;text-decoration:none">Play Boot Bounce</a></div></section>`;
}

function render() {
  const extra = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(key+'T00:00:00Z'));
  document.body.dataset.mode=page;
  const isCatalog=page==='games';
  const isStock=page==='stock';
  const streak=currentStreak();
  byId('title').innerHTML=isCatalog?'Play something<br><em>curious.</em>':'RARE PICKS.<br><em>BIG RETURNS.</em>';
  byId('edition').textContent = isCatalog?'CUREO GAMES':page==='daily' ? 'THE DAILY MARKET / '+extra : page==='multi' ? 'MULTIPLAYER MARKET' : page==='unlimited' ? 'CATEGORY PRACTICE' : 'THE DAILY LEADERBOARD';
  const total=Object.values(unlimited?.categories ?? {}).reduce((sum,count)=>sum+count,0);
  byId('tagline').textContent = isCatalog?'Pick a game and give your mates a score to beat.'
    : page==='multi' ? 'Open a market with friends and see who can build the biggest portfolio.'
    : page==='unlimited' && total ? `${total} questions across four categories. Pick a pack and play at your own pace.`
    : 'Invest in an answer. The rarer the pick, the bigger the return.';
  byId('chart-label').textContent = page==='daily' && daily.index===5 ? 'MARKET CLOSED' : 'MARKET OPEN';
  const homeActions=byId('home-actions');
  homeActions.hidden=!isCatalog;
  if(isCatalog) homeActions.innerHTML=`<button class="primary" data-page="daily">${dailyAction()}</button><button class="secondary" data-act="share-curio">Share Cureo</button>`;
  document.querySelectorAll('nav [data-page]').forEach(button=> {
    if(button.dataset.page===(isStock?'games':page)) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  game.innerHTML = (isCatalog?gamesContent(extra,streak):isStock?'<div id="stock-game"></div>':opening ? '<h2 tabindex="-1">Opening the market</h2>' :
    ({daily:dailyContent,multi:()=>room?onlineContent():local?localContent():multiplayerHome(),board:boardContent,unlimited:unlimitedContent}[page])())+
    '<div class="status" id="status" role="status"></div>';
  if (isStock && !opening) showStockGame(byId('stock-game'),{api,day:key,unlimited:unlimited?.active,escape:escapeHtml,share});
  if (!isCatalog && !isStock) renderRail();
  byId('question-count').textContent=inventory.competitive
    ? `${inventory.daily} daily prompts · ${inventory.competitive} online multiplayer prompts`
    : '';
  const chart=byId('quote-chart');
  quoteChart=chart ? {chart,start:performance.now(),gain:Number(chart.dataset.gain),tier:Number(chart.dataset.tier)} : null;
  const settling=!!quoteChart && quoteChart.tier>=0 && !reduceMotion.matches;
  game.classList.toggle('is-settling',settling);
  rail.classList.toggle('is-settling',settling);
  tick();
}

async function navigate(next) {
  if (next==='unlimited' && page==='unlimited') practice=null;
  page = next;
  if (page==='stock' && online) await getUnlimited().catch(()=>{});
  if (page==='multi' && !room) await refreshRoomAccess();
  if (page==='unlimited' && online) await getUnlimited().catch(()=>{});
  if (page==='board' && online) board=await api('board').catch(()=>({leaders:[],total:0,you:null}));
  render();
  focusGame();
}

async function refreshRoomAccess() {
  try {
    await loadMultiplayerAccess();
    roomAccessError='';
  } catch {
    multiplayerAccess=null;
    roomAccessError='unavailable';
  }
}

async function loadMultiplayerAccess() {
  multiplayerAccess=await api('multiplayer',undefined,AbortSignal.timeout(15000));
  if (multiplayerAccess.room && !multiplayerAccess.available && !room) {
    multiplayerAccess.resume=await api('room/state?code='+multiplayerAccess.room)
      .then(state=>state.phase!=='done').catch(()=>false);
  }
}

function flashChart(value) {
  chartMove = Math.max(-.19,Math.min(.19,value/1600));
  chartTime = performance.now();
  const balance = rail.querySelector('.portfolio b');
  balance?.classList.add('flash');
}

async function openDaily() {
  if (daily.deadline || daily.index>=5) return;
  if (online) {
    daily = await api('daily/open',{key,index:daily.index});
    dailyOffset = daily.serverNow-Date.now();
  } else {
    write(dailyStorage('deck'),offlineDeck());
    daily.deadline = Date.now()+roundTime;
    daily.question = dailyQuestion(daily.index);
    write(dailyStorage('daily'),daily);
  }
  render();
  focusGame();
}

async function transact(pass) {
  const form=byId('trade');
  if (!form) return;
  const answer=form.elements.answer.value.trim();
  if (!pass && !answer) {
    form.elements.answer.focus();
    note('Type an answer or sit this round out.');
    return;
  }
  await submitTrade({answer,pass});
}

async function submitTrade(data) {
  if (page==='unlimited' && practice?.deadline) {
    practice=await api('unlimited/practice/trade',{...data,index:practice.index});
    offset=practice.serverNow-Date.now();
    if (practice.retry) { showRetry(); return; }
    render();
    focusGame(practice.confirmation?'#confirmation-title':practice.result?'.trade-quote':'h2');
    return;
  }
  if (page==='multi' && room) {
    const next=await api('room/trade?code='+room.code,{...data,index:room.index});
    receiveRoom(next);
    if (next.retry) showRetry();
    return;
  }
  const now=Date.now();
  if (page==='multi' && local?.phase==='play') {
    const player=local.players[local.turn];
    const submission=resolveSubmission(local.deck[local.round],player.balance,local.deadline,local.confirmation,data,now);
    if (!submission) return;
    local.confirmation=submission.confirmation ?? null;
    if (submission.retry) { showRetry(); return; }
    if (submission.result) {
      player.trade=submission.result;
      local.played++;
      if (local.played===local.players.length) {
        for (const participant of local.players) participant.balance=participant.trade.balance;
        local.phase='reveal';
      } else { local.turn=(local.turn+1)%local.players.length; local.phase='handoff'; }
      local.deadline=null;
    }
    render();
    focusGame(local.confirmation?'#confirmation-title':'h2');
    return;
  }
  if (page!=='daily' || !daily.deadline || !daily.question) return;
  const index=daily.index;
  const question=daily.question;
  if (online) {
    daily=await api('daily/trade',{...data,index,key});
    dailyOffset=daily.serverNow-Date.now();
    if (daily.retry) { showRetry(); return; }
  } else {
    const id=offlineDeck()[index];
    const submission=resolveSubmission(id,daily.balance,daily.deadline,daily.confirmation,data,now);
    if (!submission) return;
    daily.confirmation=submission.confirmation ?? null;
    if (submission.retry) {
      write(dailyStorage('daily'),daily);
      showRetry();
      return;
    }
    if (submission.result) {
      daily.trades.push({...submission.result,question,answers:answerChoices(id)});
      daily.balance=submission.result.balance;
      daily.index++;
      daily.question=null;
      daily.deadline=null;
    }
    write(dailyStorage('daily'),daily);
  }
  if (daily.confirmation) {
    render();
    focusGame('#confirmation-title');
    return;
  }
  const result=daily.trades[index];
  if (!result) return;
  if (daily.index===5 && daily.balance>(read('rallybell:portfolio:best',null)?.balance ?? -1)) {
    write('rallybell:portfolio:best',{balance:daily.balance});
  }
  dailyReveal={result,question,index};
  render();
  flashChart(result.delta);
  focusGame(game.classList.contains('is-settling')?'.trade-quote':'.feedback');
}

function receiveRoom(next) {
  if (room?.code && next.code!==room.code) return;
  const previous = room;
  room = next;
  offset = next.serverNow - Date.now();
  const signature = value => value && [value.phase,value.index,value.locked,value.balance,value.members,value.confirmation?.until].join(',');
  if (page !== 'multi') return;
  if (signature(previous)!==signature(next)) {
    render();
    if (next.phase==='reveal') flashChart(next.trade.delta);
    if (next.confirmation) focusGame('#confirmation-title');
  } else {
    const ready = byId('room-ready');
    if (ready) ready.textContent=next.ready;
  }
}

async function share(message,url) {
  const content = message+(url?'\n'+url:'');
  if (navigator.share && url) {
    try { await navigator.share({text:message,url}); return; }
    catch (e) { if (e.name==='AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(content);
    byId('status').style.color='var(--green)';
    note('Copied. Send it to your friends.');
  } catch {
    game.querySelector('.share-text')?.remove();
    const field = document.createElement('textarea');
    field.className='share-text'; field.readOnly=true; field.value=content;
    field.setAttribute('aria-label','Text to copy');
    byId('status').after(field); field.select();
  }
}

async function doing(work) {
  if (busy) return;
  busy = true;
  try { await work(); }
  catch (failure) {
    if (failure.status===402 && page==='multi' && !room) {
      await loadMultiplayerAccess().catch(()=>{});
      render();
    }
    note(failure.message);
  }
  finally { busy = false; }
}

game.addEventListener('submit',event=>{
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  void doing(async ()=>{
    switch (form.dataset.form) {
      case 'daily': case 'online': case 'unlimited': await transact(false); break;
      case 'promo': {
        const code=values.code.trim();
        if (!code) throw new Error('Enter a discount code.');
        await openCheckout(code);
        break;
      }
      case 'restore': await api('unlimited/restore',{code:values.code}); await getUnlimited(); render(); focusGame(); break;
      case 'create': case 'join': {
        const action = form.dataset.form;
        const code = values.code?.toUpperCase().trim();
        receiveRoom(await api('room/'+action+(code?'?code='+encodeURIComponent(code):''),{name:values.name}));
        write('rallybell:last-room',room.code);
        focusGame();
        break;
      }
      case 'local': {
        if (form.id==='trade') { await transact(false); break; }
        const names = values.names.split(',').map(name=>name.trim()).filter(Boolean);
        if (names.length<2 || names.length>8 || names.some(name=>name.length>18) || new Set(names.map(name=>name.toLowerCase())).size!==names.length) throw new Error('Enter 2–8 different nicknames, separated by commas. Each can be up to 18 characters.');
        local={deck:shuffled('local/'+Date.now(), localPool).slice(0,5),players:names.map(name=>({name,balance:startingCash})),turn:0,round:0,played:0,phase:'handoff'};
        render(); focusGame(); break;
      }
      case 'post': daily = await api('daily/post',{key,name:values.name}); render(); break;
    }
  });
});

document.addEventListener('click',event=>{
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.page) { if (!busy) void doing(()=>navigate(button.dataset.page)); return; }
  if (!button.dataset.act) return;
  void doing(async ()=>{
    switch(button.dataset.act) {
      case 'pass': await transact(true); break;
      case 'checkout': await openCheckout(); break;
      case 'check-payment': await getUnlimited(); render(); focusGame(); break;
      case 'copy-recovery': await navigator.clipboard.writeText(unlimited.recovery); note('Recovery key copied.'); break;
      case 'practice-start':
        practice=await api('unlimited/practice/start',{category:button.dataset.category});
        offset=practice.serverNow-Date.now();
        render(); focusGame(); break;
      case 'practice-next':
        practice=await api('unlimited/practice/next',{index:practice.index});
        offset=practice.serverNow-Date.now();
        render(); focusGame(); break;
      case 'practice-menu': practice=null; render(); focusGame(); break;
      case 'confirm': await submitTrade({choice:Number(button.dataset.choice)}); break;
      case 'open-daily': await openDaily(); break;
      case 'next': dailyReveal=null; render(); focusGame(); break;
      case 'invite': {
        const link = new URL('./',location.href);
        link.searchParams.set('room',room.code);
        await share('Join my Curio room · '+room.code,link.href);
        break;
      }
      case 'share': {
        const squares = daily.trades.map(trade=>({hit:'🟩',miss:'🟥',pass:'⬜',timeout:'⬜'}[trade.kind])).join('');
        const link = new URL('./',location.href);
        link.searchParams.set('game','daily');
        const wins=daily.trades.filter(trade=>trade.kind==='hit').length;
        const streak=currentStreak();
        await share(`Curio Daily Market · ${key}\n${squares} ${wins}/5 correct\n${cash(daily.balance)} (${rvalue(portfolioReturn(daily.balance))}%)${streak>1?' · '+streak+'-day streak':''}\nCan you beat my portfolio?`,
          online ? link.href : '');
        break;
      }
      case 'share-curio': await share('Fancy a game? Try Cureo’s Daily Market or join me in multiplayer.',new URL('./',location.href).href); break;
      case 'start': receiveRoom(await api('room/start?code='+room.code,{})); focusGame(); break;
      case 'leave':
        room=null; local=null;
        write('rallybell:last-room',null);
        await refreshRoomAccess();
        render(); focusGame(); break;
      case 'resume':
        receiveRoom(await api('room/state?code='+multiplayerAccess.room));
        write('rallybell:last-room',room.code);
        focusGame(); break;
      case 'local-ready': local.phase='play'; local.deadline=Date.now()+roundTime; render(); focusGame('#answer'); break;
      case 'local-next': local.round++; local.turn=local.round%local.players.length; local.played=0; local.phase='handoff'; render(); focusGame(); break;
    }
  });
});
game.addEventListener('input',event=>{
  if (event.target.id==='answer') event.target.removeAttribute('aria-invalid');
});
byId('help').addEventListener('click',()=>byId(page==='stock'?'stock-rules':'rules').showModal());

function tick() {
  const dailyClock = byId('daily-clock');
  if (dailyClock) {
    const seconds = Math.max(0,Math.ceil((midnight(key)-Date.now())/1000));
    dailyClock.textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(part=>String(part).padStart(2,'0')).join(':');
  }
  const roundClock = byId('round-clock');
  if (!roundClock) return;
  const deadline=page==='unlimited' ? practice?.deadline : page==='daily' ? daily.deadline : (room?.deadline ?? local?.deadline);
  const clockOffset = page==='daily' ? dailyOffset : page==='unlimited' ? offset : (room ? offset : 0);
  const remaining = Math.max(0,deadline-Date.now()-clockOffset);
  const seconds = Math.ceil(remaining/1000);
  roundClock.textContent=seconds+'s';
  roundClock.classList.toggle('urgent',seconds<6);
  const progress=byId('round-progress');
  progress.style.transform=`scaleX(${Math.min(1,remaining/roundTime)})`;
  progress.classList.toggle('urgent',seconds<6);
  if (!remaining && !busy && (page==='daily' || page==='unlimited' || (local && !room))) {
    void doing(()=>submitTrade({timeout:true}));
  }
}

const canvas = byId('market-chart');
const context = canvas.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const baseline = [.71,.63,.67,.51,.59,.55,.66,.54,.49,.57,.40,.44,.31,.36,.25,.30,.14,.23,.14,.19,.08];
let chartMove=0;
let chartTime=performance.now();
let lastFrame=0;

function draw(now) {
  requestAnimationFrame(draw);
  if (!context || now-lastFrame<44) return;
  lastFrame=now;
  if (quoteChart) drawQuote(now);
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if (!width || !height) return;
  const scale=devicePixelRatio||1;
  if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  }
  context.setTransform(scale,0,0,scale,0,0);
  context.clearRect(0,0,width,height);
  context.strokeStyle='#2a363d';
  context.lineWidth=1;
  context.beginPath();
  for(let x=0;x<width;x+=width/9){context.moveTo(x,0);context.lineTo(x,height);}
  for(let y=height/6;y<height;y+=height/6){context.moveTo(0,y);context.lineTo(width,y);}
  context.stroke();
  const elapsed=reduceMotion.matches?1500:now-chartTime;
  const move=1-Math.min(1,Math.max(0,elapsed/800));
  const coordinates=baseline.map((point,i)=>[width*(.035+i*.92/(baseline.length-1)),height*(.1+point*.8-(i>14?chartMove*move*(i-14)/6:0))]);
  const last=coordinates.at(-1);
  const path=()=>{context.moveTo(...coordinates[0]);for(const point of coordinates.slice(1))context.lineTo(...point);};
  const fill=context.createLinearGradient(0,0,0,height);fill.addColorStop(0,'#bde75735');fill.addColorStop(1,'#bde75700');
  context.beginPath();path();context.lineTo(last[0],height);context.lineTo(coordinates[0][0],height);context.closePath();context.fillStyle=fill;context.fill();
  for(let i=0;i<coordinates.length;i++) {
    const [x,y]=coordinates[i];const rising=i===0||y<coordinates[i-1][1];
    const open=5+(i*7)%15;
    context.fillStyle=rising?'#98ba53a8':'#cc827b99';
    context.fillRect(x-2,y-open/2,5,open);context.fillRect(x,y-open/2-5,1,open+10);
  }
  const stroke=context.createLinearGradient(0,0,width,0);stroke.addColorStop(0,'#6b803968');stroke.addColorStop(.75,'#cbfb62');
  context.beginPath();path();context.lineJoin='round';context.lineWidth=2;context.strokeStyle=stroke;context.stroke();
  const pulse=reduceMotion.matches?0:(Math.sin(now/520)+1)*2;
  context.beginPath();context.arc(...last,7+pulse,0,2*Math.PI);context.fillStyle='#cbfb6240';context.fill();
  context.beginPath();context.arc(...last,3.5,0,2*Math.PI);context.fillStyle='#cbfb62';context.fill();
}

function drawQuote(now) {
  const {chart,start,gain,tier}=quoteChart;
  const returns=chart.dataset.legacy==='true'?legacyTiers:tiers;
  const width=chart.clientWidth,height=chart.clientHeight;
  if (!width || !height) return;
  const scale=devicePixelRatio||1;
  const resized=chart.width!==Math.round(width*scale)||chart.height!==Math.round(height*scale);
  const elapsed=reduceMotion.matches ? Infinity : now-start;
  const end=tier<0 ? 430 : 550+(tier+1)*285;
  const complete=elapsed>=end;
  if (complete && quoteChart.complete && !resized) return;
  if (resized) { chart.width=Math.round(width*scale); chart.height=Math.round(height*scale); }
  const ctx=chart.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,width,height);

  const axis=width<380?48:58;
  const span=width-axis-15;
  const y=index=>height-28-(index+1)*(height-45)/7;
  const reached=tier<0 ? -1 : Math.min(tier,Math.floor((elapsed-380)/285));
  ctx.font='600 11px Nunito, system-ui, sans-serif';
  ctx.textBaseline='middle';
  for (const [index,level] of returns.entries()) {
    const line=y(index);
    ctx.strokeStyle=index<=reached?'#557451':'#293c42';
    ctx.beginPath(); ctx.moveTo(axis,line); ctx.lineTo(width-8,line); ctx.stroke();
    ctx.fillStyle=index<=reached?'#d9ffa6':'#a7b9bd';
    ctx.fillText('+'+level.gain+'%',2,line);
  }

  const route=[[axis,y(-1)],[axis+span*.07,y(-1)+3],[axis+span*.14,y(-1)-2]];
  if (tier<0) {
    route.push([axis+span*.98,y(-1)+(gain<0?10:0)]);
  } else {
    for(let level=0;level<=tier;level++){
      const x=axis+span*(.23+.106*level);
      route.push([x-9,y(level)+5],[x,y(level)],[x+9,y(level)-4],[x+17,y(level)]);
    }
    route.push([axis+span*.98,y(tier)]);
  }

  const lead=tier<0 ? Math.min(1,elapsed/end) : Math.min(1,Math.max(0,elapsed/380));
  let progress=lead*2;
  if (tier>=0 && elapsed>380) {
    const steps=(elapsed-380)/285;
    const pause=Math.min(1,(steps%1)/.72);
    const crossed=2+4*(Math.floor(steps)+pause);
    progress=Math.min(route.length-2,crossed);
    if (complete) progress=route.length-1;
    else if (crossed>=route.length-2) progress+=Math.min(1,Math.max(0,(elapsed-end+170)/170));
  } else if (tier<0) progress=(route.length-1)*lead;

  const index=Math.min(route.length-2,Math.floor(progress));
  const fraction=Math.min(1,progress-index);
  const [x1,y1]=route[index];
  const [x2,y2]=route[index+1];
  const last=[x1+(x2-x1)*fraction,y1+(y2-y1)*fraction];
  const points=route.slice(0,index+1).concat([last]);
  const stroke=gain<0?'#ffabab':reached===tiers.length-1?'#fde180':'#cdf877';
  const trace=()=>{ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);};
  const fill=ctx.createLinearGradient(0,0,0,height);
  fill.addColorStop(0,stroke+'5c');fill.addColorStop(1,stroke+'03');
  ctx.beginPath();trace();ctx.lineTo(last[0],height);ctx.lineTo(axis,height);ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();
  ctx.beginPath();trace();ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=3;
  ctx.shadowColor=stroke;ctx.shadowBlur=10;ctx.strokeStyle=stroke;ctx.stroke();ctx.shadowBlur=0;
  ctx.beginPath();ctx.arc(...last,complete?8:6,0,2*Math.PI);ctx.fillStyle=stroke+'42';ctx.fill();
  ctx.beginPath();ctx.arc(...last,3.5,0,2*Math.PI);ctx.fillStyle=stroke;ctx.fill();

  const meter=chart.parentElement.querySelector('.quote-meter');
  meter.textContent=complete?rvalue(gain)+'%':reached>=0?'+'+returns[reached].gain+'%':'Calculating…';
  if (complete && !quoteChart.complete) {
    game.classList.remove('is-settling');
    rail.classList.remove('is-settling');
    if (document.activeElement===chart.parentElement) focusGame('.feedback');
  }
  quoteChart.complete=complete;
}

async function start() {
  render();
  requestAnimationFrame(draw);
  if (location.protocol.startsWith('http')) {
    try {
      const connection = await fetch('/api/health',{signal:AbortSignal.timeout(15000)});
      const details=connection.ok ? await connection.json() : null;
      online=!!details?.online;
      if (details?.inventory) inventory=details.inventory;
      if (online) {
        daily = await api('daily');
        await getUnlimited().catch(()=>{});
        key = daily.key;
        dailyOffset = daily.serverNow-Date.now();
      }
    } catch { online=false; }
  }
  if (location.protocol.startsWith('http')) {
    if (page==='multi') await refreshRoomAccess();
    const savedRoom = read('rallybell:last-room',null);
    const resume = !invite || invite===savedRoom ? savedRoom : null;
    if (resume) {
      room = await api('room/state?code='+resume).catch(()=>null);
      if (room) offset=room.serverNow-Date.now();
    }
  }
  opening=false;
  render();
}
void start();
setInterval(tick,250);
let polling=false;
setInterval(async ()=>{
  const today = dateKey();
  if (today!==key && !busy) {
    key=today;dailyReveal=null;
    daily=online ? await api('daily').catch(()=>readDaily()) : readDaily();
    dailyOffset=daily.serverNow ? daily.serverNow-Date.now() : 0;
    if(page==='board' && online) board=await api('board').catch(()=>({leaders:[],total:0,you:null}));
    if(['daily','board','stock','games'].includes(page)) render();
  }
  if (polling || busy || !room || page!=='multi')return;
  const code=room.code;
  polling=true;
  try {
    const next=await api('room/state?code='+code);
    if (room?.code===code && !busy && (next.serverNow>=room.serverNow)) receiveRoom(next);
  } catch (error) {
    if(room?.code===code)note(error.message);
  } finally { polling=false; }
},1100);
