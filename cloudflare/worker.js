import {londonDay} from './charts.js';
export {MarketDay} from './charts.js';
const gameOrigin = 'https://back-it-daily-market.exoticpenny8.chatgpt.site';
const currencyFunction = 'https://leafy-profiterole-7e3c45.netlify.app/.netlify/functions/currency';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    if (url.pathname === '/api/stocks' || url.pathname === '/api/stocks/submit') {
      const expected = url.pathname.endsWith('/submit') ? 'POST' : 'GET';
      if (request.method !== expected) return new Response(null, {status:405});
      const day = londonDay();
      url.searchParams.set('day', day);
      return env.CHARTS.get(env.CHARTS.idFromName(day)).fetch(new Request(url, request));
    }

    const target = url.pathname === '/api/currency'
      ? new URL(currencyFunction)
      : new URL(url.pathname, gameOrigin);
    target.search = url.search;

    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'x-backit-token', 'stripe-signature']) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name));
    }
    const cookies = (request.headers.get('cookie') || '').split(';')
      .map(part => part.trim()).filter(part => part.startsWith('guessmint_'));
    if (cookies.length) headers.set('cookie', cookies.join('; '));

    try {
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
        cache: 'no-store'
      });
      const response = new Response(upstream.body, upstream);
      response.headers.set('cache-control', 'private, no-store');
      return response;
    } catch {
      return Response.json({error:'The game service could not be reached. Please try again.'},
        {status:502, headers:{'cache-control':'no-store'}});
    }
  }
};
