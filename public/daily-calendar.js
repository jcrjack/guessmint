import {calendarLanes} from './calendar-bank.js';

// Each lane is a fixed, interleaved rotation of at least 32 different prompts.
// Keep existing editions stable when introducing a future bank revision.
export function scheduledQuestions(date) {
  const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
  const questions=calendarLanes.map(lane=>lane[day%lane.length]);
  const first=day%questions.length;
  return questions.slice(first).concat(questions.slice(0,first));
}
