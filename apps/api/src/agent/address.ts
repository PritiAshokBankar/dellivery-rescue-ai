import { normalise, word, test } from './lexicon';

const SIGNAL = word(`flat|house|h\\.? ?no|door|plot|apartments?|apts?|appt|building|bldg|tower|block|wing|floor|sector|sec|lane|gali|galli|street|st|road|rd|cross|main|nagar|colony|enclave|extension|extn|layout|vihar|puram|society|residency|villa|phase|marg|chowk|bazaar|bazar|ward|village|makaa?n|room|shop|no|stage|park|avenue|heights|complex|मकान|फ्लैट|गली|सड़क|सडक|नगर|कॉलोनी|सेक्टर|प्लॉट|रोड|தெரு|நகர்|வீடு|பிளாட்|சாலை|பிளாக்`);
const PIN_WORD = "pin ?code|pincode|pin|zip(?: ?code)?|postal code|पिनकोड|पिन कोड|पिन|பின்கோடு|பின் கோடு|பின்";
const JUNK_LEAD = /^(?:[\s,:;.\-–]*(?:(?:it|this|that) is|it's|its|hai|is|the|my|mera|meri|new|naya|correct|right|sahi|full|complete|actual|address(?: is)?|pata|pata hai|please|deliver(?: it)? (?:to|at)|send(?: it)? to|yahan|yeh|ye|yes|haan|no|sorry|ok|okay|actually|मेरा|सही|नया|पूरा|पता|यह|है|हाँ|जी|என்|என்னுடைய|சரியான|புதிய|முகவரி|முழு)(?=[\s,:;.\-–]|$))+[\s,:;.\-–]*/iu;
const trim = (s: string) => s.replace(/^[\s,.:;।\-–]+|[\s,.:;।\-–]+$/g, '').replace(/\s+/g, ' ').replace(/(?:,\s*){2,}/g, ', ');

export interface Address { line1?: string; landmark?: string; pincode?: string; rest: string }

/**
 * Local, deterministic address reader. It exists so that a customer's address never has to be sent to an outside model.
 * `rest` is the message without address parts, so "2nd Cross" cannot be mistaken for a date.
 */
export function parseAddress(raw: string, asked: string | null): Address {
  let t = ' ' + raw.normalize('NFC').replace(/[\u200b-\u200d]/g, '').replace(/\s+/g, ' ') + ' ';
  const out: Address = { rest: raw };
  // Phone numbers are not PIN codes.
  t = t.replace(/(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, ' ');

  const labelled = t.match(new RegExp(`(?<![\\p{L}\\p{M}])(?:${PIN_WORD})(?![\\p{L}\\p{M}])[\\s:=\\-–]*(?:is|hai|number|no|है|code|कोड)?[\\s:=\\-–]*(\\d[\\d ]{2,8}\\d)`, 'iu'));
  const bare = [...t.matchAll(/(?<![\d/-])(\d{3} \d{3}|\d{5,7})(?![\d/-])/g)].at(-1);
  const only = asked === 'pincode' ? t.match(/(\d[\d ]{2,8}\d)/) : null;
  const pin = labelled ?? bare ?? only;
  if (pin) {
    out.pincode = pin[1].replace(/ /g, '');
    t = t.slice(0, pin.index!) + ' ' + t.slice(pin.index! + pin[0].length);
  }
  t = t.replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${PIN_WORD})(?![\\p{L}\\p{M}])\\s*(?:is|hai|है|:|-)?`, 'giu'), ' ');

  const before = "(?:ke|kay|k) (?:paas|pass|pas|saamne|samne|peeche|piche|bagal(?: mein)?|nazdeek|najdik|saath)|के (?:पास|सामने|पीछे|बगल में|नजदीक|नज़दीक|साथ)|அருகில்|அருகே|பக்கத்தில்|பக்கத்துல|எதிரில்|எதிரே|பின்னால்|கிட்ட|pakkathula|arugil|ethiril";
  const marks: RegExp[] = [
    /(?<!\p{L})(?:landmark|लैंडमार्क|லேண்ட்மார்க்)(?!\p{L})\s*(?:is|hai|:|-|–|है)?\s*([^,.;\n।]+)/iu,
    /(?<!\p{L})(?:near ?by|near to|near|opposite to|opposite|opp\.?|behind|next to|beside|adjacent to|in front of|close to)\s+(?:the |a )?([^,.;\n।]+)/iu,
    new RegExp(`([^,.;\\n।]+?)\\s+(?:${before})(?![\\p{L}\\p{M}])`, 'iu'),
  ];
  for (const re of marks) {
    const m = t.match(re);
    const v = m && trim(m[1].replace(/\s+(?:hai|है|is|please|pls)$/iu, '').replace(JUNK_LEAD, ''));
    if (m && v && v.length > 1 && !/^(?:nahi|nahin|no|none|नहीं|இல்லை|missing)/iu.test(v)) {
      out.landmark = v;
      t = t.slice(0, m.index!) + ' , ' + t.slice(m.index! + m[0].length);
      break;
    }
  }

  // Remaining sentences: the address line is the one that looks like an address, minus its lead-in.
  const parts = t.split(/।|(?<=[^\s.]{3,})\.(?=\s)|[!?\n;]|(?<=\p{L})\s*:\s+/u).map((p) => trim(p.replace(JUNK_LEAD, ''))).filter(Boolean);
  const looks = (p: string) => /\d/.test(p) && (test(SIGNAL, p) || /,/.test(p)) || /^(?:[A-Za-z]{1,2}[-/ ]?)?\d+[A-Za-z]?(?:[-/]\d+)?[ ,]+\p{L}{3}/u.test(p);
  const isTime = (p: string) => /\d\s*(?:baje|बजे|மணி|am|pm|days?|din|दिन)/iu.test(p) && !test(SIGNAL, p);
  const line = parts.filter((p) => looks(p) && !isTime(p)).sort((a, b) => b.length - a.length)[0];
  if (line) {
    const cut = trim(line.replace(/^.*?(?:address|pata|पता|முகவரி)\s*(?:is|hai|है|:|-)\s*/iu, '').replace(/^.*?(?<!\p{L})(?:deliver|send|come|shifted|moved)(?: it)?(?: to| at)\s+/iu, '').replace(JUNK_LEAD, ''));
    out.line1 = trim(cut.replace(/[,\s]+(?:and |aur |और )?(?:please |pls |just )?(?:come|deliver|send|bring|bhej\S*|aana|aa ?jao|भेज\S*|आइए|आना)(?!\p{L}).*$/iu, '').replace(/,?\s*(?:hai|है|please|pls)$/iu, ''));
  } else if (asked === 'line1' && parts.length && parts.join(' ').length > 5 && /\d/.test(parts.join(' '))) {
    out.line1 = trim(parts.join(', '));
  }
  if (asked === 'landmark' && !out.landmark && !out.line1 && !out.pincode) {
    const v = trim(raw.replace(JUNK_LEAD, '').replace(/\s+(?:hai|है)[\s.।]*$/iu, ''));
    if (v.length > 2 && v.length < 60) out.landmark = v;
  }
  let rest = raw;
  for (const v of [out.line1, out.landmark, pin?.[1]]) if (v) rest = rest.replace(v, ' ');
  out.rest = rest;
  return out;
}
/** A house or flat number is what the courier needs most. */
export const hasHouseNumber = (line1: string) => /\d/.test(normalise(line1));
