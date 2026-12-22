import type { Question } from './types';

/** Påhittade låtsasfrågor. Används i provläge, tester och demos. Aldrig i skarpt spel. */
export const PRACTICE: Question[] = [
  ['Hur många pepparkakor äter tomtenissen Knut på en vanlig tisdag?', 'pepparkakor', 37],
  ['Hur många meter lång är den påhittade halsduken Långa Lena?', 'meter', 128],
  ['Hur många gånger nyser renen Snorfrid innan frukost?', 'gånger', 14],
  ['Hur mycket väger låtsasgranen på Hittepåtorget?', 'kilo', 2450],
  ['Hur många strumpor saknas i Trollmors tvättkorg?', 'strumpor', 311],
  ['Hur högt kan den uppdiktade snögubben Kurt hoppa?', 'meter', 1.6],
  ['Hur många lampor lyser i det påhittade slottet Blinkeborg?', 'lampor', 18500],
  ['Hur många minuter tar det för sagotrollet Bo att koka gröt?', 'minuter', 52],
  ['Hur många köttbullar rullar jätten Ture på en timme?', 'köttbullar', 940],
  ['Hur gammal är den påhittade isbjörnen Birgitta?', 'år', 23],
  ['Hur många julsånger kan låtsaspapegojan Polly?', 'sånger', 76],
  ['Hur många knappar har kung Knapps finaste rock?', 'knappar', 209],
].map(([text, unit, answer], i) => ({ id: `p${i + 1}`, text, unit, answer }) as Question);
