'use strict';
/*
 * Message safety filter for Aureva Aid Chat.
 * Blocks: links, emails, phone numbers, sexual words, profanity and slurs
 * in English, romanised Bangla ("Banglish") and Bangla script.
 * To add a word, put it in the matching list below.
 */

// ---------- normalisation ----------
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g;
const LOOKALIKE = { 'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','і':'i','у':'y','ѕ':'s','ј':'j','ԁ':'d','ɡ':'g','ӏ':'l' };
const LEET = { '0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','!':'i','+':'t','€':'e','|':'i' };

function prep(s) {
  s = String(s).normalize('NFKC').replace(INVISIBLE, '');
  s = s.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  s = s.toLowerCase().replace(/[аеорсхіуѕјԁɡӏ]/g, c => LOOKALIKE[c] || c);
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
}
const collapse = t => t.replace(/(.)\1+/g, '$1');
const elongated = t => /(.)\1{2,}/.test(t);

// ---------- 1. links, emails, phone numbers ----------
const TLD = 'com|net|org|edu|gov|info|biz|xyz|bd|app|dev|link|ly|gg|tv|cc|site|online|store|shop|club|top|live|fun|page|website|click|vip|ws|pk|uk|io';
const LINK_RES = [
  /(?:https?|ftp|file|data):\/?\/?[^\s]*/,
  /\bwww\s?\./,
  new RegExp(`[a-z0-9-]+\\.(?:${TLD})\\b`),
  new RegExp(`[a-z0-9-]+\\s*(?:\\(dot\\)|\\[dot\\]|\\sdot\\s)\\s*(?:${TLD}|me)\\b`),
  /\b(?:t|wa|m)\.me\b/,
  /\b\d{1,3}(?:\.\d{1,3}){3}\b/,
  /[a-z0-9._%+-]+\s?(?:@|\(at\)|\[at\])\s?[a-z0-9-]+/,
  /(?:\+?\d[\s\-.()]?){7,}/,
  /[a-z0-9+\/=_-]{40,}/,
];
function hasContactOrLink(text) { return LINK_RES.some(r => r.test(text)); }

// ---------- 2. word lists ----------
// English: whole-word matches (avoids false hits like "class", "analysis", "grape").
const EN_TOKENS = `
ass asses asshole assholes arse arsehole bastard bastards bitch bitches bitchy bullshit
shit shits shitty shite shithead cunt cunts dick dicks dickhead cock cocks cocksucker
pussy pussies slut sluts slutty whore whores hoe hoes prostitute prostitutes escort
fuck fucks fucked fucker fucking motherfucker mofo fuk fck fuq fcuk fvck phuck wtf stfu gtfo
sex sexy sexual sexting sext sexts sexier sexiest sextape nsfw xxx porn pron porno pornography
nude nudes naked nudity horny boob boobs booby tit tits titty titties nipple nipples
penis vagina vulva dildo blowjob handjob orgasm orgasms masturbate masturbation masturbating
cum cumming cumshot anal anus rape raped rapist rapes molest molester incest pedo pedophile
hentai onlyfans milf fetish erotic erotica threesome hookup stripper strip lingerie
retard retarded moron faggot fag fags nigger nigga niggers dyke tranny
`.split(/\s+/).filter(Boolean);

// Banglish (romanised Bangla) – whole-word matches.
const BN_ROMAN_TOKENS = `
chudi chudir chudbo chudbi chudte chudai chudis chudna chuda chudo chod chodon chodna chodis choda chodi
magi magir maggi khanki khankir khankirpola khankirchele khankipola bokachoda bokacoda bocachoda bokachuda
madarchod madarchoda modorchod madarchud behenchod bhenchod bhosdi bhosdike bhosda
haramzada haramjada haramzadi haramjadi harami haramir shuor shuorer shuorka suor suorer
kutta kuttar kuttarbaccha kuttarbachcha kuttir kuttri bessha beshya beshyar nongra nongri nangta nengta
dhon dhoner dhonta bal baler balsal balchal lund lauda gand gandu gaand bhoda voda vodai
sala shala salar shalar nunu
`.split(/\s+/).filter(Boolean);

// Bangla script. Whole-word match with a few common suffixes allowed.
const BN_SUFFIX = ['', 'র', 'ে', 'ের', 'টা', 'টি', 'ও', 'ই', 'কে', 'রা', 'দের', 'গুলো', 'গুলা', 'েও', 'েই'];
const BN_STEMS = `
বাল গুদ ধোন পোদ নাং মাগি মাগী হারামি হারামী শালা শালী শালার শুয়োর শুওর শুয়ার কুত্তা কুত্তি
বেশ্যা বেশ্যা খানকি খানকী রান্ডি রাণ্ডি মাদারচোদ হিজড়া নেংটা ন্যাংটা
`.split(/\s+/).filter(Boolean);
// Bangla script. Substring match (long, unambiguous).
const BN_SUBSTR = `
বোকাচোদা বোকাচুদা মাদারচোদ মাদারচুদ খানকি খানকী হারামজাদা হারামজাদী হারামযাদা
কুত্তার বেশ্যা শুয়োরের পর্ন পর্নো পর্নোগ্রাফি ন্যাংটা নগ্ন সেক্স সেক্সি যৌন চটি
`.split(/\s+/).filter(Boolean);
// চুদ / চোদ stem, but not "চোদ্দ" (fourteen).
const BN_CHUD = /চ[োু]দ(?!্)/;

// ---------- 3. build lookup structures (same normalisation as input) ----------
const enSet = new Set(EN_TOKENS.map(prep));
const enColl = new Set(EN_TOKENS.map(w => collapse(prep(w))));
const rmSet = new Set(BN_ROMAN_TOKENS.map(prep));
const rmColl = new Set(BN_ROMAN_TOKENS.map(w => collapse(prep(w))));
const bnStems = BN_STEMS.map(prep);
const bnSub = BN_SUBSTR.map(prep);
const EN_STEMS = ['fuck', 'bitch', 'asshole', 'bullshit', 'pussy', 'porn', 'cocksuck', 'masturbat', 'blowjob', 'nigger', 'nigga', 'whore', 'dickhead', 'motherfuck', 'shithead', 'dumbass', 'jackass', 'jerkoff', 'handjob'];
const RM_STEMS = ['bokachoda', 'madarchod', 'behenchod', 'bhenchod', 'khanki', 'haramzada', 'haramjada', 'kuttarbaccha', 'kuttarbachcha', 'chudbo', 'chudir', 'chudai'];

function latinTokens(s) {
  s = s.replace(/[0134578@$!+€|]/g, c => LEET[c]);
  const raw = s.split(/[^a-z]+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length;) {            // join "s e x" / "f.u.c.k" style spelling
    let j = i;
    while (j < raw.length && raw[j].length === 1) j++;
    if (j - i >= 3) { out.push(raw.slice(i, j).join('')); i = j; }
    else { out.push(raw[i]); i++; }
  }
  return out;
}

function tokenBad(t) {
  if (t.length < 2) return false;
  if (enSet.has(t) || rmSet.has(t)) return true;
  if (/^sex/.test(t) && t.length <= 9) return true;
  const c = collapse(t);
  if (elongated(t) && (enColl.has(c) || rmColl.has(c))) return true;
  for (const st of EN_STEMS) if (t.includes(st) || c.includes(collapse(st))) return true;
  for (const st of RM_STEMS) if (t.includes(st)) return true;
  return false;
}

function banglaBad(s) {
  if (BN_CHUD.test(s)) return true;
  for (const w of bnSub) if (s.includes(w)) return true;
  const words = s.split(/[\s.,!?;:'"()\[\]{}\-_\/\\|*~`^<>=+&%#@।॥]+/u).filter(Boolean);
  for (const w of words) {
    for (const st of bnStems) {
      if (w.startsWith(st) && BN_SUFFIX.includes(w.slice(st.length))) return true;
    }
  }
  return false;
}

// ---------- public API ----------
function check(text) {
  const base = prep(text);
  if (hasContactOrLink(base)) return { ok: false, reason: 'link' };
  if (banglaBad(base)) return { ok: false, reason: 'language' };
  for (const t of latinTokens(base)) if (tokenBad(t)) return { ok: false, reason: 'language' };
  return { ok: true };
}

module.exports = { check };
