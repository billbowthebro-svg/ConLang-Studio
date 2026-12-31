/**
 * ConLang engine: phonology, word generation, and Paracosm page building.
 * Ported from ConLang Studio v2 so project exports stay compatible.
 */

export const TONES = [
  { id: 'high', label: 'High', mark: '́' },
  { id: 'mid', label: 'Mid', mark: '̄' },
  { id: 'low', label: 'Low', mark: '̀' },
  { id: 'rising', label: 'Rising', mark: '̌' },
  { id: 'falling', label: 'Falling', mark: '̂' },
];

export interface VowelInfo {
  s: string;
  place: string;
  height: string;
  round: boolean;
  label: string;
}

export const VOWEL_DATA: VowelInfo[] = [
  { s: 'i', place: 'front', height: 'close', round: false, label: 'close front unrounded' },
  { s: 'y', place: 'front', height: 'close', round: true, label: 'close front rounded' },
  { s: 'ɨ', place: 'central', height: 'close', round: false, label: 'close central unrounded' },
  { s: 'ʉ', place: 'central', height: 'close', round: true, label: 'close central rounded' },
  { s: 'ɯ', place: 'back', height: 'close', round: false, label: 'close back unrounded' },
  { s: 'u', place: 'back', height: 'close', round: true, label: 'close back rounded' },
  { s: 'ɪ', place: 'front', height: 'near-close', round: false, label: 'near-close front unrounded' },
  { s: 'ʏ', place: 'front', height: 'near-close', round: true, label: 'near-close front rounded' },
  { s: 'ʊ', place: 'back', height: 'near-close', round: true, label: 'near-close back rounded' },
  { s: 'e', place: 'front', height: 'close-mid', round: false, label: 'close-mid front unrounded' },
  { s: 'ø', place: 'front', height: 'close-mid', round: true, label: 'close-mid front rounded' },
  { s: 'ɘ', place: 'central', height: 'close-mid', round: false, label: 'close-mid central unrounded' },
  { s: 'ɵ', place: 'central', height: 'close-mid', round: true, label: 'close-mid central rounded' },
  { s: 'ɤ', place: 'back', height: 'close-mid', round: false, label: 'close-mid back unrounded' },
  { s: 'o', place: 'back', height: 'close-mid', round: true, label: 'close-mid back rounded' },
  { s: 'ə', place: 'central', height: 'mid', round: false, label: 'mid central (schwa)' },
  { s: 'ɛ', place: 'front', height: 'open-mid', round: false, label: 'open-mid front unrounded' },
  { s: 'œ', place: 'front', height: 'open-mid', round: true, label: 'open-mid front rounded' },
  { s: 'ɜ', place: 'central', height: 'open-mid', round: false, label: 'open-mid central unrounded' },
  { s: 'ɞ', place: 'central', height: 'open-mid', round: true, label: 'open-mid central rounded' },
  { s: 'ʌ', place: 'back', height: 'open-mid', round: false, label: 'open-mid back unrounded' },
  { s: 'ɔ', place: 'back', height: 'open-mid', round: true, label: 'open-mid back rounded' },
  { s: 'æ', place: 'front', height: 'near-open', round: false, label: 'near-open front unrounded' },
  { s: 'ɶ', place: 'front', height: 'open', round: false, label: 'open front unrounded' },
  { s: 'a', place: 'central', height: 'open', round: false, label: 'open central unrounded' },
  { s: 'ɑ', place: 'back', height: 'open', round: false, label: 'open back unrounded' },
  { s: 'ɒ', place: 'back', height: 'open', round: true, label: 'open back rounded' },
];

export const DIACRITICS = [
  { s: 'ʰ', label: 'aspirated' },
  { s: 'ʲ', label: 'palatalized' },
  { s: 'ʷ', label: 'labialized' },
  { s: 'ˠ', label: 'velarized' },
  { s: 'ˤ', label: 'pharyngealized' },
  { s: 'ⁿ', label: 'prenasalized' },
  { s: 'ˀ', label: 'glottalized' },
  { s: '̚', label: 'no audible release' },
  { s: '̤', label: 'breathy voiced' },
  { s: '̰', label: 'creaky voiced' },
  { s: '̃', label: 'nasalized' },
  { s: 'ː', label: 'long' },
  { s: 'ˑ', label: 'half-long' },
  { s: '̆', label: 'extra short' },
];

export const DEFAULT_CONS = ['p', 't', 'k', 'b', 'd', 'g', 'm', 'n', 'ŋ', 's', 'z', 'ʃ', 'ʒ', 'f', 'v', 'θ', 'ð', 'x', 'h', 'l', 'r', 'ɾ', 'j', 'w', 'ɲ', 'c', 'ɟ', 'q', 'ʔ', 't͡ʃ'];
export const DEFAULT_VOWELS = ['a', 'e', 'i', 'o', 'u', 'ɛ', 'ɔ', 'æ', 'ɑ', 'ə', 'ɪ', 'ʊ'];

export interface Token {
  type: 'C' | 'V';
  ph: string;
  dia?: string[];
}
export interface Syllable {
  onset: Token[];
  nucleus: Token;
  coda: Token[];
  deleted?: boolean;
}
export interface LexEntry {
  id: string;
  seed: number;
  sylls: Syllable[];
  gloss: string;
  pos: string;
  definition?: string;
  classId?: string;
  isRoot?: boolean;
  origin?: string;
  concept?: string;
  numeral?: number;
  derivedFrom?: string;
  derivedVia?: { type: string; form: string; gloss: string };
  compoundGlosses?: string[];
}
export interface Affix {
  id: string;
  type: 'prefix' | 'suffix';
  form: string;
  gloss: string;
  target: string;
  meaning?: string;
}
export interface Idiom {
  id: string;
  title?: string;
  wordIds: string[];
  customForm?: string;
  literal?: string;
  meaning?: string;
  example?: string;
}
export interface ConlangState {
  langName: string;
  consonants: string[];
  vowels: string[];
  positions: { initial: string[]; medial: string[]; final: string[] };
  diacritics: Record<string, number>;
  phonemeWeights: Record<string, number>;
  sylMin: number;
  sylMax: number;
  clusters: boolean;
  initialVowelProb: number;
  finalVowelProb: number;
  harmony: string;
  harmonyStrength: number;
  bannedPairs: [string, string][];
  soundChanges: { a: string; b: string; to: string }[];
  tonesEnabled: boolean;
  vowelTones: Record<string, string>;
  stress: string;
  stressOrtho: string;
  stressCustom: string;
  ortho: Record<string, string[]>;
  orthoDia: Record<string, string>;
  orthoTone: Record<string, string>;
  categories: string[];
  wordOrder: { cat: string; role: string }[];
  nounClasses: { id: string; name: string; kind: string; marker: string }[];
  affixes: Affix[];
  lexicon: LexEntry[];
  customConcepts: [string, string][];
  idioms: Idiom[];
  vocabSize: number;
  numeralBase: number;
}

export const DEFAULT_STATE: ConlangState = {
  langName: 'Auralis',
  consonants: DEFAULT_CONS,
  vowels: DEFAULT_VOWELS,
  positions: { initial: [...DEFAULT_CONS], medial: [...DEFAULT_CONS], final: [...DEFAULT_CONS] },
  diacritics: {},
  phonemeWeights: {},
  sylMin: 1,
  sylMax: 3,
  clusters: false,
  initialVowelProb: 10,
  finalVowelProb: 25,
  harmony: 'none',
  harmonyStrength: 80,
  bannedPairs: [],
  soundChanges: [],
  tonesEnabled: false,
  vowelTones: {},
  stress: 'penultimate',
  stressOrtho: 'acute',
  stressCustom: 'ˈ',
  ortho: {},
  orthoDia: {},
  orthoTone: {},
  categories: ['Noun', 'Verb', 'Adjective', 'Adposition', 'Article', 'Conjunction', 'Pronoun', 'Numeral', 'Adverb'],
  wordOrder: [
    { cat: 'Noun', role: 'S' },
    { cat: 'Verb', role: 'V' },
    { cat: 'Noun', role: 'O' },
  ],
  nounClasses: [
    { id: 'c1', name: 'Masculine', kind: 'Gender', marker: '' },
    { id: 'c2', name: 'Feminine', kind: 'Gender', marker: '' },
    { id: 'c3', name: 'Animate', kind: 'Animate', marker: '' },
    { id: 'c4', name: 'Inanimate', kind: 'Inanimate', marker: '' },
  ],
  affixes: [
    { id: 'a1', type: 'suffix', form: 'na', gloss: 'PL', target: 'Noun', meaning: 'Makes the base word plural, indicating more than one person or thing.' },
    { id: 'a2', type: 'prefix', form: 'u', gloss: 'NEG', target: 'Verb', meaning: 'Negates the base word, giving it the opposite or negative meaning.' },
  ],
  lexicon: [],
  customConcepts: [],
  idioms: [],
  vocabSize: 300,
  numeralBase: 10,
};

export const CONCEPTS: [string, string][] = [
  ['water', 'Noun'], ['fire', 'Noun'], ['earth', 'Noun'], ['air', 'Noun'], ['sun', 'Noun'],
  ['moon', 'Noun'], ['star', 'Noun'], ['river', 'Noun'], ['sea', 'Noun'], ['mountain', 'Noun'],
  ['tree', 'Noun'], ['leaf', 'Noun'], ['stone', 'Noun'], ['rain', 'Noun'], ['snow', 'Noun'],
  ['wind', 'Noun'], ['bird', 'Noun'], ['fish', 'Noun'], ['dog', 'Noun'], ['cat', 'Noun'],
  ['house', 'Noun'], ['door', 'Noun'], ['hand', 'Noun'], ['eye', 'Noun'], ['head', 'Noun'],
  ['heart', 'Noun'], ['love', 'Noun'], ['death', 'Noun'], ['life', 'Noun'], ['night', 'Noun'],
  ['day', 'Noun'], ['man', 'Noun'], ['woman', 'Noun'], ['child', 'Noun'], ['food', 'Noun'],
  ['go', 'Verb'], ['come', 'Verb'], ['see', 'Verb'], ['hear', 'Verb'], ['eat', 'Verb'],
  ['drink', 'Verb'], ['speak', 'Verb'], ['give', 'Verb'], ['take', 'Verb'], ['make', 'Verb'],
  ['big', 'Adjective'], ['small', 'Adjective'], ['good', 'Adjective'], ['bad', 'Adjective'],
  ['new', 'Adjective'], ['old', 'Adjective'], ['happy', 'Adjective'], ['fast', 'Adjective'],
  ['and', 'Conjunction'], ['or', 'Conjunction'], ['but', 'Conjunction'], ['because', 'Conjunction'],
  ['if', 'Conjunction'], ['with', 'Adposition'], ['of', 'Adposition'], ['to', 'Adposition'],
  ['from', 'Adposition'], ['not', 'Adverb'],
];

// ---------- generation engine ----------

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T>(arr: T[]): T => arr[rand(arr.length)];
const chance = (p: number) => Math.random() * 100 < p;
const randInt = (a: number, b: number) => a + rand(Math.max(1, b - a + 1));
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function weightedPick(state: ConlangState, pool: string[]): string {
  const weights = state.phonemeWeights || {};
  const vals = pool.map((sy) => (weights[sy] === undefined ? 50 : weights[sy]));
  const total = vals.reduce((a, b) => a + b, 0);
  if (total <= 0) return pick(pool);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= vals[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function harmonyKey(v: string, mode: string): string {
  const d = VOWEL_DATA.find((x) => x.s === v);
  if (!d || mode === 'none') return v;
  if (mode === 'frontback') return d.place === 'back' ? 'back' : 'front';
  if (mode === 'rounded') return d.round ? 'round' : 'unround';
  if (mode === 'height') return d.height;
  return v;
}

function isBanned(state: ConlangState, a: string, b: string): boolean {
  return state.bannedPairs.some((p) => p[0] === a && p[1] === b);
}
function findChange(state: ConlangState, a: string, b: string) {
  return state.soundChanges.find((c) => c.a === a && c.b === b);
}

function makeToken(state: ConlangState, type: 'C' | 'V', ph: string): Token {
  const t: Token = { type, ph };
  const dias: string[] = [];
  for (const d of DIACRITICS) {
    const p = state.diacritics[d.s];
    if (p && chance(p)) dias.push(d.s);
  }
  if (dias.length) t.dia = dias;
  return t;
}

export function genSyllables(state: ConlangState): Syllable[] {
  const cons = state.consonants;
  const vowels = state.vowels.length ? state.vowels : ['a'];
  const posI = state.positions.initial.filter((c) => cons.includes(c));
  const posM = state.positions.medial.filter((c) => cons.includes(c));
  const posF = state.positions.final.filter((c) => cons.includes(c));
  const n = Math.max(1, Math.min(6, randInt(state.sylMin, state.sylMax)));
  const sylls: Syllable[] = [];
  let harmGroup: string | null = null;

  for (let i = 0; i < n; i++) {
    const first = i === 0;
    const last = i === n - 1;
    const prev = sylls[i - 1];

    const onset: Token[] = [];
    if (!(first && chance(state.initialVowelProb))) {
      const pool = (first ? posI : posM).length ? (first ? posI : posM) : cons;
      if (pool.length) {
        onset.push(makeToken(state, 'C', weightedPick(state, pool)));
        if (state.clusters && chance(20)) {
          const c2 = weightedPick(state, pool);
          if (c2 !== onset[0].ph) onset.push(makeToken(state, 'C', c2));
        }
      }
    }

    let pool = vowels;
    if (state.harmony !== 'none' && harmGroup && chance(state.harmonyStrength)) {
      const filtered = vowels.filter((v) => harmonyKey(v, state.harmony) === harmGroup);
      if (filtered.length) pool = filtered;
    }
    let v = weightedPick(state, pool);
    if (state.harmony !== 'none' && !harmGroup) harmGroup = harmonyKey(v, state.harmony);

    if (prev && !prev.deleted && prev.nucleus && prev.coda.length === 0 && onset.length === 0) {
      let guard = 0;
      while (isBanned(state, prev.nucleus.ph, v) && guard++ < 8) v = weightedPick(state, pool);
      if (!isBanned(state, prev.nucleus.ph, v)) {
        const ch = findChange(state, prev.nucleus.ph, v);
        if (ch) {
          prev.deleted = true;
          onset.unshift(...prev.onset);
          v = ch.to;
        }
      }
    }
    const nucleus = makeToken(state, 'V', v);

    const coda: Token[] = [];
    if (last) {
      if (!chance(state.finalVowelProb)) {
        const poolF = posF.length ? posF : cons;
        if (poolF.length) coda.push(makeToken(state, 'C', weightedPick(state, poolF)));
      }
    } else if (chance(30)) {
      const poolM = posM.length ? posM : cons;
      if (poolM.length) coda.push(makeToken(state, 'C', weightedPick(state, poolM)));
    }

    sylls.push({ onset, nucleus, coda });
  }
  return sylls.filter((s) => !s.deleted);
}

export function stressIndex(state: ConlangState, n: number, seed: number): number {
  if (n <= 0 || state.stress === 'none') return -1;
  switch (state.stress) {
    case 'first': return 0;
    case 'last': return n - 1;
    case 'penultimate': return Math.max(0, n - 2);
    case 'antepenultimate': return Math.max(0, n - 3);
    case 'random': return (seed || 0) % n;
    default: return -1;
  }
}

function orthoVariants(state: ConlangState, ph: string): string[] {
  const v = state.ortho[ph];
  return v && v.length ? v : [ph];
}

function renderToken(state: ConlangState, t: Token, mode: 'ortho' | 'ipa', seed: number, extraAcute: boolean): string {
  let base = t.ph;
  if (mode === 'ortho') {
    const vars = orthoVariants(state, t.ph);
    base = vars[(seed + hashStr(t.ph)) % vars.length];
  }
  const dia = (t.dia || [])
    .map((d) => (mode === 'ipa' ? d : state.orthoDia[d] !== undefined ? state.orthoDia[d] : d))
    .join('');
  let tone = '';
  if (t.type === 'V' && state.tonesEnabled) {
    const tid = state.vowelTones[t.ph];
    if (tid && tid !== 'none') {
      const td = TONES.find((x) => x.id === tid);
      tone = mode === 'ipa' ? (td ? td.mark : '') : state.orthoTone[tid] !== undefined ? state.orthoTone[tid] : td ? td.mark : '';
    }
  }
  if (extraAcute) tone += '́';
  return base + dia + tone;
}

export function renderWord(state: ConlangState, entry: LexEntry, mode: 'ortho' | 'ipa'): string {
  const seed = entry.seed || 0;
  const n = entry.sylls.length;
  const si = stressIndex(state, n, seed);
  let out = '';
  entry.sylls.forEach((s, i) => {
    const stressed = i === si;
    if (stressed) {
      if (mode === 'ipa') out += 'ˈ';
      else if (state.stressOrtho === 'ipa') out += 'ˈ';
      else if (state.stressOrtho === 'custom') out += state.stressCustom;
    }
    s.onset.forEach((t) => { out += renderToken(state, t, mode, seed, false); });
    if (s.nucleus) out += renderToken(state, s.nucleus, mode, seed, stressed && mode === 'ortho' && state.stressOrtho === 'acute');
    s.coda.forEach((t) => { out += renderToken(state, t, mode, seed, false); });
  });
  return out;
}

export function displayOrtho(state: ConlangState, e: LexEntry): string {
  return renderWord(state, e, 'ortho');
}

export function generateEntry(state: ConlangState, gloss: string, pos: string): LexEntry {
  return { id: newId(), seed: rand(100000), sylls: genSyllables(state), gloss, pos, origin: 'concept', concept: gloss };
}

// ---------- Paracosm page building ----------

type PageNode = { name: string; content: unknown[]; meta: Record<string, string | number | boolean>; children: PageNode[] };
type BuilderPage = { id: number; parentId?: number; name: string; meta: Record<string, unknown>; content: unknown[] };

export function buildConlangPages(state: ConlangState, options?: { tag?: string; withIndex?: boolean; withDefs?: boolean; withWordPages?: boolean }): BuilderPage[] {
  const opts = options || {};
  const tag = String(opts.tag || 'conlang').replace(/^#+/, '').trim() || 'conlang';
  const withIndex = opts.withIndex !== false;
  const withDefs = opts.withDefs !== false;
  const withWordPages = opts.withWordPages === true;
  const pages: BuilderPage[] = [];

  let nextLocalId = 900000001 + Math.floor(Math.random() * 99999999);
  const newLocalId = () => nextLocalId++;
  const usedNames = new Set<string>();
  const uniqueName = (base: string, gloss?: string) => {
    const clean = String(base || 'Untitled').trim() || 'Untitled';
    if (!usedNames.has(clean)) { usedNames.add(clean); return clean; }
    const withGloss = clean + ' (' + (gloss || 'word') + ')';
    if (!usedNames.has(withGloss)) { usedNames.add(withGloss); return withGloss; }
    let n = 2;
    let candidate = withGloss + ' ' + n;
    while (usedNames.has(candidate)) { n += 1; candidate = withGloss + ' ' + n; }
    usedNames.add(candidate);
    return candidate;
  };
  const leaf = (text: string, marks?: Record<string, unknown>) => Object.assign({ text: String(text ?? '') }, marks || {});
  const para = (...leaves: unknown[]) => ({ type: 'paragraph', children: leaves.map((l) => (typeof l === 'string' ? leaf(l) : l)) });
  const heading = (text: string, level?: number) => ({ type: 'heading', level: level || 2, children: [leaf(text)] });
  const tagLine = (names: string[]) => para(names.map((n) => '#' + n).join(' '));
  const folderRule = (names: string[]) => JSON.stringify({ scope: 'descendants', tags: names });

  const langName = String(state.langName || '').trim() || 'Conlang';
  const wordDisplay = (e: LexEntry) => displayOrtho(state, e) || renderWord(state, e, 'ipa');
  const ipaOf = (e: LexEntry) => renderWord(state, e, 'ipa');
  const nounClassOf = (e: LexEntry) => (state.nounClasses || []).find((c) => c.id === e.classId) || null;
  const statsLine = () => state.lexicon.length + ' words · ' + (state.consonants || []).length + ' consonants · ' + (state.vowels || []).length + ' vowels · ' + (state.affixes || []).length + ' affixes';

  const etymologyOf = (e: LexEntry): string => {
    if (e.origin === 'compound' && e.compoundGlosses) return 'Compound of "' + e.compoundGlosses[0] + '" and "' + e.compoundGlosses[1] + '".';
    if (e.origin === 'derived' && e.derivedVia) return 'Derived with the ' + e.derivedVia.type + ' ' + e.derivedVia.form + ' ("' + e.derivedVia.gloss + '") from "' + ((state.lexicon.find((x) => x.id === e.derivedFrom) || {}).gloss || 'an earlier word') + '".';
    if (e.origin === 'numeral' && e.numeral !== undefined) return 'The cardinal number ' + e.numeral + ' in the base-' + state.numeralBase + ' numeral system.';
    if (e.origin === 'translator') return 'Coined automatically while translating an unknown English word.';
    if (e.origin === 'concept' && e.concept) return 'Generated for the concept "' + e.concept + '".';
    return '';
  };

  let indexId: number | undefined;
  if (withIndex) {
    indexId = newLocalId();
    pages.push({
      id: indexId,
      parentId: undefined,
      name: uniqueName(langName + ' language'),
      meta: { conlangIndex: true, folderTags: folderRule([tag]) },
      content: [
        heading(langName, 2),
        para(statsLine()),
        para('The whole language is condensed into three pages: Lexicon (every word, gloss, and idiom), Grammar (word order, noun classes, and affixes), and Etymology (roots and word histories).'),
        tagLine([tag, 'conlang']),
      ],
    });
  }

  const lexContent: unknown[] = [heading(langName + ' lexicon', 2), para(statsLine())];
  const posOrder: string[] = [];
  const byPos = new Map<string, LexEntry[]>();
  for (const e of state.lexicon) {
    const pos = String((e.pos || '').trim() || 'Word');
    if (!byPos.has(pos)) { byPos.set(pos, []); posOrder.push(pos); }
    byPos.get(pos)!.push(e);
  }
  const cats = state.categories || [];
  const groupOrder = posOrder.filter((p) => cats.includes(p)).concat(posOrder.filter((p) => !cats.includes(p)).sort((a, b) => a.localeCompare(b)));
  for (const pos of groupOrder) {
    lexContent.push(heading(pos, 3));
    for (const e of byPos.get(pos)!) {
      const bits = [e.gloss || 'word'];
      if (withDefs && e.definition) bits.push(e.definition);
      const cls = nounClassOf(e);
      if (cls) bits.push(cls.name + ' class' + (cls.marker ? ' (' + cls.marker + ')' : ''));
      if (e.isRoot) bits.push('root word');
      lexContent.push(para(leaf(wordDisplay(e), { bold: true }), leaf('  ·  ' + ipaOf(e), { italic: true }), leaf('  —  ' + bits.join(' · '))));
    }
  }
  const idioms = state.idioms || [];
  if (idioms.length) {
    lexContent.push(heading('Idioms & phrases', 3));
    for (const idiom of idioms) {
      const custom = (idiom.customForm || '').trim();
      const form = custom || idiom.wordIds.map((id) => state.lexicon.find((x) => x.id === id)).filter(Boolean).map((e) => displayOrtho(state, e!)).join(' ');
      const title = (idiom.title || '').trim();
      const glosses = idiom.wordIds.map((wid) => { const w = state.lexicon.find((x) => x.id === wid); return w ? w.gloss : null; }).filter(Boolean).join(' ');
      const parts: unknown[] = [];
      if (form) parts.push(leaf(form, { bold: true }));
      if (title) parts.push(leaf(parts.length ? ' — ' + title : title, parts.length ? {} : { bold: true }));
      if (glosses) parts.push(leaf(' (' + glosses + ')'));
      if (idiom.literal) parts.push(leaf(' — literally "' + idiom.literal + '"'));
      if (idiom.meaning) parts.push(leaf(' — means ' + idiom.meaning));
      if (idiom.example) parts.push(leaf(' Example: ' + idiom.example));
      if (!parts.length) parts.push(leaf('Untitled expression'));
      lexContent.push(para(...parts));
    }
  }
  lexContent.push(tagLine([tag, 'lexicon']));
  const lexiconId = newLocalId();
  pages.push({
    id: lexiconId,
    parentId: indexId,
    name: uniqueName(langName + ' Lexicon'),
    meta: { conlangLexicon: true, conlangWords: state.lexicon.length, folderTags: folderRule([tag, 'lexicon']) },
    content: lexContent,
  });

  const gramContent: unknown[] = [heading(langName + ' grammar', 2)];
  gramContent.push(heading('Word categories', 3));
  gramContent.push(para((state.categories || []).join(', ') || 'No word categories defined yet.'));
  gramContent.push(heading('Sentence word order', 3));
  if ((state.wordOrder || []).length) {
    gramContent.push(para(leaf('Template: ', { italic: true }), leaf(state.wordOrder.map((w) => (w.role ? w.role + ' (' + w.cat + ')' : w.cat)).join(' → '))));
  } else {
    gramContent.push(para('No sentence template defined yet.'));
  }
  if ((state.nounClasses || []).length) {
    gramContent.push(heading('Noun classes (gender / animacy)', 3));
    for (const c of state.nounClasses) {
      gramContent.push(para(leaf(c.name, { bold: true }), leaf('  —  ' + c.kind + (c.marker ? ' · marker ' + c.marker : ''))));
    }
  }
  if ((state.affixes || []).length) {
    gramContent.push(heading('Derivational affixes', 3));
    for (const a of state.affixes) {
      const shown = a.type === 'prefix' ? a.form + '- (prefix)' : '-' + a.form + ' (suffix)';
      const legacy: Record<string, string> = { PL: 'Makes the base word plural, indicating more than one person or thing.', NEG: 'Negates the base word, giving it the opposite or negative meaning.' };
      const meaning = (a.meaning || '').trim() || legacy[a.gloss] || a.gloss || 'no recorded meaning';
      const target = a.target && a.target !== 'Any' ? '  ·  applies to ' + a.target : '';
      gramContent.push(para(leaf(shown, { bold: true }), leaf('  —  ' + meaning), leaf(target)));
    }
  }
  if (state.numeralBase) {
    gramContent.push(heading('Numerals', 3));
    gramContent.push(para('Cardinal numbers are expressed in a base-' + state.numeralBase + ' system.'));
  }
  gramContent.push(tagLine([tag, 'grammar']));
  pages.push({
    id: newLocalId(),
    parentId: indexId,
    name: uniqueName(langName + ' Grammar'),
    meta: { conlangGrammar: true, folderTags: folderRule([tag, 'grammar']) },
    content: gramContent,
  });

  const roots = state.lexicon.filter((e) => e.isRoot);
  const compounds = state.lexicon.filter((e) => e.origin === 'compound');
  const derived = state.lexicon.filter((e) => e.origin === 'derived');
  const etyContent: unknown[] = [
    heading(langName + ' etymology', 2),
    para(roots.length + ' root' + (roots.length === 1 ? '' : 's') + ' · ' + compounds.length + ' compound' + (compounds.length === 1 ? '' : 's') + ' · ' + derived.length + ' derived word' + (derived.length === 1 ? '' : 's')),
    heading('Root words', 3),
  ];
  if (roots.length) {
    for (const e of roots) etyContent.push(para(leaf(wordDisplay(e), { bold: true }), leaf('  —  ' + (e.gloss || 'word'))));
  } else {
    etyContent.push(para('No root words have been designated yet. Mark words as roots in the Lexicon tab.'));
  }
  etyContent.push(heading('Word histories', 3));
  const histories = state.lexicon.filter((e) => etymologyOf(e));
  if (histories.length) {
    for (const e of histories) {
      etyContent.push(para(leaf(wordDisplay(e), { bold: true }), leaf(' (' + (e.gloss || 'word') + '): '), leaf(etymologyOf(e))));
    }
  } else {
    etyContent.push(para('Every word so far is an original coinage.'));
  }
  etyContent.push(tagLine([tag, 'etymology']));
  pages.push({
    id: newLocalId(),
    parentId: indexId,
    name: uniqueName(langName + ' Etymology'),
    meta: { conlangEtymology: true, folderTags: folderRule([tag, 'etymology']) },
    content: etyContent,
  });

  if (withWordPages) {
    for (const e of state.lexicon) {
      const word = wordDisplay(e);
      const content: unknown[] = [
        heading(word, 2),
        para(leaf('IPA: ' + ipaOf(e))),
        para(leaf(e.gloss || '', { bold: true }), leaf('  ·  ' + (e.pos || 'word'))),
      ];
      if (withDefs && e.definition) content.push(para(e.definition));
      const etym = etymologyOf(e);
      if (etym) content.push(para(leaf('Etymology: ', { italic: true }), leaf(etym)));
      if (e.isRoot) content.push(para(leaf('Designated root word.', { italic: true })));
      content.push(tagLine([tag, String(e.pos || 'word').toLowerCase()]));
      pages.push({
        id: newLocalId(),
        parentId: lexiconId,
        name: uniqueName(word, e.gloss),
        meta: { conlangWord: true, conlangPos: e.pos || '', conlangOrigin: e.origin || '', conlangGloss: e.gloss || '' },
        content,
      });
    }
  }

  return pages;
}

export function conlangPageTree(pages: BuilderPage[]): PageNode[] {
  const nodes: PageNode[] = pages.map((p) => ({ name: p.name, content: p.content, meta: (p.meta || {}) as Record<string, string | number | boolean>, children: [] }));
  const indexById = new Map<number, number>();
  pages.forEach((p, i) => indexById.set(p.id, i));
  const roots: PageNode[] = [];
  pages.forEach((p, i) => {
    const parentIndex = p.parentId != null ? indexById.get(p.parentId) : undefined;
    if (parentIndex !== undefined && parentIndex !== i) nodes[parentIndex].children.push(nodes[i]);
    else roots.push(nodes[i]);
  });
  return roots;
}

export interface HashtagShape {
  tagKey: string | null;
  withHash: boolean;
  template?: Record<string, unknown>;
}

export function conlangHashtagNode(name: string, shape: HashtagShape): Record<string, unknown> | null {
  if (!shape || typeof shape !== 'object') return null;
  const value = (shape.withHash ? '#' : '') + String(name);
  if (shape.template && typeof shape.template === 'object') {
    const node = JSON.parse(JSON.stringify(shape.template));
    if (!node || typeof node !== 'object') return null;
    delete node.id;
    if (shape.tagKey) node[shape.tagKey] = value;
    if (Array.isArray(node.children)) {
      const old = shape.tagKey ? String((shape.template as Record<string, unknown>)[shape.tagKey] || '') : '';
      node.children = node.children.map((leaf: Record<string, unknown>) => {
        if (!leaf || typeof leaf.text !== 'string' || !old) return leaf;
        return Object.assign({}, leaf, { text: (leaf.text as string).split(old).join(value) });
      });
    }
    return node;
  }
  if (!shape.tagKey) return { type: 'hashtag', children: [{ text: value }] };
  const node: Record<string, unknown> = { type: 'hashtag' };
  node[shape.tagKey] = value;
  node.children = [{ text: '' }];
  return node;
}

export function conlangHashtagTransformContent(content: unknown[], shape: HashtagShape): unknown[] | null {
  if (!Array.isArray(content) || !shape || typeof shape !== 'object') return null;
  const lineRe = /^#[\w-]+( #[\w-]+)*$/;
  let changed = false;
  const out: unknown[] = [];
  for (const node of content as Record<string, unknown>[]) {
    const text = node && node.type === 'paragraph' && Array.isArray(node.children)
      ? (node.children as Record<string, unknown>[]).map((c) => (c && typeof c.text === 'string' ? c.text : '')).join('')
      : null;
    if (text != null && lineRe.test(text)) {
      const children: unknown[] = [];
      const parts = text.split(' ');
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const made = conlangHashtagNode(parts[i].slice(1), shape);
        if (!made) { ok = false; break; }
        if (i > 0) children.push({ text: ' ' });
        children.push(made);
      }
      if (ok) { out.push({ type: 'paragraph', children }); changed = true; continue; }
    }
    out.push(node);
  }
  return changed ? out : null;
}

export function conlangHashtagCandidates(): HashtagShape[] {
  const list: HashtagShape[] = [];
  for (const key of ['tag', 'hashtag', 'value']) {
    list.push({ tagKey: key, withHash: false });
    list.push({ tagKey: key, withHash: true });
  }
  list.push({ tagKey: null, withHash: true });
  list.push({ tagKey: null, withHash: false });
  return list;
}

export function parseProject(raw: string): ConlangState {
  const project = JSON.parse(String(raw));
  if (!project || !Array.isArray(project.lexicon) || !Array.isArray(project.consonants)) {
    throw new Error('This file is not a ConLang Studio project export.');
  }
  return { ...DEFAULT_STATE, ...project } as ConlangState;
}
