import {calendarQuestions} from './calendar-bank.js';
import {scheduledQuestions} from './daily-calendar.js';
import { generalKnowledge } from './general-knowledge.js';
// List answers in order from the most familiar to the deepest cuts.
// Each answer group can include spelling variants separated by a pipe.
const rawPrompts = [["local-narnia","Books","Name one of the four Pevensie siblings from The Chronicles of Narnia.",["Lucy|Lucy Pevensie, Peter|Peter Pevensie","Susan|Susan Pevensie","Edmund|Edmund Pevensie"],null],["local-senses","Science","Name one of the traditional five senses.",["Sight|Vision, Hearing|Audition","Touch, Smell|Olfaction","Taste|Gustation"],null],["local-teams","Sport","Name a country in the men’s Six Nations rugby tournament.",["England, Wales, Ireland","Scotland, France","Italy"],null],["local-composers","Music","Name one of the four Beatles.",["John Lennon|John, Paul McCartney|Paul","George Harrison|George","Ringo Starr|Ringo|Richard Starkey"],null],["local-poles","Geography","Name a country with land north of the Arctic Circle. Count overseas territories.",["Canada, Russia","United States|USA|US|America|Alaska, Norway","Denmark|Greenland, Sweden, Finland","Iceland"],null],["local-vowels","Words","Name one of the five standard English vowel letters.",["A, E","I, O","U"],null],["local-bears","Nature","Name a bear species that lives in the wild in North America.",["Brown bear|Grizzly bear|Grizzly|Brown|Kodiak bear","American black bear|Black bear","Polar bear"],null],["local-cards","Games","Name a rank in a standard deck above ten. Skip jokers.",["Ace|A, King|K","Queen|Q","Jack|J"],null]];

export const tiers = [
  {label:'Blue Chip',gain:10},
  {label:'Steady Growth',gain:20},
  {label:'Mid Cap',gain:30},
  {label:'Small Cap',gain:45},
  {label:'Breakout',gain:60},
  {label:'Deep Value',gain:80},
  {label:'Market Legend',gain:100}
];
const oldGains = [10,25,50,90,140,210,300];
export const legacyTiers = tiers.map(({label},index)=>({label,gain:oldGains[index]}));
export const startingCash = 1000;
export const roundTime = 30000;

export function normalize(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/&/g,' and ').replace(/[#♯]/g,' sharp ').replace(/♭/g,' flat ').replace(/\+/g,' positive ').replace(/-\s*$/g,' negative ')
    .replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}

export const prompts = rawPrompts.concat(generalKnowledge,calendarQuestions).map(([id,category,text,groups,rule]) => ({
  id, category, text, rule,
  groups:groups.map(group => group.split(', ').map(answer => answer.split('|')))
}));

export function dateKey(time = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-GB',{ timeZone:'Europe/London', year:'numeric', month:'2-digit', day:'2-digit' })
    .formatToParts(time);
  const value = type => parts.find(part => part.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function dailyEdition(key) {
  if (key>=generalDailyStart) return 'general';
  return key>='2026-12-04' ? 'portfolio' : 'rally1';
}

export function midnight(key) {
  const nominal = Date.parse(key + 'T00:00:00Z') + 86400000;
  return dateKey(nominal - 3600000) !== key ? nominal - 3600000 : nominal;
}

export const localPool = prompts.filter(question => question.id.startsWith('wide-'));
const replacedPrompts = new Set(['symbols','rally-elements','rally-periodic-metal','borders','world','london','banks','orbits','cluedo','types','element']);
export const competitivePool = prompts.filter(question=>!/^(local|bonus|daily-general)-/.test(question.id)&&!question.rule&&question.groups.flat().length>=8&&!replacedPrompts.has(question.id));

export function shuffled(seed,pool=competitivePool) {
  let state = Array.from(seed).reduce((hash,c) => Math.imul(hash ^ c.charCodeAt(0),16777619) >>> 0,2166136261);
  const order = pool.map(question => question.id);
  for (let i = order.length - 1; i > 0; i--) {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const generalDailyStart='2026-12-04';
const openingGeneralDeck=['daily-general-south-america','daily-general-shrek','daily-general-world-cup','daily-general-nuts','daily-general-human-senses'];
const generalPools=new Map();
for (const question of prompts.filter(question=>question.id.startsWith('daily-general-'))) {
  if (!generalPools.has(question.category)) generalPools.set(question.category,[]);
  generalPools.get(question.category).push(question);
}
const generalCategories=Array.from(generalPools,([id,questions])=>{
  const first=questions.find(question=>openingGeneralDeck.includes(question.id));
  const rest=shuffled('general/questions/'+id,questions.filter(question=>question!==first));
  return {id,order:first?[first.id,...rest]:rest,used:0};
});
const generalByCategory=new Map(generalCategories.map(category=>[category.id,category]));
const generalCalendar=[];
let previousGeneralCategories=new Set();

function generalDailyDeck(key) {
  if (!generalCategories.length) return [];
  const target=Math.floor((Date.parse(key+'T00:00:00Z')-Date.parse(generalDailyStart+'T00:00:00Z'))/86400000);
  while (generalCalendar.length<=target) {
    const day=generalCalendar.length;
    const categories=day===0
      ? openingGeneralDeck.map(id=>prompts.find(question=>question.id===id).category)
      : shuffled('general/categories/'+day,generalCategories)
          .filter(id=>!previousGeneralCategories.has(id))
          .sort((a,b)=>generalByCategory.get(a).used-generalByCategory.get(b).used)
          .slice(0,5);
    previousGeneralCategories=new Set(categories);
    generalCalendar.push(categories.map(id=>{
      const category=generalByCategory.get(id);
      const question=category.order[category.used%category.order.length];
      category.used++;
      return question;
    }));
  }
  return generalCalendar[target] ?? [];
}

const dailyLanes = [
  ['Film','TV','Music','Books','Art'],
  ['Geography','History'],
  ['Sport'],
  ['Science','Nature'],
  ['Games','Everyday','Culture','Numbers','Maths','Food','Business','Words']
];

export function dailyDeck(key) {
  if (key >= '2026-12-11') return scheduledQuestions(key);
  if (key >= '2026-12-10') {
    const day = Math.floor((Date.parse(key+'T00:00:00Z')-Date.UTC(2026,11,10))/86400000);
    const start = day*5;
    const order = shuffled('wide-cycle/'+Math.floor(day/localPool.length),localPool.filter(q=>!q.id.startsWith('wide-cal-')));
    return Array.from({length:5},(_,i)=>order[(start+i)%order.length]);
  }
  if (key>=generalDailyStart) return generalDailyDeck(key);
  if (!competitivePool.length) return [];
  if (key==='2026-12-03') return ['rally-harry-films','rally-south-america','rally-prem-2425','rally-elements-all','rally-phonetic'];
  const day = Math.floor((Date.parse(key+'T00:00:00Z')-Date.UTC(2026,11,3))/86400000);
  const carousel = dailyLanes.map((categories,index) => {
    const pool = competitivePool.filter(question=>categories.includes(question.category) &&
      (key>='2026-12-05' || !question.id.startsWith('extra-')));
    const fresh = question=>/^(rally|extra)-/.test(question.id);
    const ids = [...shuffled('guessmint/fresh/'+index,pool.filter(fresh)),...shuffled('guessmint/archive/'+index,pool.filter(question=>!fresh(question)))];
    return ids[((day%ids.length)+ids.length)%ids.length];
  });
  const first = ((day%dailyLanes.length)+dailyLanes.length)%dailyLanes.length;
  return carousel.slice(first).concat(carousel.slice(0,first));
}

export function publicPrompt(id) {
  const {category,text} = prompts.find(question => question.id === id);
  return {category,text};
}

function rankedAnswers(id,history) {
  let answers = prompts.find(question => question.id === id).groups.flat();
  const rule=prompts.find(question=>question.id===id).rule;
  if (!rule && history?.total>=20) {
    answers=answers.map((names,index)=>({
      names, weight:(history.picks[names[0]] ?? 0)+4*(1-index/answers.length)
    })).sort((a,b)=>b.weight-a.weight).map(entry=>entry.names);
  }
  return answers.map((names,index)=>({
    names,tier:rule ? numericMatch(rule,names[0]).tier : Math.round(index * (tiers.length-1) / Math.max(1,answers.length-1))
  }));
}

export function answerChoices(id,history,legacy=false) {
  const answers = rankedAnswers(id,history);
  const rule=prompts.find(question=>question.id===id).rule;
  return (legacy?legacyTiers:tiers).flatMap(({label,gain},tier) => {
    const names = answers.filter(entry=>entry.tier===tier).map(entry=>entry.names[0]);
    return names.length ? [{label,gain,answers:names,examples:!!rule}] : [];
  });
}

function numericMatch(rule,value) {
  const digits=value.trim().replace(/(?<=\d)[ ,](?=\d)/g,'');
  if (!/^[1-9][0-9]*$/.test(digits)) return null;
  const eligible=rule==='two-seven' ? /^[27]+$/.test(digits) && digits.includes('2') && digits.includes('7') :
    digits.length>=3 && digits===Array.from(digits).reverse().join('');
  if (!eligible) return null;
  const minimum=rule==='two-seven'?2:3;
  return {names:[digits],tier:Math.min(tiers.length-1,digits.length-minimum),corrected:false};
}

// Allow one insertion, deletion, substitution or adjacent transposition.
function oneEdit(first,second) {
  if (Math.abs(first.length-second.length)>1) return false;
  let index = 0;
  while (index<Math.min(first.length,second.length) && first[index]===second[index]) index++;
  const a = first.slice(index), b = second.slice(index);
  if (a.length>b.length) return a.slice(1)===b;
  if (b.length>a.length) return b.slice(1)===a;
  return a.slice(1)===b.slice(1) ||
    (a.length>=2 && a[0]===b[1] && a[1]===b[0] && a.slice(2)===b.slice(2));
}

function matchAnswer(id,answer,history) {
  const prompt=prompts.find(question=>question.id===id);
  if (prompt.rule) return numericMatch(prompt.rule,answer);
  const response=normalize(answer);
  if (!response) return null;
  return rankedAnswers(id,history).find(entry=>entry.names.some(name=>normalize(name)===response));
}

function editDistance(first,second) {
  if (Math.abs(first.length-second.length)>2) return 3;
  let prior=Array.from({length:second.length+1},(_,index)=>index);
  let earlier=prior;
  for (let row=1;row<=first.length;row++) {
    const current=[row];
    for (let column=1;column<=second.length;column++) {
      const cost=first[row-1]===second[column-1]?0:1;
      let value=Math.min(current[column-1]+1,prior[column]+1,prior[column-1]+cost);
      if (row>1 && column>1 && first[row-1]===second[column-2] && first[row-2]===second[column-1]) {
        value=Math.min(value,earlier[column-2]+1);
      }
      current.push(value);
    }
    earlier=prior;
    prior=current;
  }
  return prior[second.length];
}

export function closeAnswers(id,answer) {
  const prompt=prompts.find(question=>question.id===id);
  const response=normalize(answer);
  if (prompt.rule || response.length<4 || matchAnswer(id,answer)) return [];
  const matches=rankedAnswers(id).flatMap(entry=>{
    const distances=entry.names.map(normalize).filter(candidate=>candidate.length>=4).map(candidate=>{
      if (candidate.replaceAll(' ','')===response.replaceAll(' ','')) return 1;
      if (oneEdit(response,candidate)) return 1;
      return Math.min(response.length,candidate.length)>=8 && response.slice(0,2)===candidate.slice(0,2)
        ? editDistance(response,candidate)
        : 3;
    });
    const distance=Math.min(...distances);
    return distance<=2 ? [{answer:entry.names[0],distance}] : [];
  }).sort((first,second)=>first.distance-second.distance);
  return matches.filter(match=>match.distance===matches[0]?.distance).slice(0,3).map(match=>match.answer);
}

export function settle(id,balance,answer,pass=false,history,legacy=false) {
  if (pass) return {kind:'pass',delta:0,balance};
  const match=matchAnswer(id,answer,history);
  if (!match) return {kind:'miss',delta:0,balance};
  const {tier,names} = match;
  const {label,gain} = (legacy?legacyTiers:tiers)[tier];
  const cents=Math.round(balance*100);
  const profit=legacy ? Math.round(Math.min(balance,100)*gain/100)*100 : Math.round(cents*gain/100);
  return {kind:'hit',label,tier,matched:names[0],gain,delta:profit/100,balance:(cents+profit)/100,
    ...(legacy && {legacy:true}),
    ...(history?.total>=20 && {sample:history.total,previousPicks:history.picks[names[0]] ?? 0})};
}

export function resolveSubmission(id,balance,deadline,confirmation,data,now,history,legacy=false) {
  if (now>=deadline) return {result:{kind:'timeout',delta:0,balance}};
  if (confirmation) {
    if (data.choice===-1) return {retry:true};
    if (!Number.isInteger(data.choice) || !confirmation.options[data.choice]) return null;
    const result=settle(id,balance,confirmation.options[data.choice],false,history,legacy);
    return {result:{...result,corrected:true}};
  }
  if (data.timeout || Object.hasOwn(data,'choice')) return null;
  if (data.pass) return {result:settle(id,balance,'',true)};
  const result=settle(id,balance,data.answer,false,history,legacy);
  if (result.kind==='hit') return {result};
  const options=closeAnswers(id,data.answer);
  return options.length
    ? {confirmation:{answer:data.answer,options,until:deadline}}
    : {retry:true};
}

export function questionInventory() {
  const counts=competitivePool.map(question=>({count:question.groups.flat().length,open:!!question.rule}));
  return {daily:generalCategories.reduce((total,category)=>total+category.order.length,0),
    competitive:counts.length,local:localPool.length,
    listed:counts.reduce((total,item)=>total+item.count,0),open:counts.filter(item=>item.open).length};
}

export function rank(players) {
  let place = 0;
  let last = null;
  return [...players].sort((a,b) => b.balance - a.balance || a.name.localeCompare(b.name)).map((player,index) => {
    if (last !== player.balance) place = index + 1;
    last = player.balance;
    return {...player, place};
  });
}
