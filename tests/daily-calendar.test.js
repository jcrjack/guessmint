import assert from 'node:assert/strict';
import test from 'node:test';
import {calendarLanes} from '../public/calendar-bank.js';
import {scheduledQuestions} from '../public/daily-calendar.js';
import {dailyDeck,localPool} from '../public/market.js';

test('daily editions keep all five questions out of the preceding 31 days',()=>{
  const byId=new Map(localPool.map(q=>[q.id,q]));
  const ids=calendarLanes.flat();
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(new Set(ids.map(id=>byId.get(id).text)).size,ids.length);
  for(const lane of calendarLanes)assert.ok(lane.length>=32);
  const launchPrompts='months olympian pixar zodiac chess f1 south-america states notes planets primes bond'.split(' ');
  const seen=new Map(launchPrompts.map(id=>['wide-'+id,-1]));
  for(let i=0;i<3660;i++){
    const date=new Date(Date.UTC(2026,11,11+i)).toISOString().slice(0,10);
    const deck=scheduledQuestions(date);
    assert.equal(deck.length,5);
    assert.deepEqual(dailyDeck(date),deck);
    for(const id of deck){
      assert.ok(byId.get(id).groups.flat().length>=3);
      assert.ok(!seen.has(id)||i-seen.get(id)>31,id+' repeated on '+date);
      seen.set(id,i);
    }
  }
});
