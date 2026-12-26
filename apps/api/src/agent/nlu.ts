import { parseAddress } from './address';
import { parseDate, parseSlot } from './dates';
import { detectLang, is, normalise, RX } from './lexicon';
import { Asked, Intent, Understanding } from './types';

/** "நாளை வேண்டாம், வெள்ளி வாருங்கள்": it is the day that is refused, not the parcel. */
const RULED_OUT = /(?:நாளை\S*(?: மறுநாள்)?|இன்று|இன்னைக்கு|kal|aaj|parso|today|tomorrow|कल|आज|परसों|காலை\S*|மாலை\S*|subah|shaam|सुबह|शाम) (?:ko |को )?(?:வேண்டாம்|வேணாம்|nahi chahiye|नहीं चाहिए|vendam)/giu;

/** Rules first: free, instant, testable, and nothing leaves the building. The LLM is asked only when this finds nothing. */
export function understand(raw: string, ctx: { reason: string; asked: Asked }): Understanding {
  const t = normalise(raw);
  const u: Understanding = { lang: detectLang(raw), intents: new Set<Intent>(), source: 'rules' };
  const add = (i: Intent, when: boolean) => { if (when) u.intents.add(i); };

  if (is('optOut', t)) { u.intents.add('opt_out'); return u; }
  add('injection', is('injection', t));

  // Address reading only runs where an address is plausible, otherwise "2 baje, Sector mein" becomes a street.
  const addrAsked = ['address', 'line1', 'landmark', 'pincode'].includes(ctx.asked ?? '');
  const hasPin = /(?<![\d/-])\d{6}(?![\d/-])/.test(t);
  let rest = t;
  if (is('noLandmark', t) && (ctx.asked === 'landmark' || /landmark|लैंडमार्क|லேண்ட்மார்க்/.test(t))) u.noLandmark = true;
  if (ctx.reason === 'ADDRESS_ISSUE' || addrAsked || is('addressWord', t) || hasPin) {
    const bareReply = /^(?:\W*(?:yes|no|ok|okay|haan|nahi|ji|correct|हाँ|नहीं|ஆம்|சரி|இல்லை)\W*)+$/iu.test(t) || u.noLandmark || is('greeting', t) || is('human', t) || is('abuse', t) || is('rto', t) || is('offTopic', t);
    const a = parseAddress(raw, bareReply && ctx.asked === 'landmark' ? null : ctx.asked);
    // Without an address keyword, a landmark alone must not hijack "I am near the office, come tomorrow".
    if (a.landmark && !a.line1 && !a.pincode && !addrAsked && !is('addressWord', t) && ctx.reason !== 'ADDRESS_ISSUE') a.landmark = undefined;
    if (ctx.asked === 'landmark' && a.landmark && (parseDate(t).iso || parseSlot(t)) && !/near|landmark|paas|पास|அருகில்/i.test(t)) a.landmark = undefined;
    Object.assign(u, { line1: a.line1, landmark: u.noLandmark ? undefined : a.landmark, pincode: a.pincode });
    rest = normalise(a.rest);
  }
  add('address', !!(u.line1 || u.landmark || u.pincode || u.noLandmark || is('addressWord', t)));

  const d = parseDate(rest);
  u.date = d.iso;
  u.dateAmbiguous = d.ambiguous;
  u.slot = parseSlot(rest);
  u.anySlot = !u.slot && is('anySlot', rest);
  u.callBefore = is('callBefore', rest);

  const when = !!(u.date || u.slot || u.anySlot || d.ambiguous);
  add('abuse', is('abuse', rest));
  add('promise', is('promise', rest));
  add('already_paid', is('paid', rest));
  add('already_received', is('received', rest) && !/not|nahi|never|नहीं|இல்லை/.test(rest));
  add('wrong_person', is('wrongPerson', rest));
  add('human', is('human', rest) && !u.callBefore);

  const keep = is('keep', rest);
  u.neverOrdered = is('neverOrdered', rest);
  const wants = /(?<!\p{L})(?:deliver\w*|bhej (?:do|dijiye|dena)|aa ?(?:jao|jaiye|jana)|come|send it|भेज|आ जाइ|आ जाओ|அனுப்புங்க|வாருங்கள்|வாங்க)/iu.test(rest);
  // "Not tomorrow, deliver Monday evening" and "brother ordered it, deliver tomorrow" are deliveries, not refusals.
  // "paise wapas" asks for money, not for the parcel to go back.
  const goods = RX.promise.reduce((x, re) => x.replace(re, ' '), rest).replace(RULED_OUT, ' ');
  const refuses = (is('rto', goods) || u.neverOrdered) && !keep && !(when && wants && !/(?<!\p{L})(?:cancel|return|रद्द|வேண்டாம்|ரத்து)/iu.test(rest));
  add('rto', refuses);
  const noOnline = is('notPrepaid', rest);
  add('prepaid', is('prepaid', rest) && !noOnline && !u.intents.has('already_paid'));
  add('want', keep || (is('want', rest) && !refuses) || (noOnline && !u.intents.has('prepaid')));
  add('off_topic', is('offTopic', rest) && !u.slot && !wants);
  add('greeting', is('greeting', rest));
  add('thanks', is('thanks', rest));
  add('affirm', is('affirm', rest));
  add('deny', is('deny', rest) && !/no problem|no issue|koi baat nahi|कोई बात नहीं/.test(rest) && !refuses && !noOnline && !keep && !u.noLandmark);
  if (u.intents.has('off_topic') && !u.slot) u.date = undefined; // "aaj match kaun jeeta" is not a delivery date
  return u;
}

/** Anything the policy can act on. If false, the message is worth an LLM look. */
export const isClear = (u: Understanding) => u.intents.size > 0 || !!(u.date || u.slot || u.anySlot || u.dateAmbiguous);
