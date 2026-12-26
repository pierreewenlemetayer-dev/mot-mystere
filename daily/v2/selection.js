// Mot Mystère: the daily word is capped from the next Paris day.
// Keep the original v1 selection for every date already assigned.
import {dayNumber,shuffleDeck,dailyTarget} from "../v1/daily.js";
export const CAPPED_FROM="2026-12-27";
export function prepareDailyDecks(entries){
  const legacy=shuffleDeck(entries);
  const capped=legacy.filter(entry=>entry.key.length>=5&&entry.key.length<=10);
  if(!capped.length)throw Error("Corpus quotidien vide");
  const previousDate=new Date((dayNumber(CAPPED_FROM)-1)*86400000).toISOString().slice(0,10);
  if(capped.length>1&&capped[0].key===dailyTarget(legacy,previousDate).key)capped.push(capped.shift());
  return {legacy,capped};
}
export function dailyTargetForDate(decks,date){
  if(date<CAPPED_FROM)return dailyTarget(decks.legacy,date);
  return decks.capped[(dayNumber(date)-dayNumber(CAPPED_FROM))%decks.capped.length];
}
