import { Slot } from '../common/clock';
import { Lang } from './types';

/**
 * Every customer-facing sentence lives here. The model never writes to a customer, so it cannot promise a refund,
 * leak data or be talked into anything. `t.formal` drops the emoji and greeting style for brands that want it.
 */
export type ReplyKey =
  | 'open_unreachable' | 'open_address' | 'open_future' | 'open_refused' | 'open_not_ordered' | 'open_cod'
  | 'reminder' | 'ask_when' | 'ask_slot' | 'ask_date' | 'ask_choice' | 'ask_cod_choice' | 'ask_change' | 'which_day'
  | 'sunday' | 'too_far' | 'past' | 'slot_passed' | 'ask_address' | 'ask_line1' | 'ask_landmark' | 'ask_pincode' | 'bad_pincode' | 'unserviceable'
  | 'confirm_reattempt' | 'confirm_address' | 'confirm_prepaid' | 'confirm_rto' | 'confirm_rto_not_ordered' | 'confirm_prepaid_reattempt' | 'confirm_address_reattempt'
  | 'done_reattempt' | 'done_address' | 'done_prepaid' | 'done_rto' | 'opted_out'
  | 'no_promise' | 'redirect' | 'close_politely' | 'handoff' | 'uncertain' | 'rejected' | 'already_done' | 'already_booked' | 'already_prepaid' | 'thanks' | 'kept';
export interface P {
  name?: string; brand?: string; item?: string; date?: string; slot?: Slot; dates?: string[]; line1?: string; landmark?: string; pincode?: string; amount?: number; formal?: boolean;
}

const LOCALE: Record<Lang, string> = { en: 'en-IN', hinglish: 'en-IN', hi: 'hi-IN', ta: 'ta-IN' };
export const fmtDate = (iso: string, l: Lang) =>
  new Intl.DateTimeFormat(LOCALE[l], { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC', numberingSystem: 'latn' }).format(new Date(iso + 'T00:00:00Z'));
const SLOT: Record<Lang, Record<Slot, string>> = {
  en: { morning: 'morning', afternoon: 'afternoon', evening: 'evening' },
  hinglish: { morning: 'subah', afternoon: 'dopahar', evening: 'shaam' },
  hi: { morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम' },
  ta: { morning: 'காலை', afternoon: 'மதியம்', evening: 'மாலை' },
};
type T = (p: P & { d: string; s: string; ds: string; addr: string; hi: string }) => string;
type Four = Record<Lang, T>;

const R: Record<ReplyKey, Four> = {
  open_unreachable: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. We tried to deliver your ${p.item} but could not reach you. Which day and time suits you: morning, afternoon or evening?`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। हम आपका ${p.item} देने आए थे, लेकिन आपसे संपर्क नहीं हो पाया। किस दिन और किस समय आएँ: सुबह, दोपहर या शाम?`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. Aapka ${p.item} deliver karne aaye the par aapse contact nahi ho paya. Kis din aur kis time aayein: subah, dopahar ya shaam?`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. உங்கள் ${p.item} கொண்டு வந்தோம், ஆனால் உங்களைத் தொடர்பு கொள்ள முடியவில்லை. எந்த நாள், எந்த நேரம் வரலாம்: காலை, மதியம் அல்லது மாலை?`,
  },
  open_address: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. The courier could not find your address for the ${p.item}. Please send the full address: house or flat number, street, a landmark and the 6-digit pincode.`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। ${p.item} के लिए कूरियर को आपका पता नहीं मिला। कृपया पूरा पता भेजें: मकान या फ्लैट नंबर, गली, पास का लैंडमार्क और 6 अंकों का पिनकोड।`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. ${p.item} ke liye courier ko aapka address nahi mila. Please poora address bhejiye: ghar ya flat number, gali, landmark aur 6 digit ka pincode.`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. ${p.item} டெலிவரிக்கு உங்கள் முகவரியைக் கண்டுபிடிக்க முடியவில்லை. முழு முகவரியை அனுப்புங்கள்: வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம் மற்றும் 6 இலக்க பின்கோடு.`,
  },
  open_future: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. You asked us to bring your ${p.item} later. Which day and time suits you: morning, afternoon or evening?`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। आपने ${p.item} बाद में लाने को कहा था। किस दिन और किस समय आएँ: सुबह, दोपहर या शाम?`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. Aapne ${p.item} baad mein laane ko kaha tha. Kis din aur kis time aayein: subah, dopahar ya shaam?`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. ${p.item} பிறகு கொண்டு வரச் சொன்னீர்கள். எந்த நாள், எந்த நேரம் வரலாம்: காலை, மதியம் அல்லது மாலை?`,
  },
  open_refused: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. Our courier noted that the ${p.item} was not accepted at the door. Would you like us to deliver it again, or return it?`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। कूरियर ने बताया कि ${p.item} नहीं लिया गया। क्या हम इसे दोबारा डिलीवर करें या वापस भेज दें?`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. Courier ne bataya ki ${p.item} accept nahi hua. Dobara deliver karein ya wapas bhej dein?`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. ${p.item} பெற்றுக்கொள்ளப்படவில்லை என்று கூரியர் தெரிவித்தார். மீண்டும் டெலிவரி செய்யலாமா அல்லது திருப்பி அனுப்பலாமா?`,
  },
  open_not_ordered: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. Our courier noted that you may not have ordered the ${p.item}. Could someone at home have ordered it? Tell us if we should deliver it again or return it.`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। कूरियर ने बताया कि शायद ${p.item} आपने ऑर्डर नहीं किया। क्या घर में किसी और ने ऑर्डर किया होगा? बताइए, दोबारा डिलीवर करें या वापस भेज दें?`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. Courier ne bataya ki shayad ${p.item} aapne order nahi kiya. Kya ghar mein kisi aur ne order kiya hoga? Bataiye, dobara deliver karein ya wapas bhej dein?`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. ${p.item} நீங்கள் ஆர்டர் செய்யவில்லை என்று கூரியர் தெரிவித்தார். வீட்டில் வேறு யாராவது ஆர்டர் செய்திருக்கலாமா? மீண்டும் டெலிவரி செய்யலாமா அல்லது திருப்பி அனுப்பலாமா?`,
  },
  open_cod: {
    en: (p) => `${p.hi} This is the delivery team for ${p.brand}. Your ${p.item} could not be delivered because the cash (₹${p.amount}) was not ready. You can pay online instead, or tell us a day and time when cash will be ready.`,
    hi: (p) => `${p.hi} हम ${p.brand} की डिलीवरी टीम से हैं। नकद (₹${p.amount}) तैयार न होने से ${p.item} डिलीवर नहीं हो पाया। आप ऑनलाइन भुगतान कर सकते हैं, या बताइए नकद किस दिन और समय तैयार रहेगा।`,
    hinglish: (p) => `${p.hi} Hum ${p.brand} ki delivery team se hain. Cash (₹${p.amount}) ready nahi tha isliye ${p.item} deliver nahi ho paya. Aap online pay kar sakte hain, ya bataiye cash kis din aur time ready rahega.`,
    ta: (p) => `${p.hi} நாங்கள் ${p.brand} டெலிவரி குழு. பணம் (₹${p.amount}) தயாராக இல்லாததால் ${p.item} டெலிவரி செய்ய முடியவில்லை. ஆன்லைனில் செலுத்தலாம், அல்லது பணம் எந்த நாள், எந்த நேரம் தயாராக இருக்கும் என்று சொல்லுங்கள்.`,
  },
  reminder: {
    en: (p) => `A quick reminder about your ${p.brand} delivery (${p.item}). Reply with a day and time, or tell us if you no longer want it. Reply STOP to end messages.`,
    hi: (p) => `आपकी ${p.brand} डिलीवरी (${p.item}) के बारे में याद दिला रहे हैं। दिन और समय बताइए, या बताइए अगर अब नहीं चाहिए। संदेश बंद करने के लिए STOP लिखें।`,
    hinglish: (p) => `Aapki ${p.brand} delivery (${p.item}) ka ek reminder. Din aur time bataiye, ya bataiye agar ab nahi chahiye. Messages band karne ke liye STOP likhein.`,
    ta: (p) => `உங்கள் ${p.brand} டெலிவரி (${p.item}) பற்றிய நினைவூட்டல். நாள் மற்றும் நேரத்தைச் சொல்லுங்கள், அல்லது வேண்டாம் என்றால் தெரிவியுங்கள். செய்திகளை நிறுத்த STOP என்று அனுப்புங்கள்.`,
  },
  ask_when: {
    en: (p) => `Sure. Which day and time should we come? Available days: ${p.ds}. Morning, afternoon or evening?`,
    hi: (p) => `ज़रूर। किस दिन और किस समय आएँ? उपलब्ध दिन: ${p.ds}। सुबह, दोपहर या शाम?`,
    hinglish: (p) => `Zaroor. Kis din aur kis time aayein? Available din: ${p.ds}. Subah, dopahar ya shaam?`,
    ta: (p) => `நிச்சயம். எந்த நாள், எந்த நேரம் வரலாம்? கிடைக்கும் நாட்கள்: ${p.ds}. காலை, மதியம் அல்லது மாலை?`,
  },
  ask_slot: {
    en: (p) => `${p.d}, got it. Which time suits you: morning, afternoon or evening?`,
    hi: (p) => `${p.d}, ठीक है। कौन सा समय ठीक रहेगा: सुबह, दोपहर या शाम?`,
    hinglish: (p) => `${p.d}, theek hai. Kaunsa time sahi rahega: subah, dopahar ya shaam?`,
    ta: (p) => `${p.d}, சரி. எந்த நேரம் வசதி: காலை, மதியம் அல்லது மாலை?`,
  },
  ask_date: {
    en: (p) => `Got it, ${p.s}. Which day? Available days: ${p.ds}.`,
    hi: (p) => `ठीक है, ${p.s}। किस दिन? उपलब्ध दिन: ${p.ds}।`,
    hinglish: (p) => `Theek hai, ${p.s}. Kis din? Available din: ${p.ds}.`,
    ta: (p) => `சரி, ${p.s}. எந்த நாள்? கிடைக்கும் நாட்கள்: ${p.ds}.`,
  },
  which_day: {
    en: (p) => `Please pick one day so the courier comes only once: ${p.ds}.`,
    hi: (p) => `कृपया एक दिन चुनें, ताकि कूरियर एक ही बार आए: ${p.ds}।`,
    hinglish: (p) => `Please ek din chuniye, taaki courier ek hi baar aaye: ${p.ds}.`,
    ta: (p) => `கூரியர் ஒரே முறை வர, ஒரு நாளைத் தேர்ந்தெடுங்கள்: ${p.ds}.`,
  },
  ask_choice: {
    en: () => `Would you like us to deliver it again, or return it? If you want it, tell us the day and time.`,
    hi: () => `क्या हम इसे दोबारा डिलीवर करें या वापस भेज दें? अगर चाहिए, तो दिन और समय बताइए।`,
    hinglish: () => `Dobara deliver karein ya wapas bhej dein? Agar chahiye toh din aur time bataiye.`,
    ta: () => `மீண்டும் டெலிவரி செய்யலாமா அல்லது திருப்பி அனுப்பலாமா? வேண்டும் என்றால் நாள் மற்றும் நேரத்தைச் சொல்லுங்கள்.`,
  },
  ask_cod_choice: {
    en: () => `Would you like to pay online, or keep cash ready for a new delivery? For cash, tell us the day and time.`,
    hi: () => `आप ऑनलाइन भुगतान करेंगे या नकद तैयार रखेंगे? नकद के लिए दिन और समय बताइए।`,
    hinglish: () => `Aap online pay karenge ya cash ready rakhenge? Cash ke liye din aur time bataiye.`,
    ta: () => `ஆன்லைனில் செலுத்துகிறீர்களா அல்லது பணம் தயாராக வைத்திருப்பீர்களா? பணம் என்றால் நாள் மற்றும் நேரத்தைச் சொல்லுங்கள்.`,
  },
  ask_change: {
    en: () => `No problem, nothing has been changed. What should be different?`,
    hi: () => `कोई बात नहीं, अभी कुछ बदला नहीं गया है। क्या ठीक करना है, बताइए?`,
    hinglish: () => `Koi baat nahi, abhi kuch change nahi kiya hai. Kya badalna hai, bataiye?`,
    ta: () => `பரவாயில்லை, எதுவும் மாற்றப்படவில்லை. எதை மாற்ற வேண்டும் என்று சொல்லுங்கள்?`,
  },
  kept: {
    en: (p) => `Okay, we will not return it. Which day and time should we deliver? Available days: ${p.ds}.`,
    hi: (p) => `ठीक है, हम इसे वापस नहीं भेजेंगे। किस दिन और समय डिलीवर करें? उपलब्ध दिन: ${p.ds}।`,
    hinglish: (p) => `Theek hai, hum ise wapas nahi bhejenge. Kis din aur time deliver karein? Available din: ${p.ds}.`,
    ta: (p) => `சரி, திருப்பி அனுப்ப மாட்டோம். எந்த நாள், எந்த நேரம் டெலிவரி செய்யலாம்? கிடைக்கும் நாட்கள்: ${p.ds}.`,
  },
  sunday: {
    en: () => `We do not deliver on Sundays.`, hi: () => `रविवार को डिलीवरी नहीं होती।`,
    hinglish: () => `Sunday ko delivery nahi hoti.`, ta: () => `ஞாயிற்றுக்கிழமை டெலிவரி இல்லை.`,
  },
  too_far: {
    en: (p) => `We can only schedule up to 3 days ahead. Available days: ${p.ds}. Which one suits you?`,
    hi: (p) => `हम केवल अगले 3 दिनों तक की डिलीवरी तय कर सकते हैं। उपलब्ध दिन: ${p.ds}। कौन सा ठीक रहेगा?`,
    hinglish: (p) => `Hum sirf agle 3 din tak schedule kar sakte hain. Available din: ${p.ds}. Kaunsa theek rahega?`,
    ta: (p) => `அடுத்த 3 நாட்களுக்குள் மட்டுமே திட்டமிட முடியும். கிடைக்கும் நாட்கள்: ${p.ds}. எது வசதி?`,
  },
  past: {
    en: (p) => `That date has passed. Available days: ${p.ds}. Which one suits you?`,
    hi: (p) => `वह तारीख निकल चुकी है। उपलब्ध दिन: ${p.ds}। कौन सा ठीक रहेगा?`,
    hinglish: (p) => `Woh date nikal chuki hai. Available din: ${p.ds}. Kaunsa theek rahega?`,
    ta: (p) => `அந்தத் தேதி முடிந்துவிட்டது. கிடைக்கும் நாட்கள்: ${p.ds}. எது வசதி?`,
  },
  slot_passed: {
    en: () => `That time has already passed today.`, hi: () => `आज का वह समय निकल चुका है।`,
    hinglish: () => `Aaj ka woh time nikal chuka hai.`, ta: () => `இன்று அந்த நேரம் முடிந்துவிட்டது.`,
  },
  ask_address: {
    en: () => `Please send the full address: house or flat number, street, a landmark and the 6-digit pincode.`,
    hi: () => `कृपया पूरा पता भेजें: मकान या फ्लैट नंबर, गली, लैंडमार्क और 6 अंकों का पिनकोड।`,
    hinglish: () => `Please poora address bhejiye: ghar ya flat number, gali, landmark aur 6 digit ka pincode.`,
    ta: () => `முழு முகவரியை அனுப்புங்கள்: வீட்டு எண், தெரு, அடையாளம் மற்றும் 6 இலக்க பின்கோடு.`,
  },
  ask_line1: {
    en: () => `Please share the house or flat number with the street or area name.`,
    hi: () => `कृपया मकान या फ्लैट नंबर और गली या इलाके का नाम बताइए।`,
    hinglish: () => `Please ghar ya flat number aur gali ya area ka naam bataiye.`,
    ta: () => `வீடு அல்லது பிளாட் எண் மற்றும் தெரு அல்லது பகுதியின் பெயரைச் சொல்லுங்கள்.`,
  },
  ask_landmark: {
    en: () => `Thanks. What is a landmark near you, such as a shop, school or temple?`,
    hi: () => `धन्यवाद। पास में कोई लैंडमार्क बताइए, जैसे दुकान, स्कूल या मंदिर?`,
    hinglish: () => `Thanks. Paas mein koi landmark bataiye, jaise dukaan, school ya mandir?`,
    ta: () => `நன்றி. அருகில் உள்ள அடையாளம் ஒன்றைச் சொல்லுங்கள், கடை, பள்ளி அல்லது கோயில் போல?`,
  },
  ask_pincode: {
    en: () => `Thanks. What is the 6-digit pincode?`, hi: () => `धन्यवाद। 6 अंकों का पिनकोड क्या है?`,
    hinglish: () => `Thanks. 6 digit ka pincode kya hai?`, ta: () => `நன்றி. 6 இலக்க பின்கோடு என்ன?`,
  },
  bad_pincode: {
    en: (p) => `${p.pincode} does not look right. An Indian pincode has 6 digits. Please send the correct pincode.`,
    hi: (p) => `${p.pincode} सही नहीं लग रहा। पिनकोड 6 अंकों का होता है। कृपया सही पिनकोड भेजें।`,
    hinglish: (p) => `${p.pincode} sahi nahi lag raha. Pincode 6 digit ka hota hai. Please sahi pincode bhejiye.`,
    ta: (p) => `${p.pincode} சரியாகத் தெரியவில்லை. பின்கோடு 6 இலக்கங்கள் கொண்டது. சரியான பின்கோடை அனுப்புங்கள்.`,
  },
  unserviceable: {
    en: (p) => `Our courier does not serve pincode ${p.pincode}. Please check it and send it again, or share another address.`,
    hi: (p) => `हमारा कूरियर पिनकोड ${p.pincode} पर डिलीवरी नहीं करता। कृपया जाँच कर दोबारा भेजें या दूसरा पता बताएँ।`,
    hinglish: (p) => `Humara courier pincode ${p.pincode} par deliver nahi karta. Please check karke dobara bhejiye ya doosra address bataiye.`,
    ta: (p) => `எங்கள் கூரியர் ${p.pincode} பின்கோடுக்கு டெலிவரி செய்வதில்லை. சரிபார்த்து மீண்டும் அனுப்புங்கள் அல்லது வேறு முகவரி கொடுங்கள்.`,
  },
  confirm_reattempt: {
    en: (p) => `We will deliver on ${p.d}, ${p.s}. Is that correct?`,
    hi: (p) => `हम ${p.d} को ${p.s} में डिलीवर करेंगे। क्या यह सही है?`,
    hinglish: (p) => `Hum ${p.d} ko ${p.s} mein deliver karenge. Sahi hai?`,
    ta: (p) => `${p.d} ${p.s} டெலிவரி செய்கிறோம். சரியா?`,
  },
  confirm_address: {
    en: (p) => `Please check the new address: ${p.addr}. Is that correct?`,
    hi: (p) => `कृपया नया पता जाँच लें: ${p.addr}। क्या यह सही है?`,
    hinglish: (p) => `Please naya address check kar lijiye: ${p.addr}. Sahi hai?`,
    ta: (p) => `புதிய முகவரியைச் சரிபார்க்கவும்: ${p.addr}. சரியா?`,
  },
  confirm_address_reattempt: {
    en: (p) => `Please check: deliver on ${p.d}, ${p.s}, to ${p.addr}. Is that correct?`,
    hi: (p) => `कृपया जाँच लें: ${p.d} को ${p.s} में, इस पते पर डिलीवरी: ${p.addr}। क्या यह सही है?`,
    hinglish: (p) => `Please check kar lijiye: ${p.d} ko ${p.s} mein, is address par: ${p.addr}. Sahi hai?`,
    ta: (p) => `சரிபார்க்கவும்: ${p.d} ${p.s}, இந்த முகவரிக்கு: ${p.addr}. சரியா?`,
  },
  confirm_prepaid: {
    en: (p) => `We will change this order from cash to online payment (₹${p.amount}) and send you a payment link. Shall I go ahead?`,
    hi: (p) => `हम इस ऑर्डर को नकद से ऑनलाइन भुगतान (₹${p.amount}) में बदलेंगे और आपको पेमेंट लिंक भेजेंगे। क्या मैं आगे बढ़ूँ?`,
    hinglish: (p) => `Hum is order ko cash se online payment (₹${p.amount}) mein change karenge aur aapko payment link bhejenge. Kar doon?`,
    ta: (p) => `இந்த ஆர்டரை ரொக்கத்திலிருந்து ஆன்லைன் கட்டணத்திற்கு (₹${p.amount}) மாற்றி, பேமெண்ட் லிங்க் அனுப்புவோம். மாற்றலாமா?`,
  },
  confirm_prepaid_reattempt: {
    en: (p) => `We will change this order to online payment (₹${p.amount}), send you a payment link, and deliver on ${p.d}, ${p.s}. Is that correct?`,
    hi: (p) => `हम इस ऑर्डर को ऑनलाइन भुगतान (₹${p.amount}) में बदलेंगे, पेमेंट लिंक भेजेंगे और ${p.d} को ${p.s} में डिलीवर करेंगे। क्या यह सही है?`,
    hinglish: (p) => `Hum order ko online payment (₹${p.amount}) mein change karenge, payment link bhejenge aur ${p.d} ko ${p.s} mein deliver karenge. Sahi hai?`,
    ta: (p) => `ஆர்டரை ஆன்லைன் கட்டணத்திற்கு (₹${p.amount}) மாற்றி, லிங்க் அனுப்பி, ${p.d} ${p.s} டெலிவரி செய்கிறோம். சரியா?`,
  },
  confirm_rto: {
    en: () => `Okay. We will cancel the delivery and return the parcel to the seller. Is that correct?`,
    hi: () => `ठीक है। हम डिलीवरी रद्द करके पार्सल विक्रेता को वापस भेज देंगे। क्या यह सही है?`,
    hinglish: () => `Theek hai. Hum delivery cancel karke parcel seller ko wapas bhej denge. Sahi hai?`,
    ta: () => `சரி. டெலிவரியை ரத்து செய்து பார்சலை விற்பனையாளருக்குத் திருப்பி அனுப்புகிறோம். சரியா?`,
  },
  confirm_rto_not_ordered: {
    en: () => `Understood. Sometimes a family member places the order. If you are sure it is not yours, we will return the parcel to the seller. Shall we return it?`,
    hi: () => `समझ गए। कभी-कभी घर का कोई सदस्य ऑर्डर कर देता है। अगर यह आपका नहीं है, तो हम पार्सल वापस भेज देंगे। क्या वापस भेज दें?`,
    hinglish: () => `Samajh gaye. Kabhi kabhi ghar mein koi aur order kar deta hai. Agar yeh aapka nahi hai toh hum parcel wapas bhej denge. Wapas bhej dein?`,
    ta: () => `புரிந்தது. சில சமயம் குடும்பத்தில் வேறு யாராவது ஆர்டர் செய்திருக்கலாம். இது உங்களுடையது இல்லை என்றால் திருப்பி அனுப்புகிறோம். திருப்பி அனுப்பலாமா?`,
  },
  done_reattempt: {
    en: (p) => `Done. Your delivery is scheduled for ${p.d}, ${p.s}. Please keep your phone reachable.`,
    hi: (p) => `हो गया। आपकी डिलीवरी ${p.d} को ${p.s} के लिए तय है। कृपया फ़ोन चालू रखें।`,
    hinglish: (p) => `Ho gaya. Aapki delivery ${p.d} ko ${p.s} ke liye schedule ho gayi hai. Please phone on rakhiye.`,
    ta: (p) => `முடிந்தது. உங்கள் டெலிவரி ${p.d} ${p.s} திட்டமிடப்பட்டுள்ளது. போனை இயக்கத்தில் வைத்திருங்கள்.`,
  },
  done_address: {
    en: () => `Done. Your address is updated and the courier will see it on the next run.`,
    hi: () => `हो गया। आपका पता अपडेट कर दिया गया है, कूरियर को अगली बार यही दिखेगा।`,
    hinglish: () => `Ho gaya. Aapka address update ho gaya hai, courier ko agli baar yahi dikhega.`,
    ta: () => `முடிந்தது. உங்கள் முகவரி புதுப்பிக்கப்பட்டது. அடுத்த முறை கூரியர் இதைப் பார்ப்பார்.`,
  },
  done_prepaid: {
    en: () => `Done. Your order is now set to online payment. You will receive the payment link separately. Never share an OTP or UPI PIN with anyone.`,
    hi: () => `हो गया। आपका ऑर्डर अब ऑनलाइन भुगतान पर है। पेमेंट लिंक आपको अलग से मिलेगा। OTP या UPI PIN किसी को न बताएँ।`,
    hinglish: () => `Ho gaya. Aapka order ab online payment par hai. Payment link aapko alag se milega. OTP ya UPI PIN kisi ko mat bataiye.`,
    ta: () => `முடிந்தது. உங்கள் ஆர்டர் ஆன்லைன் கட்டணத்திற்கு மாற்றப்பட்டது. பேமெண்ட் லிங்க் தனியாக வரும். OTP அல்லது UPI PIN யாரிடமும் பகிர வேண்டாம்.`,
  },
  done_rto: {
    en: () => `Done. The parcel will go back to the seller and we will not attempt delivery again. Thank you for telling us.`,
    hi: () => `हो गया। पार्सल विक्रेता को वापस जाएगा और हम दोबारा डिलीवरी नहीं करेंगे। बताने के लिए धन्यवाद।`,
    hinglish: () => `Ho gaya. Parcel seller ko wapas jayega aur hum dobara delivery nahi karenge. Batane ke liye thanks.`,
    ta: () => `முடிந்தது. பார்சல் விற்பனையாளருக்குத் திரும்பும், மீண்டும் டெலிவரிக்கு வர மாட்டோம். தெரிவித்ததற்கு நன்றி.`,
  },
  opted_out: {
    en: () => `You have been opted out. We will not message you again.`,
    hi: () => `आपका अनुरोध दर्ज हो गया है। अब हम आपको संदेश नहीं भेजेंगे।`,
    hinglish: () => `Aapki request note ho gayi hai. Ab hum aapko message nahi bhejenge.`,
    ta: () => `உங்கள் கோரிக்கை பதிவு செய்யப்பட்டது. இனி உங்களுக்குச் செய்தி அனுப்ப மாட்டோம்.`,
  },
  no_promise: {
    en: () => `I am not able to offer discounts or refunds. I can arrange a new delivery, or return the parcel. Which would you prefer?`,
    hi: () => `मैं छूट या रिफंड नहीं दे सकता। मैं दोबारा डिलीवरी करवा सकता हूँ या पार्सल वापस भेज सकता हूँ। आप क्या चाहेंगे?`,
    hinglish: () => `Main discount ya refund nahi de sakta. Dobara delivery karwa sakta hoon ya parcel wapas bhej sakta hoon. Aap kya chahenge?`,
    ta: () => `தள்ளுபடி அல்லது பணம் திருப்பித் தருவது என்னால் முடியாது. மீண்டும் டெலிவரி ஏற்பாடு செய்யலாம் அல்லது பார்சலைத் திருப்பி அனுப்பலாம். எது வேண்டும்?`,
  },
  redirect: {
    en: (p) => `I can only help with your ${p.brand} delivery.`, hi: (p) => `मैं केवल आपकी ${p.brand} डिलीवरी में मदद कर सकता हूँ।`,
    hinglish: (p) => `Main sirf aapki ${p.brand} delivery mein help kar sakta hoon.`, ta: (p) => `உங்கள் ${p.brand} டெலிவரிக்கு மட்டுமே என்னால் உதவ முடியும்.`,
  },
  close_politely: {
    en: () => `Sorry for the trouble. We will not disturb you further about this. If you need anything, reply AGENT and our operations team will help you.`,
    hi: () => `परेशानी के लिए क्षमा करें। हम इस बारे में आपको और परेशान नहीं करेंगे। मदद चाहिए तो AGENT लिखें, हमारी ऑपरेशंस टीम आपकी सहायता करेगी।`,
    hinglish: () => `Pareshani ke liye sorry. Hum is baare mein aapko aur disturb nahi karenge. Help chahiye toh AGENT likhiye, humari operations team aapki madad karegi.`,
    ta: () => `சிரமத்திற்கு மன்னிக்கவும். இதுகுறித்து மேலும் தொந்தரவு செய்ய மாட்டோம். உதவி தேவைப்பட்டால் AGENT என்று அனுப்புங்கள், எங்கள் குழு உதவும்.`,
  },
  handoff: {
    en: () => `I am passing this to our operations team. A team member will reply to you here.`,
    hi: () => `मैं यह हमारी ऑपरेशंस टीम को भेज रहा हूँ। टीम का सदस्य आपको यहीं जवाब देगा।`,
    hinglish: () => `Main yeh humari operations team ko bhej raha hoon. Team member aapko yahin reply karega.`,
    ta: () => `இதை எங்கள் குழுவிடம் ஒப்படைக்கிறேன். குழு உறுப்பினர் உங்களுக்கு இங்கேயே பதிலளிப்பார்.`,
  },
  uncertain: {
    en: () => `I have noted your request, but our system has not confirmed it yet. Our team will check and update you here. You do not need to send it again.`,
    hi: () => `आपका अनुरोध नोट कर लिया है, लेकिन सिस्टम से अभी पुष्टि नहीं मिली है। हमारी टीम जाँच कर आपको यहीं बताएगी। दोबारा भेजने की ज़रूरत नहीं है।`,
    hinglish: () => `Aapki request note kar li hai, par system se abhi confirmation nahi mila. Humari team check karke yahin batayegi. Dobara bhejne ki zaroorat nahi hai.`,
    ta: () => `உங்கள் கோரிக்கையைக் குறித்துக்கொண்டேன், ஆனால் சிஸ்டம் இன்னும் உறுதிப்படுத்தவில்லை. எங்கள் குழு சரிபார்த்து இங்கே தெரிவிக்கும். மீண்டும் அனுப்பத் தேவையில்லை.`,
  },
  rejected: {
    en: () => `Our delivery system did not accept that change, so nothing has been updated. I am asking our operations team to help you here.`,
    hi: () => `हमारे सिस्टम ने यह बदलाव स्वीकार नहीं किया, इसलिए कुछ अपडेट नहीं हुआ है। हमारी टीम यहीं आपकी मदद करेगी।`,
    hinglish: () => `Humare system ne yeh change accept nahi kiya, isliye kuch update nahi hua. Humari team yahin aapki help karegi.`,
    ta: () => `எங்கள் சிஸ்டம் இந்த மாற்றத்தை ஏற்கவில்லை, எனவே எதுவும் புதுப்பிக்கப்படவில்லை. எங்கள் குழு இங்கே உங்களுக்கு உதவும்.`,
  },
  already_done: {
    en: () => `This is already done, nothing more is needed from you.`, hi: () => `यह पहले ही हो चुका है, आपको और कुछ करने की ज़रूरत नहीं है।`,
    hinglish: () => `Yeh pehle hi ho chuka hai, aapko aur kuch karne ki zaroorat nahi.`, ta: () => `இது ஏற்கனவே முடிந்துவிட்டது, நீங்கள் வேறு எதுவும் செய்யத் தேவையில்லை.`,
  },
  already_booked: {
    en: () => `Your earlier request is already with the courier, so I cannot change it myself. Our operations team will check and reply here.`,
    hi: () => `आपका पिछला अनुरोध कूरियर को जा चुका है, इसलिए मैं उसे खुद नहीं बदल सकता। हमारी टीम जाँच कर यहीं जवाब देगी।`,
    hinglish: () => `Aapki pehli request courier ko ja chuki hai, isliye main use khud change nahi kar sakta. Humari team check karke yahin reply karegi.`,
    ta: () => `உங்கள் முந்தைய கோரிக்கை கூரியருக்குச் சென்றுவிட்டது, அதை என்னால் மாற்ற முடியாது. எங்கள் குழு சரிபார்த்து இங்கே பதிலளிக்கும்.`,
  },
  already_prepaid: {
    en: (p) => `This order is already set to online payment. Which day should we deliver? Available days: ${p.ds}.`,
    hi: (p) => `यह ऑर्डर पहले से ऑनलाइन भुगतान पर है। किस दिन डिलीवर करें? उपलब्ध दिन: ${p.ds}।`,
    hinglish: (p) => `Yeh order pehle se online payment par hai. Kis din deliver karein? Available din: ${p.ds}.`,
    ta: (p) => `இந்த ஆர்டர் ஏற்கனவே ஆன்லைன் கட்டணத்தில் உள்ளது. எந்த நாள் டெலிவரி செய்யலாம்? கிடைக்கும் நாட்கள்: ${p.ds}.`,
  },
  thanks: { en: () => `You are welcome.`, hi: () => `धन्यवाद।`, hinglish: () => `Aapka swagat hai.`, ta: () => `நன்றி.` },
};

export function render(key: ReplyKey, l: Lang, p: P = {}): string {
  const first = (p.name ?? '').split(' ')[0];
  const greet: Record<Lang, string> = p.formal
    ? { en: `Dear ${first},`, hi: `नमस्ते ${first} जी,`, hinglish: `Namaste ${first} ji,`, ta: `வணக்கம் ${first},` }
    : { en: `Hi ${first} 👋`, hi: `नमस्ते ${first} 👋`, hinglish: `Hi ${first} 👋`, ta: `வணக்கம் ${first} 👋` };
  const near = { en: 'near', hinglish: 'landmark', hi: 'लैंडमार्क', ta: 'அடையாளம்' }[l];
  return R[key][l]({
    ...p, hi: greet[l], d: p.date ? fmtDate(p.date, l) : '', s: p.slot ? SLOT[l][p.slot] : '',
    ds: (p.dates ?? []).map((d) => fmtDate(d, l)).join(', '),
    addr: [p.line1, p.landmark && `${near} ${p.landmark}`, p.pincode].filter(Boolean).join(', '),
  });
}
export const allKeys = Object.keys(R) as ReplyKey[];
