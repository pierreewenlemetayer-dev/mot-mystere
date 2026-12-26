import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {day,shuffleDeck,dailyTarget} from "../daily/v1/daily.js";
const json=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const targets=json("../daily/v1/targets.json"),allowed=new Set(json("../daily/v1/allowed.json"));
test("Paris: hiver, été et date identique pour tous",()=>{
  assert.equal(day(Date.parse("2026-12-26T22:59:59Z")),"2026-12-26");
  assert.equal(day(Date.parse("2026-12-26T23:00:00Z")),"2026-12-27");
  assert.equal(day(Date.parse("2027-07-14T21:59:59Z")),"2027-07-14");
  assert.equal(day(Date.parse("2027-07-14T22:00:00Z")),"2027-07-15");
});
test("Tirage indépendant de l'ordre du corpus, cibles autorisées et sans répétition sur un cycle",()=>{
  const deck=shuffleDeck(targets),deck2=shuffleDeck([...targets].reverse()),seen=new Set();
  for(let i=0;i<deck.length;i++){
    const d=new Date(Date.UTC(2026,11,26+i)).toISOString().slice(0,10),target=dailyTarget(deck,d);
    assert.deepEqual(target,dailyTarget(deck2,d));assert(allowed.has(target.key));seen.add(target.key);
  }
  assert.equal(seen.size,deck.length);
});

import {CAPPED_FROM,prepareDailyDecks,dailyTargetForDate} from "../daily/v2/selection.js";
test("Le 26 décembre reste identique ; à partir du 27, les cibles font 5 à 10 lettres",()=>{
  const legacy=shuffleDeck(targets),decks=prepareDailyDecks(targets);
  const today="2026-12-26";
  assert.deepEqual(dailyTargetForDate(decks,today),dailyTarget(legacy,today));
  assert(dailyTargetForDate(decks,today).key.length<=10);
  assert.notEqual(dailyTargetForDate(decks,today).key,dailyTargetForDate(decks,CAPPED_FROM).key);
  const seen=new Set();
  for(let i=0;i<decks.capped.length;i++){
    const date=new Date(Date.UTC(2026,11,27+i)).toISOString().slice(0,10);
    const target=dailyTargetForDate(decks,date);
    assert(target.key.length>=5&&target.key.length<=10);
    assert(allowed.has(target.key));seen.add(target.key);
  }
  assert.equal(seen.size,decks.capped.length);
  assert.deepEqual(prepareDailyDecks([...targets].reverse()),decks);
});
