import { test } from 'node:test';
import assert from 'node:assert/strict';
import initialize from '../dist/main.mjs';

function mockApi() {
  const registrations = { tools: [], dialogs: [], components: [], keybindings: [], slashCommands: [], importers: [], icons: [], webhooks: {}, order: [] };
  const notifications = [];
  const savedPages = [];
  const noop = () => {};
  const extractTags = (content) => {
    const tags = [];
    for (const node of Array.isArray(content) ? content : []) {
      for (const child of Array.isArray(node?.children) ? node.children : []) {
        if (child && child.type === 'hashtag') tags.push(String(child.tag ?? child.hashtag ?? child.value ?? child.children?.[0]?.text ?? '').replace(/^#/, ''));
      }
    }
    return tags;
  };
  const api = {
    registrations,
    notifications,
    savedPages,
    registerPreference: (p) => p.defaultValue,
    registerIcon: (i) => registrations.icons.push(i),
    registerComponent: (c) => registrations.components.push(c),
    registerTool: (t) => { registrations.tools.push(t); registrations.order.push(['tool', t.id]); },
    registerDialog: (id, render) => { registrations.dialogs.push({ id, render }); registrations.order.push(['dialog', id]); },
    registerSlashCommand: (c, cb) => registrations.slashCommands.push({ ...c, callback: cb }),
    registerKeybinding: (k, cb) => registrations.keybindings.push({ ...k, callback: cb }),
    registerImporter: (ext, label, cbOrDialog) => { registrations.importers.push({ ext, label, cb: typeof cbOrDialog === 'function' ? cbOrDialog : null, dialog: typeof cbOrDialog === 'string' ? cbOrDialog : null }); registrations.order.push(['importer', typeof cbOrDialog === 'string' ? cbOrDialog : label]); },
    registerWebhookHandler: (id, schema, handler) => {
      registrations.webhooks[id] = handler;
      return { url: `/api/plugins/http/conlang-studio/${id}`, token: 'test-token' };
    },
    openDialog: (id, data) => { registrations.opened = { id, data }; },
    savePage: (input) => {
      const page = { id: input.id && input.id > 0 ? input.id : savedPages.length + 1, name: input.name, content: input.content, meta: input.meta || {}, _computed: { _tags: extractTags(input.content) } };
      if (page.id > savedPages.length) savedPages.push(page); else savedPages[page.id - 1] = page;
      return page;
    },
    notify: (n) => notifications.push(n),
    logger: { debug: noop, info: noop, warn: noop, error: noop },
  };
  return api;
}

const PROJECT = {
  langName: 'Testlang',
  consonants: ['p', 't', 'k', 'm', 'n', 's', 'a'.length ? 'l' : 'l', 'r'],
  vowels: ['a', 'e', 'i', 'o', 'u'],
  positions: { initial: ['p', 't', 'k', 'm', 'n', 's', 'l', 'r'], medial: ['p', 't', 'k', 'm', 'n', 's', 'l', 'r'], final: ['p', 't', 'k', 'm', 'n', 's', 'l', 'r'] },
  sylMin: 1, sylMax: 2, clusters: false, initialVowelProb: 10, finalVowelProb: 25,
  harmony: 'none', harmonyStrength: 80, bannedPairs: [], soundChanges: [],
  tonesEnabled: false, vowelTones: {}, stress: 'penultimate', stressOrtho: 'acute', stressCustom: 'ˈ',
  ortho: {}, orthoDia: {}, orthoTone: {},
  categories: ['Noun', 'Verb'], wordOrder: [{ cat: 'Noun', role: 'S' }, { cat: 'Verb', role: 'V' }],
  nounClasses: [], affixes: [{ id: 'a1', type: 'suffix', form: 'na', gloss: 'PL', target: 'Noun', meaning: 'plural' }],
  lexicon: [
    { id: 'w1', seed: 7, sylls: [{ onset: [{ type: 'C', ph: 'p' }], nucleus: { type: 'V', ph: 'a' }, coda: [] }], gloss: 'water', pos: 'Noun', isRoot: true, origin: 'concept', concept: 'water' },
  ],
  idioms: [], vocabSize: 10, numeralBase: 10, diacritics: {}, phonemeWeights: {}, customConcepts: [],
};

test('the compiled plugin registers studio UI and sync paths', () => {
  const api = mockApi();
  initialize(api);
  const r = api.registrations;
  assert.equal(r.tools.length, 1);
  assert.equal(r.tools[0].id, 'conlang-studio');
  assert.ok(r.tools[0].render.includes('__CONLANG_SYNC__'), 'panel render carries the sync endpoint');
  assert.ok(r.tools[0].render.includes('Sync to World'), 'panel tool hosts the full studio inline');
  assert.deepEqual(r.dialogs.map((d) => d.id), ['conlang-studio-import']);
  assert.equal(r.components.length, 1);
  assert.equal(r.components[0].subtype, 'conlang-studio:studio');
  assert.ok(r.components[0].render.includes('Sync to World'), 'element renderer hosts the studio body');
  assert.equal(r.slashCommands[0].label, 'ConLang Studio');
  assert.equal(r.slashCommands[0].element.type, 'custom-block-text', 'slash command embeds the studio block');
  assert.equal(r.slashCommands[0].element.subtype, 'conlang-studio:studio');
  assert.equal(r.slashCommands[0].callback, undefined, 'no dialog-opening callback');
  assert.equal(r.keybindings[0].shortcut, 'Ctrl+Alt+S');
  assert.equal(r.keybindings[0].allowInEditor, true);
  // The dialog-based importer must be registered after its dialog, and must
  // open the dialog from the importer callback (this host rejects the dialogId form).
  assert.equal(r.importers.length, 2);
  assert.ok(r.importers.every((i) => i.dialog === null), 'no dialogId-form importers');
  const dialogIdx = r.order.findIndex(([kind, id]) => kind === 'dialog' && id === 'conlang-studio-import');
  assert.ok(dialogIdx !== -1, 'import dialog registered');
  assert.ok('sync' in r.webhooks);
});

test('the sync webhook builds Lexicon/Grammar/Etymology pages with native hashtag nodes', () => {
  const api = mockApi();
  initialize(api);
  const result = api.registrations.webhooks.sync({ body: { project: PROJECT } });
  assert.equal(result.pages, 4); // index + lexicon + grammar + etymology
  const names = api.savedPages.map((p) => p.name);
  assert.ok(names.some((n) => n.includes('Testlang language')));
  assert.ok(names.some((n) => n.includes('Lexicon')));
  assert.ok(names.some((n) => n.includes('Grammar')));
  assert.ok(names.some((n) => n.includes('Etymology')));
  assert.ok(result.tags.includes('conlang'), `expected native conlang tag, got ${result.tags}`);
  assert.ok(result.tags.includes('lexicon'));
  assert.ok(api.notifications.some((n) => n.severity === 'success' && n.message.includes('synced 4 pages')));
});

test('the project importer syncs pages from a raw project file', () => {
  const api = mockApi();
  initialize(api);
  const importer = api.registrations.importers.find((i) => typeof i.cb === 'function');
  importer.cb(JSON.stringify(PROJECT));
  assert.equal(api.savedPages.length, 4);
});

test('keybinding points to the entries (host forbids openDialog outside import/export)', () => {
  const api = mockApi();
  initialize(api);
  api.registrations.keybindings[0].callback({ userId: 'u1' });
  const hints = api.notifications.filter((n) => n.severity === 'info' && n.message.includes('/ConLang Studio'));
  assert.equal(hints.length, 1);
  assert.ok(!api.registrations.opened, 'no dialog is opened from keybinding callbacks');
});

test('the open-in-studio importer opens its dialog from the callback with the file text', () => {
  const api = mockApi();
  initialize(api);
  const importer = api.registrations.importers.find((i) => i.label.includes('open in studio'));
  assert.ok(importer && importer.cb);
  importer.cb('{"lexicon":[],"consonants":["p"]}');
  assert.equal(api.registrations.opened.id, 'conlang-studio-import');
  assert.equal(api.registrations.opened.data.fileData, '{"lexicon":[],"consonants":["p"]}');
});

test('engine parity: studio render exposes the v2 feature set', () => {
  const api = mockApi();
  initialize(api);
  const comp = api.registrations.components[0].render;
  for (const marker of ['Translate', 'Generate vocabulary', 'Generate numerals', 'derive', 'Ban pair', 'Add change', 'Diacritic spellings', 'Tone spellings', 'Add slot', 'Add class', 'Idioms', 'Word histories', 'Sync to World']) {
    assert.ok(comp.includes(marker), `studio block render should include: ${marker}`);
  }
});

test('every studio tab renders without throwing (bug net)', async () => {
  const { renderToString } = await import('react-dom/server');
  const React = (await import('react')).default ?? (await import('react'));
  for (const tab of ['project', 'sounds', 'spelling', 'lexicon', 'grammar', 'etymology', 'translate']) {
    const store = { 'conlang-studio-v3:tab': tab, 'conlang-studio-v3': JSON.stringify(PROJECT) };
    globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
    const api = mockApi();
    initialize(api);
    const comp = api.registrations.components[0].render;
    const fn = new Function('return (' + comp + ')')();
    const components = new Proxy({}, { get: (_t, n) => (p) => React.createElement('div', { 'data-c': String(n) }, p?.children) });
    const html = renderToString(React.createElement(fn, { React, components, element: { data: {} }, updateElement: () => {}, readOnly: false, configurationReadOnly: false, children: [] }));
    assert.ok(html.length > 100, `tab ${tab} should render`);
    assert.ok(!html.includes('Studio hit an error'), `tab ${tab} rendered into the error boundary`);
  }
  delete globalThis.localStorage;
});

test('engine stress: generate/derive/compound/numerals/translate/page-build never throw', async () => {
  const { build } = await import('esbuild');
  await build({ entryPoints: ['src/shared/conlang.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/conlang-test.mjs', logLevel: 'error' });
  const C = await import('../node_modules/.cache/conlang-test.mjs');
  const s = { ...C.DEFAULT_STATE };
  assert.ok(s.consonants.length >= 60 && s.vowels.length >= 20, 'full IPA inventory present');
  let lex = C.generateEntries(s, 50, []);
  lex = [...lex, ...C.makeNumeralEntries(s)];
  const d = C.deriveEntry(s, lex[0], s.affixes[0]);
  assert.ok(d && d.origin === 'derived');
  assert.equal(C.combineEntries(s, lex[0], lex[1]).origin, 'compound');
  const t = C.translateText(s, 'I love water and unknownthing', true);
  assert.equal(t.tokens.length, 5);
  assert.ok(t.tokens.some((x) => x.created));
  assert.equal(C.applyWordOrder(s, t.tokens).length, 5);
  for (const e of lex) { C.renderWord(s, e, 'ipa'); C.displayOrtho(s, e); }
  assert.ok(C.syllabify(C.tokenizeIPA(s, 't͡ʃa')).length >= 1);
  const pages = C.buildConlangPages({ ...s, lexicon: lex, idioms: [{ id: 'i1', title: 'x', wordIds: [lex[0].id] }] }, { tag: 'conlang' });
  assert.equal(C.conlangPageTree(pages).length, 1);
  assert.equal(pages.length, 4);
});


test('studio render only uses components present in both panel and page-element contexts', () => {
  const api = mockApi();
  initialize(api);
  const SAFE = new Set(['Box', 'Button', 'TextField', 'Typography', 'IconButton']);
  for (const render of [api.registrations.tools[0].render, api.registrations.components[0].render]) {
    const used = new Set([...render.matchAll(/components\.([A-Za-z]+)/g)].map((m) => m[1]));
    for (const name of used) assert.ok(SAFE.has(name), `unsafe host component referenced: ${name}`);
  }
});

test('new features: fields, sound shifts, sentences, cognates', async () => {
  const { build } = await import('esbuild');
  await build({ entryPoints: ['src/shared/conlang.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/conlang-test2.mjs', logLevel: 'error' });
  const C = await import('../node_modules/.cache/conlang-test2.mjs');
  const s = { ...C.DEFAULT_STATE, soundShifts: [] };
  let lex = C.generateEntries(s, 8, []);
  // semantic fields
  const fieldEntries = C.generateFieldEntries({ ...s, lexicon: lex }, 'Kinship');
  assert.ok(fieldEntries.length > 0 && fieldEntries.every((e) => e.field === 'Kinship'));
  lex = [...lex, ...fieldEntries];
  // sound shift
  const fromPh = s.vowels.find((v) => lex.some((e) => C.renderWord(s, e, 'ipa').includes(v))) || s.vowels[0];
  const shift = { from: fromPh, to: s.vowels.find((v) => v !== fromPh) || fromPh, label: 'test shift' };
  const shifted = C.applySoundShiftToLexicon({ ...s, lexicon: lex }, shift);
  assert.ok(shifted.length > 0 && shifted.every((e) => e.origin === 'soundchange' && e.derivedFrom));
  // sentence generator
  const sent = C.buildSentence({ ...s, lexicon: lex });
  assert.ok(sent.length >= 2 && sent.every((t) => t.entry && t.role));
  // cognate groups
  const lex2 = [...lex];
  const parent = lex2.find((e) => e.id === shifted[0].derivedFrom) || lex2[0];
  parent.isRoot = true;
  lex2.push(shifted[0]);
  const groups = C.cognateGroups({ ...s, lexicon: lex2 });
  assert.ok(groups.some((g) => g.root && g.members.length > 1), 'derived word groups under its root');
});

test('full engine sweep: every exported function survives edge inputs', async () => {
  const { build } = await import('esbuild');
  await build({ entryPoints: ['src/shared/conlang.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/conlang-sweep.mjs', logLevel: 'error' });
  const C = await import('../node_modules/.cache/conlang-sweep.mjs');
  const s = { ...C.DEFAULT_STATE, soundShifts: [] };
  const lex = C.generateEntries(s, 20, []);
  const e0 = lex[0];
  assert.doesNotThrow(() => C.parseProject(JSON.stringify(s)));
  assert.throws(() => C.parseProject('not json'));
  assert.doesNotThrow(() => C.parseProject('{"langName":"X"}'), 'partial exports merge over defaults');
  assert.throws(() => C.parseProject('{"foo":1}'));
  for (let i = 0; i < 50; i++) C.genSyllables(s);
  assert.doesNotThrow(() => C.genSyllables({ ...s, consonants: [], positions: { initial: [], medial: [], final: [] } }));
  assert.doesNotThrow(() => C.genSyllables({ ...s, vowels: [] }));
  C.renderWord(s, e0, 'ipa'); C.renderWord(s, e0, 'ortho'); C.renderWord(s, { ...e0, sylls: [] }, 'ipa'); C.displayOrtho(s, e0);
  C.generateEntry(s, 'test', 'Noun'); C.generateEntries(s, 0, lex); C.generateEntries(s, 100, lex);
  C.makeNumeralEntries({ ...s, numeralBase: 4 });
  C.syllabify(C.tokenizeIPA(s, 't͡ʃa pʼ ʔ ǃ')); C.syllabify(C.tokenizeIPA(s, '')); C.syllabify([]);
  for (const a of s.affixes) C.deriveEntry(s, e0, a);
  C.deriveEntry(s, e0, { id: 'x', type: 'suffix', form: '', gloss: '', target: 'Any', meaning: '' });
  C.combineEntries(s, e0, lex[1]);
  for (const w of ['water', 'waters', 'running', 'zzzz']) C.lookupEntry(s, w);
  for (const w of ['the', 'quickly', 'running', 'house']) C.guessPos(w);
  C.applyWordOrder(s, [{ original: 'x', entry: e0, created: false }]);
  C.translateText(s, 'hello zzzqqq', true); C.translateText(s, '', false);
  for (const [f] of C.SEMANTIC_FIELDS) C.generateFieldEntries({ ...s, lexicon: lex }, f);
  C.generateFieldEntries(s, 'Nope');
  const ph = s.vowels.find((v) => C.renderWord(s, e0, 'ipa').includes(v));
  C.applySoundShift(s, e0, { from: ph, to: 'e', label: 'x' });
  C.applySoundShift(s, e0, { from: 'ʘʘʘ', to: 'e', label: 'x' });
  C.applySoundShiftToLexicon({ ...s, lexicon: lex }, { from: 'a', to: 'e', label: 'x' });
  assert.deepEqual(C.buildSentence({ ...s, lexicon: [] }), []);
  for (let i = 0; i < 20; i++) C.buildSentence({ ...s, lexicon: lex });
  C.buildSentence({ ...s, lexicon: lex, wordOrder: [] });
  C.cognateGroups(s); C.cognateGroups({ ...s, lexicon: lex });
  C.buildConlangPages({ ...s, lexicon: lex, idioms: [{ id: 'i', title: 't', wordIds: [e0.id] }] }, { tag: 'conlang' });
  C.buildConlangPages({ ...s, lexicon: [] }, { tag: 'x' });
});

test('shortening features: compound shortening, idiom fossilization, affix inflection', async () => {
  const { build } = await import('esbuild');
  await build({ entryPoints: ['src/shared/conlang.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/conlang-test3.mjs', logLevel: 'error' });
  const C = await import('../node_modules/.cache/conlang-test3.mjs');
  const s = { ...C.DEFAULT_STATE, soundShifts: [] };
  let lex = C.generateEntries(s, 6, []);
  // compound + shorten in all modes
  const comp = C.combineEntries(s, lex[0], lex[1]);
  lex.push(comp);
  for (const mode of ['both', 'first', 'second']) {
    const sh = C.shortenCompound({ ...s, lexicon: lex }, comp, mode);
    assert.ok(sh && sh.origin === 'shortened' && sh.derivedFrom === comp.id && sh.sylls.length > 0, `shorten mode ${mode}`);
  }
  // idiom fossilization
  const idiom = { id: 'i1', title: 'goodbye', meaning: 'farewell', wordIds: [lex[0].id, lex[1].id, lex[2].id], customForm: '', literal: '', example: '' };
  const foss = C.shortenIdiom({ ...s, lexicon: lex }, idiom, 1);
  assert.ok(foss && foss.origin === 'idiom-shortened' && foss.sylls.length === 3);
  // affix inflection (ablaut + affix)
  const infl = C.inflectEntry({ ...s, lexicon: lex }, lex[0], s.affixes[0]);
  assert.ok(infl && infl.origin === 'inflected' && infl.derivedFrom);
  // etymology histories include the new origins
  const pages = C.buildConlangPages({ ...s, lexicon: [...lex, foss, infl] }, { tag: 'conlang' });
  assert.ok(pages.some((p) => p.name.includes('Etymology')));
});
