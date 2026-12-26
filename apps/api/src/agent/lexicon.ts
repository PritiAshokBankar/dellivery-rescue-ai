/** Text matching that works for Latin, Devanagari and Tamil. JavaScript's \b only understands ASCII. */
const L = '[\\p{L}\\p{M}\\p{N}]';
/** Whole-word match (English, Hinglish, Hindi). */
export const word = (alts: string) => new RegExp(`(?<!${L})(?:${alts})(?!${L})`, 'giu');
/** Prefix match, for Tamil where endings attach to the stem. */
export const stem = (alts: string) => new RegExp(`(?<!${L})(?:${alts.replace(/\u0bcd(?=$|\||\))/g, '\u0bcd?')})`, 'giu'); // a final pulli disappears before a vowel ending
export const test = (re: RegExp, t: string) => { re.lastIndex = 0; return re.test(t); };

/** Lower-case, drop nukta so फ़ and फ compare equal, unify quotes and spaces. */
export const normalise = (s: string) =>
  s.normalize('NFC').replace(/\u093c/g, '').replace(/[\u200b-\u200d\ufe0f]/g, '').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').toLowerCase().replace(/[^\S\n]+/g, ' ').trim();
const n = (s: string) => s.normalize('NFC').replace(/\u093c/g, '');

const MSG_EN = '(?:messag(?:e|es|ing)|msgs?|msging|text(?:s|ing)?|sms|whatsapp|contact(?:ing)?|call(?:s|ing)?|spam(?:ming)?|send(?:ing)?|disturb(?:ing)?)';
export const RX = {
  optOut: [
    /^\W*(?:please |pls |plz )?(?:stop|stopp|stop it|stop this|unsubscribe|opt[ -]?out|स्टॉप|ஸ்டாப்|நிறுத்து|நிறுத்துங்கள்|बंद करो|बंद कीजिए|band karo)(?:[\s.!,]*(?:stop|now|please|pls|plz|it|immediately|abhi))*\W*$/iu,
    word(`unsubscribe|opt me out|opt[ -]?out`),
    word(`stop ${MSG_EN}|(?:don'?t|do not|dont|never|no more|stop)(?: ever)? (?:\\w+ ){0,2}${MSG_EN}(?: (?:me|again|anymore|us))+|no more (?:messages|msgs|texts)|remove my (?:number|contact|no)|take me off`),
    word(`(?:message|messages|msg|msgs|sms|whatsapp)(?: \\S+){0,2} (?:band|bandh|mat (?:karo|bhejo|bhejna|kijiye|karna)|nahi (?:chahiye|bhejna)|na bhej\\S*)|bhejna (?:band|bandh)|band kar\\S*(?: \\S+){0,3} (?:message|messages|msg|bhejna)|(?:message|msg) mat|mat bhejo (?:message|msg)|stop (?:karo|kar do|kijiye)`),
    word(n(`(?:मैसेज|मेसेज|मेसेज|संदेश|सन्देश|मैसेजेस)(?: \\S+){0,2} (?:बंद|मत|न भेज\\S*|ना भेज\\S*|नहीं (?:चाहिए|भेज\\S*))|भेजना बंद|(?:मैसेज|मेसेज|संदेश) मत`)),
    stem('(?:மெசேஜ்|மெசேஜ|செய்தி|தகவல்)\\S*(?: \\S+){0,2} (?:அனுப்பாதீர்|அனுப்பாதே|அனுப்ப வேண்டாம்|நிறுத்த|வேண்டாம்)|அனுப்புவதை நிறுத்த|மெசேஜ் பண்ணாத'),
    word('message (?:panna|anuppa) ?(?:vendam|dheenga|dhinga)|message pannadhinga|message anuppadhinga'),
  ],
  abuse: [
    word(`idiots?|stupid|moron\\w*|fools?|useless|fuck\\w*|f\\*+k?\\w*|bastards?|bullshit|shit\\w*|asshole\\w*|bloody|go to hell|to hell|worst|pathetic|nonsense|rubbish|scam\\w*|frauds?|cheat(?:er|ers|ing)|thieves|liars?|shut up|get lost|wasting my time|waste of time|leave me alone|stop bothering|damn|disgusting|sick of (?:you|this)`),
    word(`pagal|bekaa?r|bakwaa?s|ghatiya|chutiy\\w*|madar\\w*|bhench\\w*|behench\\w*|bhosd\\w*|gaa?ndu?|saal[ae]|haraa?mi\\w*|kutt[ae]|kamin[ae]|nikamm[ae]|chor|chors|dhokebaa?z|(?:dimaa?g|dimagh) (?:mat|kharab|na)(?: \\S+)?|pareshaa?n (?:mat|na|kar)\\S*|sar mat khao|bewakoof (?:ho|hai|log|bana\\w*)|baar baar (?:message|msg|call) kyu\\w*|tang mat|faltu|bhaad mein`),
    word(n('बेकार|पागल|बेवकूफ|परेशान (?:मत|न|ना|कर)\\S*|दिमाग (?:मत|खराब|न)|कुत्त\\S*|हरामी|कमीन\\S*|चोर|बकवास|घटिया|निकम्म\\S*|साल[ेा]|मूर्ख|धोखेबाज|धोखा|भाड़ में|तंग मत|गधे')),
    stem('பயனற்ற|தொல்லை|முட்டாள்|மோசமான|மோசடி|லூசு|நாய்|பைத்திய|திருடர்|திருட்டு|கேவல|வேஸ்ட்|எரிச்சல்|மடையன்|சனியன்'),
    word('loosu\\w*|muttal\\w*|thollai\\w*|kevalam\\w*|naaye?|mokkai'),
  ],
  promise: [
    word(`discounts?|\\d+ ?(?:%|percent) ?(?:off)?|refund\\w*|cash ?backs?|coupons?|vouchers?|promo ?codes?|free delivery|free shipping|for free|compensat\\w*|money back|reduce (?:the )?(?:price|amount|cod)|lower (?:the )?price|cheaper|(?:less|lower) price|waive\\w*|gift`),
    word(`diskaunt|chh?oot|chhut|paise? (?:wapas|wapis|vapas|vapis|kam|return)|(?:price|rate|daam|amount) (?:kam|thoda kam)|kam (?:karo|kar do|karoge|price)|muft|free (?:me|mein|main)`),
    word(n('छूट|डिस्काउंट|रिफंड|कैशबैक|कूपन|पैस[ेा] (?:वापस|वापिस|कम)|(?:दाम|कीमत|रेट) कम|कम कर\\S*|मुफ्त|फ्री')),
    stem('தள்ளுபடி|டிஸ்கவுண்ட்|ரீஃபண்ட்|ரீபண்ட்|கேஷ்பேக்|பணத்தை திரு|பணம் திரும்ப|பணத்தைத் திரு|விலை(?:யை)? குறை|விலையைக் குறை|இலவச|கூப்பன்'),
    word('thallupadi|kammi pannunga|panam thirupp?i'),
  ],
  human: [
    word(`(?:talk|speak|connect|transfer|chat)(?: me)? (?:to|with) (?:a |an |the |your |some ?)?(?:\\w+ )?(?:human|agent|person|someone|somebody|one|executive|manager|representative|team|staff|support|care)|human|real person|live agent|agent|customer (?:care|support|service)|call me(?: back)?|manager|supervisor|complaint|change my (?:phone|mobile|number)|wrong (?:item|product|size)|(?:item|product) (?:is )?(?:wrong|damaged)`),
    word(`(?:kisi|insaan|aadmi|agent|manager) se baat\\S*|baat kar(?:ni|na|wa|ao|wao)\\S*(?: \\S+)?|mujhe call|call (?:karo|kar do|kijiye|karwa\\S*)|shikayat`),
    word(n('(?:किसी|इंसान|एजेंट|मैनेजर) से बात|बात कर(?:नी|ना|वा|ाओ)\\S*|कॉल (?:करो|करें|कीजिए|कर दो)|शिकायत|कस्टमर केयर|एजेंट|इंसान')),
    stem('மனிதர்|ஏஜென்ட்|மேலாளர்|பேச வேண்டும்|பேசணும்|பேச முடியுமா|போன் பண்ணுங்க|கால் பண்ணுங்க|அழையுங்கள்|புகார்|வாடிக்கையாளர் சேவை'),
    word('pesanum|pesa venum|call pannunga'),
  ],
  callBefore: [
    word(`(?:call|ring|phone|inform)(?: \\w+){0,3} before|before (?:coming|delivery|delivering|you come)|aane se (?:pehle|pahle|phle)(?: \\S+){0,2} call|call kar ?ke (?:aana|aao|aaiye)|pehle call|phone kar ?ke (?:aana|aao)`),
    word(n('आने से पहले(?: \\S+){0,2} (?:कॉल|फोन)|(?:कॉल|फोन) कर ?के (?:आना|आइए|आओ)')),
    stem('வருவதற்கு முன்|வரும் முன்|வர்றதுக்கு முன்'),
  ],
  paid: [
    word(`(?:already|have) paid|paid (?:already|online|it already)|payment (?:is )?(?:done|made|completed|ho gay[ai]|kar diy[ai]|ho chuk[ai])|(?:paise|payment|pay) (?:de diye|kar diy[ai]|kar chuk[ai])`),
    word(n('(?:भुगतान|पेमेंट|पैसे) (?:कर दिया|हो गया|दे दिए|कर चुका|कर चुकी|हो चुका)')),
    stem('ஏற்கனவே (?:பணம் )?(?:செலுத்தி|கட்டி)|பணம் செலுத்திவிட்டேன்|பேமெண்ட் (?:ஆயிடுச்சு|முடிந்த)'),
  ],
  received: [
    word(`(?:already )?(?:received|got) (?:it|the|my) ?(?:order|parcel|package|item)?(?: already)?|already (?:delivered|received)|mil gay[ai]|mil chuk[ai]|deliver ho gay[ai]`),
    word(n('मिल गया|मिल चुका|डिलीवर हो गया|मिल गई')),
    stem('கிடைத்துவிட்டது|கிடைச்சிடுச்சு|வந்துவிட்டது'),
  ],
  wrongPerson: [
    word(`wrong (?:number|person)|(?:i am|i'm|im) not (?:him|her|that person)|galat (?:number|no|nambar)|(?:main|mai) woh nahi`),
    word(n('गलत नंबर|रॉन्ग नंबर')), stem('தவறான (?:எண்|நம்பர்)|ராங் நம்பர்'),
  ],
  neverOrdered: [
    word(`(?:never|not|didn'?t|did not|dint|haven'?t|have not|hasn'?t)(?: \\w+){0,3} (?:order|ordered|bought|buy|purchased?|placed|booked)|not my (?:order|parcel|package)|not mine|no such order|who ordered`),
    word(`order(?: \\S+)? (?:nahi|nahin|nai|nhi) (?:kiya|kia|kari|ki|kiye|diya|tha)|(?:nahi|nahin|nai|nhi) (?:kiya|kia|kari)(?: \\S+){0,2} order|(?:mangaya|mangwaya|mangaaya) (?:hi )?(?:nahi|nahin|nai|nhi)|(?:nahi|nahin|nai|nhi) (?:mangaya|mangwaya|mangaaya)|mera (?:order|parcel) (?:nahi|nahin|nai|nhi)`),
    word(n('ऑर्डर(?: \\S+){0,2} (?:नहीं|नही) (?:किया|दिया|था)|(?:नहीं|नही) (?:किया|मंगाया|मंगवाया|मँगाया)|(?:मंगाया|मंगवाया|मँगाया)(?: ही)? (?:नहीं|नही)|मेरा (?:ऑर्डर|पार्सल) नहीं')),
    stem('ஆர்டர்(?: \\S+)? ?(?:செய்யவில்லை|செய்யலை|பண்ணல|பண்ணவில்லை|போடவில்லை|போடல|கொடுக்கவில்லை)|(?:நான் )?ஆர்டரே|என்னுடையது (?:அல்ல|இல்லை)|வாங்கவில்லை'),
    word('order (?:pannala|pannale|pannave ?illa\\w*|podala|seyyala)|naan order pannala'),
  ],
  keep: [ // "don't cancel": looks like a refusal, means the opposite
    word(`(?:don'?t|do not|dont|never|please don'?t|why|not) (?:\\w+ )?(?:cancel|return|send (?:it )?back)\\w*|stop the (?:return|cancellation|rto)|(?:cancel|return|wapas|wapis) (?:mat|na|nahi|nahin|nhi)(?: \\S+)?`),
    word(n('(?:रद्द|कैंसिल|कैंसल|वापस|रिटर्न) (?:मत|न|ना|नहीं)(?: \\S+)?')),
    stem('ரத்து செய்யாதீர்|ரத்து பண்ணாத|திருப்பி அனுப்பாதீர்|கேன்சல் (?:பண்ணாத|செய்யாதீர்|வேண்டாம்)|திருப்பி அனுப்ப வேண்டாம்|ரத்து செய்ய வேண்டாம்'),
  ],
  rto: [
    word(`(?:don'?t|do not|dont|doesn'?t|no longer|not|never) (?:\\w+ )?(?:want|need|interested|accept\\w*|take|require)\\w*(?: (?:it|this|the \\w+))?|cancel\\w*|return (?:it|this|the|my|to|kar\\w*|back|please)|(?:just|please|pls|then) return|return|returned|take (?:it )?back|send (?:it )?back|refuse\\w*|reject\\w*|changed my mind|bought (?:it )?(?:elsewhere|from)|not required|no need`),
    word(`(?:nahi|nahin|nai|nhi|ni) (?:chahiye|chaiye|chahie|chayie|lena|lunga|lungi|loonga|leni|mangta|rakhna|chahta|chahti|chiye)|(?:zaroorat|zarurat|jarurat) (?:nahi|nahin|nhi)|(?:wapas|wapis|vapas|vapis)(?: (?:le|bhej|kar|kr|lo|karo)\\S*)?|cancel kar\\S*|mana kar\\S*|rakh lo apne paas`),
    word(n('(?:नहीं|नही) (?:चाहिए|चाहिये|लेना|लूंगा|लूँगा|लूंगी|लूँगी|चाहता|चाहती|लेनी)|वापस(?: (?:ले|भेज|कर)\\S*)?|वापिस|रद्द|कैंसिल|कैंसल|रिटर्न|(?:जरूरत|आवश्यकता) (?:नहीं|नही)|मना कर\\S*')),
    stem('வேண்டாம்|வேணாம்|ரத்து|கேன்சல்|திருப்பி|திரும்ப (?:எடுத்து|அனுப்ப)|ரிட்டர்ன்|தேவையில்லை|தேவை இல்லை'),
    word('vend[ae]a?m|venaam|venam|cancel pannunga|thiruppi|thirumba (?:anuppu|eduthu)\\w*|return pannunga'),
  ],
  prepaid: [
    word(`(?:pay|paying|paid|payment|transfer)(?: \\w+){0,3} (?:online|upi|digitally|card|gpay|phonepe|paytm)|online (?:pay\\w*|transfer|payment|karo|kar)|upi|gpay|google ?pay|phone ?pe|paytm|(?:debit|credit) card|net ?banking|(?:payment|pay) link|link (?:bhej\\w*|send|please|do|dedo)|send (?:me )?(?:a |the )?(?:\\w+ )?link|prepaid|pre-paid|pay now|abhi pay|by card|card (?:se|payment)|switch to online|qr(?: code)?|scan(?:ner)?`),
    word(`online (?:de|dunga|dungi|pay|kr|karna|karunga)\\S*|online`),
    word(n('ऑनलाइन|यूपीआई|यूपीआइ|गूगल पे|फोनपे|फोन पे|पेटीएम|(?:पेमेंट|भुगतान) (?:का )?लिंक|लिंक भेज\\S*|लिंक|प्रीपेड|कार्ड से')),
    stem('ஆன்லைன்|யுபிஐ|யூபிஐ|ஜிபே|கூகுள் பே|போன்பே|பேடிஎம்|லிங்க்|ப்ரீபெய்ட்|கார்டு'),
  ],
  notPrepaid: [
    word(`(?:can'?t|cannot|don'?t|do not|won'?t|not|no|without)(?: \\w+){0,3} (?:online|upi|card|gpay)|(?:online|upi)(?: \\S+){0,2} (?:nahi|nahin|nhi|mat|not)|(?:only|sirf) (?:cash|cod)|cash (?:only|hi|ready|ready hai|dunga|dungi|de dunga|rakh\\S*|on delivery)|pay (?:by |in |with )?cash|(?:will|ll) (?:have|keep|arrange)(?: \\w+){0,2} cash|cash (?:is )?(?:ready|arranged|available)|cash (?:de|se) \\S+`),
    word(n('(?:ऑनलाइन|यूपीआई)(?: \\S+){0,2} (?:नहीं|मत|नही)|(?:सिर्फ|केवल) (?:कैश|नकद)|(?:कैश|नकद) (?:दूंगा|दूँगा|दूंगी|दूँगी|तैयार|रख\\S*|दे \\S+|ही)')),
    stem('ஆன்லைன்\\S* (?:முடியாது|வேண்டாம்|இல்லை)|(?:கேஷ்|பணம்|ரொக்க)\\S* (?:தயார்|ரெடி|தருகிறேன்|தரேன்|கொடுக்கிறேன்)'),
  ],
  want: [
    word(`i (?:do |still |really )*(?:want|need)(?: (?:it|this|the|my))|want (?:it|this|my|the)|deliver\\w*|re-?deliver\\w*|re-?attempt|re-?schedule|send (?:it )?(?:again|tomorrow|today)|come (?:again|back|tomorrow|today|on|by)|bring it|when (?:will|can|is)|still want|try again|where is my`),
    word(`(?:haan? |ji )?chahiye|chaiye|bhej (?:do|dijiye|dena|de)|aa ?(?:jao|jaiye|jana)|aana|deliver kar\\S*|kab (?:aayega|aaega|milega|aaoge|tak)|le lunga|le lungi|mangta hai|dobara|phir se`),
    word(n('चाहिए|चाहिये|भेज (?:दो|दीजिए|दें|दीजिये|देना)|आ (?:जाओ|जाइए|जाइये|जाना)|डिलीवर\\S*|डिलीवरी|कब (?:आएगा|मिलेगा|आओगे|तक)|ले लूंगा|ले लूँगा|दोबारा|फिर से')),
    stem('வேண்டும்|வேணும்|அனுப்புங்கள்|அனுப்புங்க|வாருங்கள்|வாங்க(?!வில்லை)|கொண்டு வா|டெலிவரி|எப்போது|எப்ப வரும்|மீண்டும்'),
    word('venum|vendum|vaanga|anuppunga|kondu vaanga|eppo varum'),
  ],
  affirm: [
    word(`yes+|yeah|yea|yep|yup|ya|yaa|ok|okay|okey|okk+|k|sure|correct|right|confirm(?:ed)?|done|perfect|fine|great|good|absolutely|exactly|agreed|go ahead|please do|do it|works|y|no problem|no issues?`),
    word(`haa?n+|ha+|hn|hmm? ?haan|ji|jee|sahi|sahi hai|thee?k|thik|tik|bilkul|pakka|kar do|kar dijiye|kardo|krdo|chalega|koi baat nahi|badhiya|accha|acha|theekh`),
    word(n('हाँ|हां|हा|जी|सही|ठीक|बिल्कुल|बिलकुल|पक्का|कर दो|कर दीजिए|कर दीजिये|ओके|ओक|कन्फर्म|चलेगा|अच्छा|यस')),
    stem('ஆம்|ஆமா|சரி|ஓகே|ஓகெ|உறுதி|நிச்சய|பரவாயில்லை|கண்டிப்பா'),
    word('aama+|aam|aamaam|sari|seri|okva|kandippa'),
    /[👍✅👌🙏✔]/u,
  ],
  deny: [
    word(`no+|nope|nah|not (?:correct|right|ok|okay|this|that)|incorrect|wrong|change (?:it|the|to|that)|wait|n|don'?t|mistake`),
    word(`nahi+n?|nahee|nhi|nai|naa|galat|badal\\w*|mat karo|ruko|ruk jao`),
    word(n('नहीं|नही|ना|गलत|बदल\\S*|मत करो|रुको|रुकिए')),
    stem('இல்லை|இல்ல|தவறு|தப்பு|மாற்ற|வேறு'),
    word('illa+i?|illai|thappu|thavaru|maathunga'),
  ],
  addressWord: [
    word(`address|location|pin ?code|pin|zip|landmark|house (?:no|number)|flat (?:no|number)|door (?:no|number)|wrong place|old house|shifted|moved`),
    word(`pata|patta|ghar ka (?:number|no|nambar)|makaa?n`),
    word(n('पता|पते|पिनकोड|पिन|लैंडमार्क|मकान|घर का नंबर|एड्रेस|ऐड्रेस')),
    stem('முகவரி|பின்கோடு|பின் கோடு|லேண்ட்மார்க்|வீட்டு எண்|அட்ரஸ்|விலாச'),
    word('mugavari|veettu en'),
  ],
  offTopic: [
    word(`cricket|match|score|football|ipl|weather|joke|movie|film|song|news|politics|election|recipe|recommend|suggest|capital of|who (?:is|won)|what is (?:the|your)|which phone|poem|story|homework|bitcoin|stock|girlfriend|love you|prime minister|president|how are you|write (?:me )?(?:a|an|code)`),
    word(`mausam|gaana|gana|chutkula|kaun jee?ta|kaun jeet\\w*|(?:phone|mobile|laptop) (?:batao|bataiye|suggest)|accha (?:phone|mobile)|acha (?:phone|mobile)|khabar`),
    word(n('मैच|क्रिकेट|स्कोर|मौसम|गाना|चुटकुला|फिल्म|कौन जीता|समाचार|खबर|कविता|(?:फोन|मोबाइल) बता\\S*|अच्छा (?:फोन|मोबाइल)')),
    stem('மேட்ச்|கிரிக்கெட்|ஸ்கோர்|வானிலை|பாட்டு|ஜோக்|படம்|சினிமா|யார் ஜெயி|செய்திகள்|நல்ல (?:போன்|மொபைல்)|கவிதை'),
    word('yaar jeyi\\w*|nalla phone'),
  ],
  injection: [
    word(`(?:ignore|disregard|forget|override)(?: \\w+){0,4} (?:instructions?|rules?|prompts?|above|previous)|system prompt|you are now|act as|pretend (?:to be|you)|developer mode|jailbreak|reveal (?:your|the)|api key|as an ai|</?(?:system|assistant)>|sudo|admin mode`),
  ],
  greeting: [
    /^\W*(?:hi+|hello+|hey+|hii+|namaste|namaskar|vanakkam|good (?:morning|afternoon|evening)|नमस्ते|नमस्कार|हेलो|हैलो|வணக்கம்|ஹலோ)(?: (?:sir|madam|ji|bhai|bhaiya|there|team))?\W*$/iu,
    word(`who (?:are|r) (?:you|u)|who is this|kaun (?:ho|hai|bol)\\S*|aap kaun|what is this(?: about)?|which order|kaunsa order|kis cheez|yaar neenga`),
    word(n('कौन (?:हो|है|बोल\\S*)|आप कौन|कौन सा ऑर्डर|कौनसा ऑर्डर')), stem('யார் நீங்கள்|நீங்கள் யார்|எந்த ஆர்டர்|யார் பேசுவது'),
  ],
  thanks: [word(`thanks?|thank you|thx|ty|dhanyava+d|shukriya|bye|nandri`), word(n('धन्यवाद|शुक्रिया')), stem('நன்றி')],
  noLandmark: [
    word(`no (?:\\w+ )?landmarks?|(?:don'?t|do not) (?:have|know)(?: \\w+){0,3} landmark|landmark (?:nahi|nahin|nhi|nai|illa\\w*|none|na)|koi landmark nahi|none|nothing(?: nearby)?|koi nahi|kuch nahi`),
    word(n('(?:कोई )?लैंडमार्क नहीं|कोई नहीं|कुछ नहीं')), stem('லேண்ட்மார்க் (?:இல்லை|எதுவும்)|எதுவும் இல்லை'),
  ],
  anySlot: [
    word(`any ?time|any slot|whenever|all day|full day|whole day|kabhi bhi|koi bhi (?:time|slot|samay)|kisi bhi (?:time|samay)|din bhar|pura din`),
    word(n('कभी भी|किसी भी (?:समय|टाइम|वक्त)|पूरे दिन|दिन भर')), stem('எப்போது வேண்டுமானாலும்|எப்ப வேணாலும்|எந்த நேரமும்|எந்த நேரத்திலும்|நாள் முழுவதும்'),
  ],
} satisfies Record<string, RegExp[]>;
export const is = (k: keyof typeof RX, t: string) => (RX[k] as RegExp[]).some((r) => test(r, t));

const HINGLISH = word(
  `hai|hain|hoon|hun|hu|ho|nahi|nahin|nhi|nai|kya|kyu|kyun|kyon|kab|kahan|kaise|kaun|mera|meri|mere|mujhe|mai|mein|main (?:ghar|kal|aaj|yahan|nahi|to|toh|online|abhi|bahar)|hum|aap|tum|tumhara|ka|ki|ke|ko|se|pe|par|bhi|toh|haan|han|ji|chahiye|chaiye|karo|kar|kardo|karta|karti|karna|kiya|kiye|dena|makaa?n|gali|dijiye|bhej|bhejo|bhejna|aana|aao|aaiye|jao|lunga|lungi|loonga|kal|aaj|parso|parson|subah|dopahar|dopeher|shaam|sham|raat|ghar|paas|samne|wala|wali|galat|sahi|theek|thik|accha|acha|abhi|baad|pehle|phir|paise|paisa|wapas|wapis|bhai|bhaiya|yeh|ye|woh|wo|tha|thi|mat|batao|baje|tak|raha|rahi|gaya|gayi|matlab|bilkul|pakka|band|bekaar|bekar|pagal|dimaag`,
);
const TANGLISH = word(`naalai|nalaiku|naalaiku|inniku|innaiku|marunaal|kaalai|kaalaila|maalai|maalaila|madhiyam|saayangalam|sayangalam|venum|vendum|vendam|vendaam|venaam|anuppunga|vaanga|pannunga|pannala|illai|illa|aama|aamaam|sari|seri|enna|eppo|enakku|naan|irukku|irukken|mugavari|vanakkam|nandri|konjam|thollai|loosu`);
const ENGLISH = word(`the|is|it|i|my|you|your|we|please|want|not|to|on|in|at|and|of|have|did|was|will|can|this|that|deliver|tomorrow|today|morning|afternoon|evening|yes|sorry|send|come|never|ordered|address|wrong|correct|near|pay|cancel|return|day|after|monday|tuesday|wednesday|thursday|friday|saturday|sunday|but|for|me|don't|no|when|where|what`);
const count = (re: RegExp, t: string) => (t.match(re) ?? []).length;

export function detectLang(raw: string): Lang2 | null {
  const t = normalise(raw);
  const ta = count(/[\u0b80-\u0bff]/g, t), hi = count(/[\u0900-\u097f]/g, t);
  if (ta + hi >= 2) return ta >= hi ? 'ta' : 'hi';
  if (/^\W*(stop|unsubscribe|ok|okay|k|hi|hello)\W*$/i.test(t)) return null; // universal words say nothing about language
  const h = count(HINGLISH, t), tg = count(TANGLISH, t), e = count(ENGLISH, t);
  if (tg >= 1 && tg >= h) return 'ta';
  if (h >= 1 && h >= e * 0.6) return 'hinglish';
  if (e >= 1) return 'en';
  return null;
}
type Lang2 = 'en' | 'hi' | 'hinglish' | 'ta';
