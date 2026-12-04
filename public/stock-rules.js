export const stockSamples=48;
export const stockRevealIndex=11;

export function stockScore(actual,guess,tolerance=22) {
  const errors=actual.slice(stockRevealIndex+1).map((value,index)=>value-guess[index]);
  const average=Math.sqrt(errors.reduce((sum,error)=>sum+error**2,0)/errors.length);
  return {score:Math.round(100*Math.exp(-average/tolerance)),average:Math.round(average*10)/10};
}

export function stockBounds(visible) {
  const smallest=Math.min(0,...visible);
  const largest=Math.max(0,...visible);
  return {min:Math.max(-100,Math.floor((smallest-50)/25)*25),max:Math.max(125,Math.ceil((largest+75)/25)*25)};
}

export function currencyBounds(visible) {
  const first=visible[0];
  const min=Math.max(0,Math.min(...visible)-first*.12);
  const max=Math.max(...visible)+first*.12;
  return {min:Math.floor(min*1e5)/1e5,max:Math.ceil(max*1e5)/1e5};
}
