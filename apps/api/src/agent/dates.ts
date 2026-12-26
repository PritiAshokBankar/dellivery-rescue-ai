import { istDate, Slot, weekday, now } from '../common/clock';
import { stem, test, word } from './lexicon';

const D = (s: string) => word(s.normalize('NFC').replace(/\u093c/g, ''));
interface Hit { at: number; end: number; iso: string }

const WEEKDAYS: [number, string, string, string][] = [
  [0, 'sun|sunday|sundays|ravivaa?r|itwaa?r', 'रविवार|इतवार|संडे', 'ஞாயிறு|ஞாயிற்று|சண்டே'],
  [1, 'mon|monday|somwaa?r|somvaa?r', 'सोमवार|मंडे', 'திங்கள்|திங்கட்|மண்டே'],
  [2, 'tue|tues|tuesday|mangalwaa?r|mangalvaa?r|mangal', 'मंगलवार|मंगल|ट्यूजडे', 'செவ்வாய்'],
  [3, 'wed|wednesday|budhwaa?r|budhvaa?r', 'बुधवार|बुध', 'புதன்'],
  [4, 'thu|thur|thurs|thursday|guruwaa?r|guruvaa?r|veerwaa?r|brihaspativaa?r', 'गुरुवार|गुरूवार|बृहस्पतिवार|वीरवार', 'வியாழன்|வியாழ'],
  [5, 'fri|friday|shukrawaa?r|shukravaa?r|jumma', 'शुक्रवार|फ्राइडे', 'வெள்ளி'],
  [6, 'sat|saturday|shaniwaa?r|shanivaa?r', 'शनिवार|सैटरडे', 'சனி'],
];
const MONTHS = ['jan(?:uary)?|जनवरी|ஜனவரி', 'feb(?:ruary)?|फरवरी|பிப்ரவரி', 'mar(?:ch)?|मार्च|மார்ச்', 'apr(?:il)?|अप्रैल|ஏப்ரல்', 'may|मई|மே', 'june?|जून|ஜூன்', 'july?|जुलाई|ஜூலை', 'aug(?:ust)?|अगस्त|ஆகஸ்ட்', 'sept?(?:ember)?|सितंबर|सितम्बर|செப்டம்பர்', 'oct(?:ober)?|अक्टूबर|அக்டோபர்', 'nov(?:ember)?|नवंबर|नवम्बर|நவம்பர்', 'dec(?:ember)?|दिसंबर|दिसम्बर|டிசம்பர்'];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'ஒரு': 1, 'இரண்டு': 2, 'ரெண்டு': 2, 'மூன்று': 3, 'மூணு': 3, 'நான்கு': 4, 'ஐந்து': 5 };
const NUMRE = `\\d{1,2}|${Object.keys(NUM).join('|')}`;
const NEG = '(?:not|nahi+n?|nhi|nai|mat|naa|except|नहीं|नही|मत|இல்லை|வேண்டாம்|முடியாது|vendam|illai)';

function all(re: RegExp, t: string, f: (m: RegExpMatchArray) => string | undefined): Hit[] {
  return [...t.matchAll(re)].flatMap((m) => { const iso = f(m); return iso ? [{ at: m.index!, end: m.index! + m[0].length, iso }] : []; });
}
function calendar(day: number, month: number | undefined, year?: number): string | undefined {
  const today = istDate(0), [y, m] = today.split('-').map(Number);
  if (day < 1 || day > 31) return undefined;
  const mk = (yy: number, mm: number) => `${yy + Math.floor((mm - 1) / 12)}-${String(((mm - 1) % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (month === undefined) { const d = mk(y, m); return d >= today ? d : mk(y, m + 1); } // "28 tarikh"
  if (year) return mk(year < 100 ? 2000 + year : year, month);
  const d = mk(y, month);
  return Date.parse(d) < Date.parse(today) - 60 * 86400_000 ? mk(y + 1, month) : d; // "2 Jan" said in December
}

/** Reads dates out of already normalised text. A date the customer rules out ("not tomorrow") or that is history ("kal ghar pe nahi tha") is skipped. */
export function parseDate(t: string): { iso?: string; ambiguous: boolean } {
  const hits: Hit[] = [];
  const add = (h: Hit[]) => { for (const x of h) if (!hits.some((y) => x.at < y.end && y.at < x.end)) hits.push(x); };
  const off = (re: RegExp, o: number) => add(all(re, t, () => istDate(o)));

  add(all(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, t, (m) => calendar(+m[3], +m[2], +m[1])));
  add(all(/(?<![\d/-])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d/])/g, t, (m) => (+m[2] >= 1 && +m[2] <= 12 && +m[1] <= 31 ? calendar(+m[1], +m[2], m[3] ? +m[3] : undefined) : undefined)));
  MONTHS.forEach((names, i) => {
    add(all(D(`(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ?(?:${names})(?: (\\d{4}))?`), t, (m) => calendar(+m[1], i + 1, m[2] ? +m[2] : undefined)));
    add(all(D(`(?:${names}) (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`), t, (m) => calendar(+m[1], i + 1, m[2] ? +m[2] : undefined)));
  });
  add(all(D('(\\d{1,2})(?:st|nd|rd|th)?(?: ko)? ?(?:tarikh|tareekh|taareekh|tareek|तारीख|தேதி|ஆம் தேதி|ம் தேதி|date)'), t, (m) => calendar(+m[1], undefined)));
  add(all(D('(?:on |the )+(\\d{1,2})(?:st|nd|rd|th)'), t, (m) => calendar(+m[1], undefined)));

  const n = (s: string) => NUM[s] ?? +s;
  add(all(D(`(?:in|after|within) (${NUMRE}) (?:more )?days?|(${NUMRE}) days? (?:later|after|from now)`), t, (m) => istDate(n(m[1] ?? m[2]))));
  add(all(D(`(${NUMRE}) (?:din|dino|dinon|दिन|दिनों) (?:ke |के |mein |में )?(?:baad|bad|बाद|mein|में)?`), t, (m) => istDate(n(m[1]))));
  add(all(stem(`(${NUMRE}) (?:நாட்கள்|நாள்|நாட்களுக்கு|நாளில்)`), t, (m) => istDate(n(m[1]))));
  off(D('next week|agle (?:hafte|week|haftey)|अगले (?:हफ्ते|सप्ताह)|next month|agle mahine|अगले महीने'), 7);
  off(stem('அடுத்த வார|அடுத்த மாத'), 7);

  off(D("day after tomorrow|day after tmrw|day after tom|overmorrow|parso+n?|परसों|परसो|naalai marunaa?l|nalaiku marunaa?l|naalanaikku"), 2);
  off(stem('நாளை மறுநாள்|நாளை மறு நாள்|நாளைக்கு மறுநாள்|நாளன்னைக்கு|மறுநாள்'), 2);
  off(D('narso+n?|tarso+n?|नरसों|तरसों'), 3);
  off(D('tomorrow|tommorow|tommorrow|tomorow|tmrw|tmr|tmrow|2morrow|kal|kl|कल|naalai|nalaiku|naalaiku|naalaikku|next day|agle din'), 1);
  off(stem('நாளை|நாளைக்கு'), 1);
  off(D('today|tonight|aaj|aj|आज|inniku|innaiku|innikku|right now|abhi|अभी'), 0);
  off(stem('இன்று|இன்னைக்கு|இப்போது|இப்பவே'), 0);
  const today = weekday(istDate(0));
  for (const [wd, latin, hi, ta] of WEEKDAYS) {
    const o = (wd - today + 7) % 7 || 7; // the weekday it already is means next week
    off(D(`${latin}|${hi}`), o);
    off(stem(ta), o);
  }

  hits.sort((a, b) => a.at - b.at);
  const PAST = D('tha|thi|the|aaya|aaye|gaya|gayi|था|थी|थे|आया|आए|yesterday');
  const live = hits.filter((h, i) => {
    const clauseEnd = Math.min(...[t.slice(h.end).search(/[,.;\n।!?]/), (hits[i + 1]?.at ?? Infinity) - h.end].map((x) => (x < 0 ? t.length : x))) + h.end;
    const tail = t.slice(h.end, clauseEnd), word1 = t.slice(h.at, h.end);
    if (new RegExp(`^(?: (?:ko|ke|mein|me|tak|को|में))?(?: (?:subah|dopahar|shaam|morning|afternoon|evening|सुबह|दोपहर|शाम|காலை|மாலை|மதியம்))? ${NEG}(?![\\p{L}\\p{M}])`, 'iu').test(tail)) return false;
    if (/(?<!\p{L})(?:not|except|instead of|other than)(?: on| for)? $/iu.test(t.slice(0, h.at))) return false;
    if (/^(kal|kl|कल)$/.test(word1) && test(PAST, tail)) return false; // कल is both yesterday and tomorrow; the verb decides
    return true;
  });
  const distinct = [...new Set(live.map((h) => h.iso))];
  // "Monday 28 Dec" gives one date. "tomorrow or Monday" needs a question.
  const either = distinct.length > 1 && /(?<!\p{L})(?:or|ya|या|அல்லது)(?!\p{L})/iu.test(t);
  return either ? { ambiguous: true } : { iso: live.at(-1)?.iso, ambiguous: false };
}

export function parseSlot(t: string): Slot | undefined {
  const found = new Map<Slot, number>();
  const put = (s: Slot, re: RegExp) => { for (const m of t.matchAll(re)) {
    if (new RegExp(`^(?: (?:ko|mein|me|को|में))? ${NEG}(?![\\p{L}\\p{M}])`, 'iu').test(t.slice(m.index! + m[0].length))) continue;
    if (/(?<!\p{L})not(?: in the)? $/iu.test(t.slice(0, m.index))) continue;
    found.set(s, m.index!);
  } };
  put('morning', D('morning|mornings|mrng|forenoon|before noon|subah|subha|subeh|savere|sawere|सुबह|सवेरे|मॉर्निंग|kaalai|kaalaila'));
  put('morning', stem('காலை'));
  put('afternoon', D('afternoon|aftrnoon|noon|lunch ?time|after lunch|dopahar|dopeher|dopahr|dophar|dupahar|दोपहर|दुपहर|madhiyam|mathiyam|madhyanam'));
  put('afternoon', stem('மதிய|மத்தியான|பிற்பகல்'));
  put('evening', D('evening|evng|eve|night|tonight|after work|after office|shy?aa?m|saam|sanjh|raat|शाम|सायं|रात|maalai|maalaila|saayangalam|sayangalam|sayantharam'));
  put('evening', stem('மாலை|சாயங்கால|சாயந்திர|இரவு|ராத்திரி'));
  if (found.size) return [...found].sort((a, b) => a[1] - b[1]).at(-1)![0];
  const h = t.match(/(?<![\d/-])(\d{1,2})(?:[:.](\d{2}))? ?(a\.?m\.?|p\.?m\.?|baje|bje|बजे|மணி|o'?clock)/iu) ?? t.match(/(?:after|before|by|around|at) (\d{1,2})()()(?!\d|\s*(?:days?|st|nd|rd|th))/i);
  if (!h) return undefined;
  let hour = +h[1];
  if (hour > 23) return undefined;
  if (/^p/i.test(h[3] ?? '') && hour < 12) hour += 12;
  else if (!/^a/i.test(h[3] ?? '') && hour < 8) hour += 12; // "5 baje" is never 5 a.m. for a courier
  if (/^before /i.test(h[0])) hour -= 1;
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}
/** exported for the header clock in logs and tests */
export const today = () => istDate(0, now());
