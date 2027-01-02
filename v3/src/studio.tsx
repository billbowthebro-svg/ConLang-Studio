import * as React from 'react';
import { Box, Button, TextField, Typography } from '@mui/material';
import type { PluginToolRenderProps } from '@paracosm/plugin';
import {
  CONCEPTS,
  REGISTERS,
  SEMANTIC_FIELDS,
  applySoundShiftToLexicon,
  buildSentence,
  cognateGroups,
  generateFieldEntries,
  inflectEntry,
  shortenCompound,
  shortenIdiom,
  DEFAULT_CONS,
  DEFAULT_STATE,
  DEFAULT_VOWELS,
  DIACRITICS,
  TONES,
  applyWordOrder,
  combineEntries,
  displayOrtho,
  generateEntries,
  makeNumeralEntries,
  parseProject,
  renderWord,
  syllabify,
  tokenizeIPA,
  translateText,
  type Affix,
  type ConlangState,
  type LexEntry,
} from './shared/conlang';

const SAVE_KEY = 'conlang-studio-v3';

// localStorage can throw in sandboxed element contexts; fall back to memory so
// drafts/state still survive remounts within the session.
const memStore = new Map<string, string>();
const store = {
  get(key: string): string | null {
    try { const v = store.get(key); if (v !== null) return v; } catch { /* storage blocked */ }
    return memStore.get(key) ?? null;
  },
  set(key: string, value: string): void {
    memStore.set(key, value);
    try { store.set(key, value); } catch { /* storage blocked */ }
  },
};
const LEGACY_KEY = 'conlang-forge-save-v1';

const TAB_FEATURES: Record<Tab, string> = {
  help: 'This tab. Everything below explains what each tab does, in the order you build a language. The studio auto-saves to this browser, remembers your tab, large view, and scroll positions, and works offline except for Sync, which writes to your own Paracosm server. Errors show a CLS-E## code you can relay for support. Use the ⤢ Large view button for a big fixed-size workspace. The /ConLang Studio slash command embeds the studio full-width in any page and reloads less often — recommended for long sessions.',
  sounds: 'The phoneme inventory and phonology. The full IPA chart is always visible: click a symbol to include or exclude it, and set its frequency weight (0 = never used). Set which positions each consonant can appear in (initial / medial / final). Tune syllable shape (min/max syllables, clusters, chance of starting or ending with a vowel), vowel harmony and its strength, banned vowel pairs across syllable boundaries, and sound changes at vowel junctions (a + b → c). Add diacritics with per-symbol probability, enable lexical tone and pick each vowel tone, and choose the stress pattern and how stress is written.',
  spelling: 'The orthography: how every sound is written. Map each phoneme to one or more written variants (separated with |; empty = the IPA symbol itself), plus spellings for each diacritic and each tone. Stress can be written as an acute accent, an IPA mark, or a custom prefix. Words in the Lexicon update live as you edit these maps.',
  lexicon: 'The dictionary. Generate a vocabulary from the built-in concept list (set the size first), generate the numeral series 0–base, or add words manually. Each word shows its written form, IPA, gloss, and part of speech; edit any of them inline (including respelling from IPA), mark roots, or delete. Idioms & phrases are composed from dictionary words or a custom written form, with title, literal translation, meaning, and an example.',
  grammar: 'The sentence structure. Manage word categories (parts of speech), build the sentence word-order template as reorderable slots (◀ ▶) with optional S/V/O roles, define noun classes (gender/animacy with markers), and maintain the standalone list of derivational affixes (prefixes/suffixes with form, gloss, meaning, and target category).',
  etymology: 'Where every word came from. Lists the designated root words and a history line for each generated, derived, compound, numeral, or translator-coined word. Mark roots in the Lexicon tab to see them here.',
  translate: 'Test English sentences against your dictionary. Type English, optionally apply your sentence word order from Grammar, optionally auto-create unknown words (they are added to the dictionary and can be refined in Lexicon), and view the translation in your spelling with optional IPA underneath and a word-by-word breakdown. Unknown words show in [brackets].',
  project: 'Project management: rename the language, see totals, export/import the full project as JSON, and Sync to your World — creating a hub page with Lexicon, Grammar, and Etymology child pages tagged with native hashtags (#conlang #lexicon #grammar #etymology) so they appear in tags, search, and filters.',
};

type Tab = 'help' | 'sounds' | 'spelling' | 'lexicon' | 'grammar' | 'etymology' | 'translate' | 'project';
const TABS: { id: Tab; label: string }[] = [
  { id: 'help', label: 'Help' },
  { id: 'sounds', label: 'Sounds' },
  { id: 'spelling', label: 'Spelling' },
  { id: 'lexicon', label: 'Lexicon' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'etymology', label: 'Etymology' },
  { id: 'translate', label: 'Translate' },
  { id: 'project', label: 'Project' },
];

// Only host components available in BOTH panel tools and custom page elements.
const Row = (props: Record<string, unknown> & { children?: React.ReactNode }) => (
  <Box sx={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 2, alignItems: 'center' }} {...props} />
);
const Col = (props: Record<string, unknown> & { children?: React.ReactNode }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }} {...props} />
);
// A group of buttons gets an outline so it reads as one control.
const BtnGroup = (props: Record<string, unknown> & { children?: React.ReactNode }) => (
  <Box sx={{ display: 'inline-flex', flexDirection: 'row', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1 }} {...props} />
);
// Inputs sit a little further apart from everything else.
const Field = (props: Record<string, unknown> & { children?: React.ReactNode; onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void }) => {
  const fkey = typeof props.label === 'string' ? props.label : undefined;
  return (
    <TextField
      size="small"
      variant="outlined"
      InputLabelProps={{ shrink: true, ...(props.InputLabelProps as object) }}
      {...props}
      data-fkey={fkey}
      onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
        if (fkey) {
          try {
            store.set(SAVE_KEY + ':focus', fkey);
            const caret = store.get(SAVE_KEY + ':caret:' + fkey);
            if (caret) {
              const [a, b] = caret.split(',').map(Number);
              if (Number.isFinite(a)) requestAnimationFrame(() => { try { e.target.setSelectionRange(a, Number.isFinite(b) ? b : a); } catch { /* ignore */ } });
            }
          } catch { /* ignore */ }
        }
        if (typeof props.onFocus === 'function') (props.onFocus as (e: unknown) => void)(e);
      }}
      onSelect={(e: React.SyntheticEvent<HTMLInputElement>) => {
        if (fkey) { try { const t = e.target as HTMLInputElement; store.set(SAVE_KEY + ':caret:' + fkey, `${t.selectionStart},${t.selectionEnd}`); } catch { /* ignore */ } }
      }}
      onKeyUp={(e: React.KeyboardEvent<HTMLInputElement>) => {
        if (fkey) { try { const t = e.target as HTMLInputElement; store.set(SAVE_KEY + ':caret:' + fkey, `${t.selectionStart},${t.selectionEnd}`); } catch { /* ignore */ } }
      }}
      sx={{ my: 0.5, ...(props.sx as object) }}
    />
  );
};
const textOf = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object' && 'props' in (node as { props?: unknown })) return textOf((node as { props: { children?: React.ReactNode } }).props.children);
  return '';
};
// Every button gets a tooltip: its explicit title, else its visible label.
// Native title attribute (the host component set has no Tooltip).
const Btn = (props: Record<string, unknown> & { children?: React.ReactNode }) => {
  const { children, ...rest } = props;
  const label = typeof props.title === 'string' ? props.title : textOf(children).trim();
  return (
    <Button size="small" variant="outlined" title={label} {...rest} sx={{ px: 2.5, py: 1, my: 0.5, ...(props.sx as object) }}>
      {children}
    </Button>
  );
};
// The host remounts plugin UI on polling renders, which resets DOM scroll.
// ScrollBox persists scrollTop per area so menus don't snap back to the top.
const ScrollBox = (props: Record<string, unknown> & { scrollKey: string; children?: React.ReactNode }) => {
  const { scrollKey, ...rest } = props;
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    try {
      const saved = Number(store.get(SAVE_KEY + ':scroll:' + scrollKey) || 0);
      if (ref.current && saved > 0) ref.current.scrollTop = saved;
    } catch { /* storage unavailable */ }
  }, [scrollKey]);
  return (
    <Box
      ref={ref}
      {...rest}
      onScroll={(e: React.UIEvent<HTMLDivElement>) => {
        try { store.set(SAVE_KEY + ':scroll:' + scrollKey, String(e.currentTarget.scrollTop)); } catch { /* ignore */ }
        if (typeof rest.onScroll === 'function') (rest.onScroll as (e: unknown) => void)(e);
      }}
    />
  );
};
const Check = (props: { checked: boolean; onChange: (v: boolean) => void; label: string }) => (
  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
    {props.label}
  </label>
);

// Transient input values also survive host remounts.
function useDraft<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = React.useState<T>(() => {
    try { const raw = store.get(SAVE_KEY + ':draft:' + key); if (raw !== null) return JSON.parse(raw) as T; } catch { /* ignore */ }
    return initial;
  });
  const set = (nv: T) => {
    setV(nv);
    try { store.set(SAVE_KEY + ':draft:' + key, JSON.stringify(nv)); } catch { /* ignore */ }
  };
  return [v, set];
}

function loadInitial(): ConlangState {
  try {
    const raw = store.get(SAVE_KEY) ?? store.get(LEGACY_KEY);
    if (raw) return parseProject(raw);
  } catch { /* corrupted save: start fresh */ }
  return { ...DEFAULT_STATE, lexicon: [], idioms: [] };
}

function download(filename: string, data: string, api: PluginToolRenderProps['api'] | undefined) {
  if (api?.downloadFile) {
    api.downloadFile(filename, data, 'application/json');
    return;
  }
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

class Boundary extends React.Component<{ children?: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: String(error) };
  }
  render() {
    return this.state.error ? (
      <Typography variant="body2" sx={{ color: 'error.main', p: 1 }}>Studio hit an error [CLS-E01]: {this.state.error}</Typography>
    ) : (
      this.props.children
    );
  }
}

/** The studio body, shared by the left-panel tool and the in-page studio block. */
export function StudioBody(props: { api?: PluginToolRenderProps['api'] }) {
  const { api } = props;
  const [state, setState] = React.useState<ConlangState>(loadInitial);
  const [tab, setTabRaw] = React.useState<Tab>(() => {
    try { const t = store.get(SAVE_KEY + ':tab'); if (t && TABS.some((x) => x.id === t)) return t as Tab; } catch { /* ignore */ }
    return 'sounds';
  });
  const setTab = (t: Tab) => {
    setTabRaw(t);
    try { store.set(SAVE_KEY + ':tab', t); } catch { /* storage unavailable */ }
  };
  const [status, setStatus] = React.useState<{ severity: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [newCons, setNewCons] = useDraft('newCons', '');
  const [newVowel, setNewVowel] = useDraft('newVowel', '');
  const [gloss, setGloss] = useDraft('gloss', '');
  const [pos, setPos] = useDraft('pos', 'Noun');
  const [editingId, setEditingId] = useDraft<string | null>('editingId', null);
  const [edit, setEdit] = useDraft<Partial<LexEntry>>('edit', {});
  const [newAffix, setNewAffix] = useDraft<Partial<Affix>>('newAffix', { type: 'suffix', form: '', gloss: '', target: 'Any', meaning: '' });
  const [pairA, setPairA] = useDraft('pairA', '');
  const [pairB, setPairB] = useDraft('pairB', '');
  const [chA, setChA] = useDraft('chA', '');
  const [chB, setChB] = useDraft('chB', '');
  const [chTo, setChTo] = useDraft('chTo', '');
  const [lexFilter, setLexFilterRaw] = React.useState<'all' | 'roots' | 'idioms'>(() => {
    try { const f = store.get(SAVE_KEY + ':filter'); if (f === 'all' || f === 'roots' || f === 'idioms') return f; } catch { /* ignore */ }
    return 'all';
  });
  const setLexFilter = (f: 'all' | 'roots' | 'idioms') => {
    setLexFilterRaw(f);
    try { store.set(SAVE_KEY + ':filter', f); } catch { /* storage unavailable */ }
  };
  const [newIdiom, setNewIdiom] = useDraft('newIdiom', { title: '', customForm: '', literal: '', meaning: '', example: '', wordIds: [] as string[] });
  const [idiomWord, setIdiomWord] = useDraft('idiomWord', '');
  const [big, setBigRaw] = React.useState(() => {
    try { return store.get(SAVE_KEY + ':big') === '1'; } catch { return false; }
  });
  const setBig = (v: boolean) => {
    setBigRaw(v);
    try { store.set(SAVE_KEY + ':big', v ? '1' : '0'); } catch { /* storage unavailable */ }
  };
  const [newCat, setNewCat] = useDraft('newCat', '');
  const [newClass, setNewClass] = useDraft('newClass', { name: '', kind: 'Gender', marker: '' });
  const [newSlot, setNewSlot] = useDraft('newSlot', { cat: 'Noun', role: '' });
  const [search, setSearch] = useDraft('search', '');
  const [posFilter, setPosFilter] = useDraft('posFilter', '');
  const [originFilter, setOriginFilter] = useDraft('originFilter', '');
  const [sortBy, setSortBy] = useDraft<'alpha' | 'pos'>('sortBy', 'alpha');
  const [newShift, setNewShift] = useDraft('newShift', { from: '', to: '', label: '' });
  const [genField, setGenField] = useDraft('genField', SEMANTIC_FIELDS[0][0]);
  const [shortenMode, setShortenMode] = useDraft<'both' | 'first' | 'second'>('shortenMode', 'both');
  const [sentence, setSentence] = useDraft<{ entry: LexEntry; role: string }[] | null>('sentence', null);
  const [transText, setTransText] = useDraft('transText', '');
  const [transResult, setTransResult] = useDraft<{ tokens: ReturnType<typeof translateText>['tokens'] } | null>('transResult', null);
  const [useOrder, setUseOrder] = React.useState(true);
  const [autoCreate, setAutoCreate] = React.useState(false);
  const [showIpa, setShowIpa] = React.useState(true);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    try { store.set(SAVE_KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  }, [state]);

  const [mounts, setMounts] = React.useState(() => {
    try { return Number(store.get(SAVE_KEY + ':mounts') || 0); } catch { return 0; }
  });
  const [lastMount, setLastMount] = React.useState('');
  React.useEffect(() => {
    setMounts((m) => {
      const n = m + 1;
      try {
        store.set(SAVE_KEY + ':mounts', String(n));
        store.set(SAVE_KEY + ':lastMount', new Date().toISOString());
      } catch { /* ignore */ }
      return n;
    });
    try { setLastMount(new Date(store.get(SAVE_KEY + ':lastMount') || Date.now()).toLocaleTimeString()); } catch { /* ignore */ }
  }, []);

  React.useEffect(() => {
    try {
      const fkey = store.get(SAVE_KEY + ':focus');
      if (fkey) {
        const el = document.querySelector(`[data-fkey="${CSS.escape(fkey)}"]`) as HTMLElement | null;
        if (el) el.focus();
      }
    } catch { /* ignore */ }
  }, [tab, big]);

  React.useEffect(() => {
    const onError = (e: ErrorEvent) => {
      e.preventDefault();
      setStatus({ severity: 'error', message: `[CLS-E02] ${e.message}` });
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      e.preventDefault();
      setStatus({ severity: 'error', message: `[CLS-E03] ${String(e.reason)}` });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  const update = (changes: Partial<ConlangState>) =>
    setState((s) => {
      const next = { ...s, ...changes };
      // Persist synchronously: the host can remount the in-page block mid-keystroke,
      // and an effect-based save would restore the previous value.
      try { store.set(SAVE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });

  const sync = async () => {
    const sync = (globalThis as unknown as { __CONLANG_SYNC__?: { url: string; token: string } }).__CONLANG_SYNC__;
    if (!sync) {
      setStatus({ severity: 'error', message: '[CLS-E04] Sync endpoint unavailable. Use the import menu: "ConLang Studio sync (create pages with native tags)".' });
      return;
    }
    try {
      const res = await fetch(sync.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${sync.token}` },
        body: JSON.stringify({ project: state }),
      });
      if (!res.ok) throw new Error(`Sync failed (${res.status})`);
      const data = (await res.json()) as { pages: number };
      setStatus({ severity: 'success', message: `Synced ${data.pages} pages into this World with native tags.` });
    } catch (err) {
      setStatus({ severity: 'error', message: `[CLS-E04] Sync failed: ${String(err)}` });
    }
  };

  const importFile = async (file: File) => {
    try {
      const project = parseProject(await file.text());
      setState(project);
      setStatus({ severity: 'success', message: `Loaded "${project.langName}" with ${project.lexicon.length} words.` });
    } catch (err) {
      setStatus({ severity: 'error', message: `[CLS-E05] Import failed: ${String(err)}` });
    }
  };

  const doTranslate = () => {
    const { tokens, lexicon } = translateText(state, transText, autoCreate);
    if (autoCreate && lexicon.length !== state.lexicon.length) update({ lexicon });
    setTransResult({ tokens });
  };

  const phonemes = React.useMemo(() => [...state.vowels, ...state.consonants], [state.vowels, state.consonants]);
  const statusColor = status?.severity === 'error' ? 'error.main' : status?.severity === 'success' ? 'success.main' : 'info.main';
  const visibleLexicon = (lexFilter === 'roots' ? state.lexicon.filter((e) => e.isRoot) : state.lexicon)
    .filter((e) => !search || e.gloss.toLowerCase().includes(search.toLowerCase()))
    .filter((e) => !posFilter || e.pos === posFilter)
    .filter((e) => !originFilter || (e.origin || 'manual') === originFilter)
    .sort((a, b) => (sortBy === 'pos' ? a.pos.localeCompare(b.pos) || a.gloss.localeCompare(b.gloss) : a.gloss.localeCompare(b.gloss)));
  const transItems = React.useMemo(() => (transResult ? (useOrder ? applyWordOrder(state, transResult.tokens) : transResult.tokens) : []), [transResult, useOrder, state]);
  const transOrtho = transItems.map((t) => (t.entry ? displayOrtho(state, t.entry) : `[${t.original}]`)).join(' ');
  const transIpa = transItems.map((t) => (t.entry ? renderWord(state, t.entry, 'ipa') : `[${t.original}]`)).join(' ');
  const unknownCount = transItems.filter((t) => !t.entry).length;

  const allCons = React.useMemo(() => [...DEFAULT_CONS, ...state.consonants.filter((c) => !DEFAULT_CONS.includes(c))], [state.consonants]);
  const allVowels = React.useMemo(() => [...DEFAULT_VOWELS, ...state.vowels.filter((v) => !DEFAULT_VOWELS.includes(v))], [state.vowels]);

  const togglePhoneme = (kind: 'consonants' | 'vowels', ph: string) => {
    const has = state[kind].includes(ph);
    const next = has ? state[kind].filter((x) => x !== ph) : [...state[kind], ph];
    const positions = kind === 'consonants'
      ? { initial: has ? state.positions.initial.filter((x) => x !== ph) : [...state.positions.initial, ph], medial: has ? state.positions.medial.filter((x) => x !== ph) : [...state.positions.medial, ph], final: has ? state.positions.final.filter((x) => x !== ph) : [...state.positions.final, ph] }
      : state.positions;
    update({ [kind]: next, positions } as Partial<ConlangState>);
  };

  const addPhoneme = (kind: 'consonants' | 'vowels', value: string, setValue: (v: string) => void) => {
    const v = value.trim();
    if (!v || state[kind].includes(v)) return;
    const next = [...state[kind], v];
    const positions = kind === 'consonants' ? { initial: [...state.positions.initial, v], medial: [...state.positions.medial, v], final: [...state.positions.final, v] } : state.positions;
    update({ [kind]: next, positions } as Partial<ConlangState>);
    setValue('');
  };

  const startEdit = (e: LexEntry) => {
    setEditingId(e.id);
    setEdit({ gloss: e.gloss, pos: e.pos, definition: e.definition || '', classId: e.classId || '', field: e.field || '', register: e.register || 'neutral' });
  };
  const saveEdit = () => {
    if (!editingId) return;
    update({ lexicon: state.lexicon.map((x) => (x.id === editingId ? { ...x, ...edit, sylls: x.sylls, seed: x.seed + 1 } : x)) });
    setEditingId(null);
  };

  const body = (
    <Boundary>
    <Box sx={{ p: 1 }}>
      <Row sx={{ mb: 1 }}>
        <Field size="small" label="Language name (used for pages and the export file)" value={state.langName} onChange={(e) => update({ langName: e.target.value })} sx={{ minWidth: 200 }} />
        <Typography variant="body2" color="text.secondary">
          {state.lexicon.length} words · {state.consonants.length} consonants · {state.vowels.length} vowels · {state.affixes.length} affixes
        </Typography>
        <Btn size="small" variant="outlined" onClick={() => setBig(true)} title="Open the studio in a large dedicated view">⤢ Large view</Btn>
      </Row>
      <BtnGroup sx={{ mb: 1 }}>
        {TABS.map((t) => (
          <Btn key={t.id} variant={tab === t.id ? 'contained' : 'outlined'} size="small" onClick={() => setTab(t.id)}>
            {t.label}
          </Btn>
        ))}
      </BtnGroup>
      {status && (
        <Typography variant="body2" sx={{ color: statusColor, mb: 1 }} onClick={() => setStatus(null)}>
          {status.message} ✕
        </Typography>
      )}

      {tab === 'help' && (
        <Col>
          <Typography variant="subtitle1">ConLang Studio — help</Typography>
          <Typography variant="body2" color="text.secondary">
            Build a language from sounds to sentences. The studio auto-saves in this browser and restores your tab, large view, filter, and scroll positions. Everything is local
            except Sync, which writes pages to your own Paracosm server. If anything errors, note the [CLS-E##] code shown in the status line. Open ⤢ Large view for a big fixed-size
            workspace. Tip: the in-page block (type /ConLang Studio in any note) reloads far less often than the side panel — use it as your main workspace.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Diagnostics: this studio UI has remounted {mounts} time(s) since the counter was added (last at {lastMount || '—'}). Paracosm remounts plugin UI on its
            polling renders; watch this number while using the left panel vs. an embedded /ConLang Studio block to compare how often each surface reloads.
          </Typography>
          {TABS.filter((t) => t.id !== 'help').map((t) => (
            <Box key={t.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1 }}>
              <Btn variant={tab === t.id ? 'contained' : 'outlined'} onClick={() => setTab(t.id)} sx={{ mb: 0.5 }}>{t.label}</Btn>
              <Typography variant="body2" color="text.secondary">{TAB_FEATURES[t.id]}</Typography>
            </Box>
          ))}
        </Col>
      )}

      {tab === 'project' && (
        <Col>
          <BtnGroup>
            <Btn variant="contained" onClick={sync}>Sync to World (native tags)</Btn>
            <Btn variant="outlined" onClick={() => download(`${state.langName || 'conlang'}.conlang.json`, JSON.stringify(state, null, 2), api)}>Export project JSON</Btn>
            <Btn variant="outlined" onClick={() => fileRef.current?.click()}>Import project JSON</Btn>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
          </BtnGroup>
        </Col>
      )}

      {tab === 'sounds' && (
        <Col>
          <Box>
            <Typography variant="subtitle2">Consonants — the full IPA chart; click a symbol to include or exclude it</Typography>
            <ScrollBox scrollKey="cons" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 0.5, my: 0.5, maxHeight: 260, overflowY: 'auto' }}>
              {allCons.map((c) => {
                const on = state.consonants.includes(c);
                return (
                  <Row key={c}>
                    <Btn variant={on ? 'contained' : 'outlined'} onClick={() => togglePhoneme('consonants', c)}>{c}</Btn>
                    {on && (
                      <Field type="number" size="small" value={state.phonemeWeights[c] ?? 50} inputProps={{ min: 0, max: 100 }} sx={{ width: 70 }}
                        onChange={(e) => update({ phonemeWeights: { ...state.phonemeWeights, [c]: Number(e.target.value) } })} />
                    )}
                  </Row>
                );
              })}
            </ScrollBox>
            <Row>
              <Field size="small" label="Add a custom consonant symbol (IPA)" value={newCons} onChange={(e) => setNewCons(e.target.value)} />
              <Btn variant="contained" onClick={() => addPhoneme('consonants', newCons, setNewCons)}>Add</Btn>
            </Row>
          </Box>
          <Box>
            <Typography variant="subtitle2">Vowels — the full IPA vowel chart; click to include or exclude</Typography>
            <ScrollBox scrollKey="vowels" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 0.5, my: 0.5, maxHeight: 260, overflowY: 'auto' }}>
              {allVowels.map((v) => {
                const on = state.vowels.includes(v);
                return (
                  <Row key={v}>
                    <Btn variant={on ? 'contained' : 'outlined'} onClick={() => togglePhoneme('vowels', v)}>{v}</Btn>
                    {on && (
                      <Field type="number" size="small" value={state.phonemeWeights[v] ?? 50} inputProps={{ min: 0, max: 100 }} sx={{ width: 70 }}
                        onChange={(e) => update({ phonemeWeights: { ...state.phonemeWeights, [v]: Number(e.target.value) } })} />
                    )}
                  </Row>
                );
              })}
            </ScrollBox>
            <Row>
              <Field size="small" label="Add a custom vowel symbol (IPA)" value={newVowel} onChange={(e) => setNewVowel(e.target.value)} />
              <Btn variant="contained" onClick={() => addPhoneme('vowels', newVowel, setNewVowel)}>Add</Btn>
            </Row>
          </Box>
          <Box>
            <Typography variant="subtitle2">Historical sound changes (applied in order; add shifted forms to the dictionary)</Typography>
            <Col>
              {state.soundShifts.map((sh, i) => (
                <Row key={i}>
                  <Btn size="small" variant="outlined" disabled={i === 0} onClick={() => { const o = [...state.soundShifts]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; update({ soundShifts: o }); }}>◀</Btn>
                  <Typography sx={{ fontWeight: 700 }}>{sh.from} → {sh.to}</Typography>
                  {sh.label && <Typography variant="body2">— {sh.label}</Typography>}
                  <Btn size="small" variant="outlined" disabled={i === state.soundShifts.length - 1} onClick={() => { const o = [...state.soundShifts]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; update({ soundShifts: o }); }}>▶</Btn>
                  <Btn size="small" variant="contained" title="Add the shifted form of every word containing this sound" onClick={() => {
                    const added = applySoundShiftToLexicon(state, sh);
                    update({ lexicon: [...state.lexicon, ...added] });
                    setStatus({ severity: 'success', message: `Sound shift ${sh.from}→${sh.to} produced ${added.length} new forms.` });
                  }}>Apply to dictionary</Btn>
                  <Btn size="small" color="error" onClick={() => update({ soundShifts: state.soundShifts.filter((_, j) => j !== i) })}>✕</Btn>
                </Row>
              ))}
            </Col>
            <Row>
              <Field size="small" label="From (IPA)" value={newShift.from} onChange={(e) => setNewShift({ ...newShift, from: e.target.value })} sx={{ width: 80 }} />
              <Typography>→</Typography>
              <Field size="small" label="To (IPA)" value={newShift.to} onChange={(e) => setNewShift({ ...newShift, to: e.target.value })} sx={{ width: 80 }} />
              <Field size="small" label="Label" value={newShift.label} onChange={(e) => setNewShift({ ...newShift, label: e.target.value })} sx={{ minWidth: 160 }} />
              <Btn variant="outlined" disabled={!newShift.from.trim() || !newShift.to.trim()} onClick={() => { update({ soundShifts: [...state.soundShifts, { from: newShift.from.trim(), to: newShift.to.trim(), label: newShift.label.trim() }] }); setNewShift({ from: '', to: '', label: '' }); }}>Add shift</Btn>
            </Row>
          </Box>
          <Box>
            <Typography variant="subtitle2">Consonant positions (initial / medial / final)</Typography>
            <ScrollBox scrollKey="positions" sx={{ maxHeight: 180, overflowY: 'auto' }}>
              <Col>
                {state.consonants.map((c) => (
                  <Row key={c}>
                    <Typography sx={{ minWidth: 30, fontWeight: 700 }}>{c}</Typography>
                    {(['initial', 'medial', 'final'] as const).map((p) => (
                      <Check key={p} label={p}
                        checked={state.positions[p].includes(c)}
                        onChange={(v) => update({ positions: { ...state.positions, [p]: v ? [...state.positions[p], c] : state.positions[p].filter((x) => x !== c) } })} />
                    ))}
                  </Row>
                ))}
              </Col>
            </ScrollBox>
          </Box>
          <Typography variant="subtitle2">Syllable and word shape</Typography>
          <Row>
            <Field type="number" size="small" label="Syllables min" value={state.sylMin} inputProps={{ min: 1, max: 6 }} onChange={(e) => update({ sylMin: Number(e.target.value) })} />
            <Field type="number" size="small" label="Syllables max" value={state.sylMax} inputProps={{ min: 1, max: 6 }} onChange={(e) => update({ sylMax: Math.max(Number(e.target.value), state.sylMin) })} />
            <Field type="number" size="small" label="% starting with vowel" value={state.initialVowelProb} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ initialVowelProb: Number(e.target.value) })} />
            <Field type="number" size="small" label="% ending with vowel" value={state.finalVowelProb} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ finalVowelProb: Number(e.target.value) })} />
            <Check label="Clusters" checked={state.clusters} onChange={(v) => update({ clusters: v })} />
          </Row>
          <Typography variant="subtitle2">Vowel harmony</Typography>
          <Row>
            <Field select size="small" label="Harmony" value={state.harmony} onChange={(e) => update({ harmony: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 160 }}>
              {[['none', 'None'], ['frontback', 'Front / back'], ['rounded', 'Rounded / unrounded'], ['height', 'Height']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Field>
            {state.harmony !== 'none' && (
              <Field type="number" size="small" label="Strength %" value={state.harmonyStrength} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ harmonyStrength: Number(e.target.value) })} />
            )}
          </Row>
          <Typography variant="subtitle2">Illegal vowel combinations (across syllable boundaries)</Typography>
          <Row>
            <Field select size="small" value={pairA || state.vowels[0] || 'a'} onChange={(e) => setPairA(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              {state.vowels.map((v) => <option key={v} value={v}>{v}</option>)}
            </Field>
            <Typography>+</Typography>
            <Field select size="small" value={pairB || state.vowels[0] || 'a'} onChange={(e) => setPairB(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              {state.vowels.map((v) => <option key={v} value={v}>{v}</option>)}
            </Field>
            <Btn variant="outlined" onClick={() => {
              const a = pairA || state.vowels[0], b = pairB || state.vowels[0];
              if (a && b && !state.bannedPairs.some((p) => p[0] === a && p[1] === b)) update({ bannedPairs: [...state.bannedPairs, [a, b]] });
            }}>Ban pair</Btn>
          </Row>
          <Row>
            {state.bannedPairs.map(([a, b], i) => (
              <Btn key={i} size="small" variant="outlined" onClick={() => update({ bannedPairs: state.bannedPairs.filter((_, j) => j !== i) })}>{a}+{b} ✕</Btn>
            ))}
          </Row>
          <Typography variant="subtitle2">Sound changes at vowel junctions (a + b → to)</Typography>
          <Row>
            <Field select size="small" value={chA || state.vowels[0] || 'a'} onChange={(e) => setChA(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              {state.vowels.map((v) => <option key={v} value={v}>{v}</option>)}
            </Field>
            <Typography>+</Typography>
            <Field select size="small" value={chB || state.vowels[0] || 'a'} onChange={(e) => setChB(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              {state.vowels.map((v) => <option key={v} value={v}>{v}</option>)}
            </Field>
            <Typography>→</Typography>
            <Field select size="small" value={chTo || state.vowels[0] || 'a'} onChange={(e) => setChTo(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              {state.vowels.map((v) => <option key={v} value={v}>{v}</option>)}
            </Field>
            <Btn variant="outlined" onClick={() => {
              const a = chA || state.vowels[0], b = chB || state.vowels[0], to = chTo || state.vowels[0];
              if (a && b && to) update({ soundChanges: [...state.soundChanges, { a, b, to }] });
            }}>Add change</Btn>
          </Row>
          <Row>
            {state.soundChanges.map((c, i) => (
              <Btn key={i} size="small" variant="outlined" onClick={() => update({ soundChanges: state.soundChanges.filter((_, j) => j !== i) })}>{c.a}+{c.b}→{c.to} ✕</Btn>
            ))}
          </Row>
          <Typography variant="subtitle2">Diacritics (chance % per token)</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 0.5 }}>
            {DIACRITICS.map((d) => (
              <Row key={d.s}>
                <Typography sx={{ fontWeight: 700 }}>{d.s}</Typography>
                <Field type="number" size="small" value={state.diacritics[d.s] ?? 0} inputProps={{ min: 0, max: 100 }} sx={{ width: 70 }}
                  onChange={(e) => update({ diacritics: { ...state.diacritics, [d.s]: Number(e.target.value) } })} />
                <Typography variant="caption" color="text.secondary">{d.label}</Typography>
              </Row>
            ))}
          </Box>
          <Typography variant="subtitle2">Vowel tone & stress</Typography>
          <Check label="Enable lexical tone on vowels" checked={state.tonesEnabled} onChange={(v) => update({ tonesEnabled: v })} />
          {state.tonesEnabled && (
            <Row>
              {state.vowels.map((v) => (
                <Field key={v} select size="small" label={`Tone of ${v}`} value={state.vowelTones[v] || 'none'} onChange={(e) => update({ vowelTones: { ...state.vowelTones, [v]: e.target.value } })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 130 }}>
                  <option value="none">No tone</option>
                  {TONES.map((t) => <option key={t.id} value={t.id}>{t.label} {t.mark}</option>)}
                </Field>
              ))}
            </Row>
          )}
          <Row>
            <Field select size="small" label="Stressed syllable" value={state.stress} onChange={(e) => update({ stress: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 160 }}>
              {[['none', 'No stress'], ['first', 'First'], ['last', 'Final'], ['penultimate', 'Penultimate'], ['antepenultimate', 'Antepenultimate'], ['random', 'Random (fixed per word)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Field>
            <Field select size="small" label="Stress in spelling" value={state.stressOrtho} onChange={(e) => update({ stressOrtho: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 180 }}>
              {[['none', 'Not written'], ['acute', 'Acute accent on vowel'], ['ipa', 'IPA mark ˈ'], ['custom', 'Custom prefix']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Field>
            {state.stressOrtho === 'custom' && (
              <Field size="small" label="Custom prefix" value={state.stressCustom} onChange={(e) => update({ stressCustom: e.target.value })} sx={{ width: 80 }} />
            )}
          </Row>
        </Col>
      )}

      {tab === 'spelling' && (
        <Col>
          <Typography variant="body2" color="text.secondary">
            Map each phoneme to its written form (variants separated with "|"; empty = the IPA symbol itself), plus spellings for diacritics and tones.
          </Typography>
          <Typography variant="subtitle2">Phoneme spellings</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 0.5 }}>
            {phonemes.map((ph) => (
              <Field key={ph} size="small" label={ph} value={(state.ortho[ph] || []).join('|')} placeholder={ph}
                onChange={(e) => update({ ortho: { ...state.ortho, [ph]: e.target.value.split('|').map((s) => s.trim()).filter(Boolean) } })} />
            ))}
          </Box>
          <Typography variant="subtitle2">Diacritic spellings</Typography>
          <Typography variant="body2" color="text.secondary">How each diacritic (the symbol itself is shown large) is written in your spelling. Empty = the IPA symbol is used as-is.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 0.5 }}>
            {DIACRITICS.map((d) => (
              <Row key={d.s}>
                <Typography sx={{ fontSize: 22, fontWeight: 700, minWidth: 34, textAlign: 'center' }}>{d.s}</Typography>
                <Field size="small" label={d.label} value={state.orthoDia[d.s] ?? ''} placeholder={d.s}
                  onChange={(e) => update({ orthoDia: { ...state.orthoDia, [d.s]: e.target.value } })} />
              </Row>
            ))}
          </Box>
          <Typography variant="subtitle2">Tone spellings</Typography>
          <Typography variant="body2" color="text.secondary">How each lexical tone is written in your spelling — e.g. write "á" for a rising tone or "a˥" to keep the IPA mark. Empty = the IPA tone mark (ā, à, …) is used as-is.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 0.5 }}>
            {TONES.map((t) => (
              <Field key={t.id} size="small" label={`${t.label} ${t.mark}`} value={state.orthoTone[t.id] ?? ''} placeholder={t.mark}
                onChange={(e) => update({ orthoTone: { ...state.orthoTone, [t.id]: e.target.value } })} />
            ))}
          </Box>
        </Col>
      )}

      {tab === 'lexicon' && (
        <Col>
<Typography variant="subtitle2">Vocabulary generation</Typography>
          <BtnGroup>
            <Field select size="small" label="Show" value={lexFilter} onChange={(e) => setLexFilter(e.target.value as typeof lexFilter)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="all">All words</option>
              <option value="roots">Roots only</option>
            </Field>
            <Field type="number" size="small" label="Vocab size" value={state.vocabSize} inputProps={{ min: 1, max: 2000 }} sx={{ width: 100 }}
              onChange={(e) => update({ vocabSize: Number(e.target.value) })} />
            <Btn variant="contained" onClick={() => update({ lexicon: generateEntries(state, state.vocabSize, state.lexicon) })}>Generate vocabulary</Btn>
            <Field select size="small" label="Base" value={state.numeralBase} onChange={(e) => update({ numeralBase: Number(e.target.value) })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              {[[4, '4'], [5, '5'], [8, '8'], [10, '10'], [12, '12'], [20, '20']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Field>
            <Btn variant="outlined" onClick={() => update({ lexicon: [...state.lexicon.filter((e) => e.origin !== 'numeral'), ...makeNumeralEntries(state)] })}>Generate numerals 0–base</Btn>
            <Btn color="error" variant="outlined" title="Delete every word in the dictionary (asks first)" onClick={() => { if (state.lexicon.length && window.confirm(`Delete all ${state.lexicon.length} words?`)) update({ lexicon: [] }); }} disabled={!state.lexicon.length}>Clear dictionary</Btn>
          </BtnGroup>
          <Typography variant="subtitle2">Generate a semantic field</Typography>
          <BtnGroup>
            <Field select label="Semantic field" value={genField} onChange={(e) => setGenField(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              {SEMANTIC_FIELDS.map(([f]) => <option key={f} value={f}>{f}</option>)}
            </Field>
            <Btn variant="contained" title="Generate every missing word of this semantic field" onClick={() => {
              const entries = generateFieldEntries(state, genField);
              update({ lexicon: [...state.lexicon, ...entries] });
              setStatus({ severity: 'success', message: `Added ${entries.length} words from "${genField}".` });
            }}>Generate field</Btn>
          </BtnGroup>
          <Typography variant="subtitle2">Add one word manually</Typography>
          <BtnGroup>
            <Field size="small" label="New word: English gloss (meaning)" value={gloss} onChange={(e) => setGloss(e.target.value)} sx={{ minWidth: 240 }} />
            <Field select size="small" label="POS" value={pos} onChange={(e) => setPos(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 120 }}>
              {state.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Field>
            <Btn variant="outlined" disabled={!gloss.trim()} onClick={() => {
              const entry: LexEntry = { id: `m${Date.now().toString(36)}`, seed: Math.floor(Math.random() * 100000), sylls: [], gloss: gloss.trim(), pos, origin: 'manual' };
              update({ lexicon: [...state.lexicon, entry] });
              setGloss('');
            }}>Add manual word</Btn>
          </BtnGroup>
          <Typography variant="subtitle2">Compounds & shortening (compounds eventually become new words)</Typography>
          <BtnGroup>
            <Field select label="Keep" value={shortenMode} onChange={(e) => setShortenMode(e.target.value as 'both' | 'first' | 'second')} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="both">both words, equal parts</option>
              <option value="first">favor the first word</option>
              <option value="second">favor the second word</option>
            </Field>
            <Btn variant="outlined" title="Shorten every compound into a new word using the mode above" disabled={!state.lexicon.some((e) => e.origin === 'compound')} onClick={() => {
              const made = state.lexicon.filter((e) => e.origin === 'compound').map((e) => shortenCompound(state, e, shortenMode)).filter((x): x is LexEntry => !!x);
              update({ lexicon: [...state.lexicon, ...made] });
              setStatus({ severity: 'success', message: `Shortened ${made.length} compound(s) into new words.` });
            }}>Shorten all compounds</Btn>
          </BtnGroup>
          <Col>
            {state.lexicon.filter((e) => e.origin === 'compound').map((e) => (
              <Row key={e.id}>
                <Typography sx={{ fontWeight: 700 }}>{displayOrtho(state, e)}</Typography>
                <Typography variant="body2">— {e.gloss}</Typography>
                <Btn size="small" variant="outlined" title="Shorten this compound into a new word (mode above)" onClick={() => {
                  const d = shortenCompound(state, e, shortenMode);
                  if (d) { update({ lexicon: [...state.lexicon, d] }); setStatus({ severity: 'success', message: `Shortened to "${displayOrtho(state, d)}".` }); }
                  else setStatus({ severity: 'error', message: '[CLS-E07] Could not shorten this compound (constituents missing).' });
                }}>Shorten</Btn>
              </Row>
            ))}
            {!state.lexicon.some((e) => e.origin === 'compound') && <Typography color="text.secondary">No compounds yet — use "Compound with first other word" in a word's editor.</Typography>}
          </Col>
          <Typography variant="subtitle2">Idioms & phrases</Typography>
          <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1 }}>
            <Row>
              <Field size="small" label="Title" value={newIdiom.title} onChange={(e) => setNewIdiom({ ...newIdiom, title: e.target.value })} />
              <Field size="small" label="Meaning" value={newIdiom.meaning} onChange={(e) => setNewIdiom({ ...newIdiom, meaning: e.target.value })} sx={{ minWidth: 180 }} />
              <Field size="small" label="Literal translation" value={newIdiom.literal} onChange={(e) => setNewIdiom({ ...newIdiom, literal: e.target.value })} sx={{ minWidth: 180 }} />
            </Row>
            <Row>
              <Field size="small" label="Example sentence" value={newIdiom.example} onChange={(e) => setNewIdiom({ ...newIdiom, example: e.target.value })} sx={{ minWidth: 220 }} />
              <Field size="small" label="Custom written form (overrides joined words)" value={newIdiom.customForm} onChange={(e) => setNewIdiom({ ...newIdiom, customForm: e.target.value })} sx={{ minWidth: 220 }} />
            </Row>
            <Row>
              <Field select size="small" label="Add word to phrase" value={idiomWord} onChange={(e) => setIdiomWord(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 160 }}>
                <option value="">Choose a word…</option>
                {state.lexicon.map((e) => <option key={e.id} value={e.id}>{displayOrtho(state, e)} ({e.gloss})</option>)}
              </Field>
              <Btn size="small" variant="outlined" disabled={!idiomWord || newIdiom.wordIds.includes(idiomWord)}
                onClick={() => { setNewIdiom({ ...newIdiom, wordIds: [...newIdiom.wordIds, idiomWord] }); setIdiomWord(''); }}>Add word</Btn>
              <Btn variant="contained" disabled={!newIdiom.title.trim() && !newIdiom.customForm.trim() && !newIdiom.wordIds.length}
                onClick={() => {
                  update({ idioms: [...state.idioms, { id: `i${Date.now().toString(36)}`, title: newIdiom.title, customForm: newIdiom.customForm, literal: newIdiom.literal, meaning: newIdiom.meaning, example: newIdiom.example, wordIds: newIdiom.wordIds }] });
                  setNewIdiom({ title: '', customForm: '', literal: '', meaning: '', example: '', wordIds: [] });
                }}>Add idiom</Btn>
            </Row>
            <Row>
              {newIdiom.wordIds.map((id) => {
                const w = state.lexicon.find((x) => x.id === id);
                return (
                  <Btn key={id} size="small" variant="outlined" onClick={() => setNewIdiom({ ...newIdiom, wordIds: newIdiom.wordIds.filter((x) => x !== id) })}>
                    {w ? displayOrtho(state, w) : id} ✕
                  </Btn>
                );
              })}
            </Row>
          </Box>
          <Col>
            {state.idioms.map((i) => {
              const form = i.customForm || i.wordIds.map((id) => state.lexicon.find((x) => x.id === id)).filter(Boolean).map((e) => displayOrtho(state, e!)).join(' ');
              return (
                <Box key={i.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.5 }}>
                  <Row>
                    <Typography sx={{ fontWeight: 700 }}>{form || i.title || 'Untitled'}</Typography>
                    {i.title && <Typography variant="body2">— {i.title}</Typography>}
                    <Btn size="small" color="error" onClick={() => update({ idioms: state.idioms.filter((x) => x.id !== i.id) })}>✕</Btn>
                  </Row>
                  {i.literal && <Typography variant="body2">literally "{i.literal}"</Typography>}
                  {i.meaning && <Typography variant="body2">means {i.meaning}</Typography>}
                  {i.example && <Typography variant="body2">Example: {i.example}</Typography>}
                  <Btn size="small" variant="outlined" title="Fossilize this phrase into a new word (first syllable of each word)" disabled={!i.wordIds.length} onClick={() => {
                    const d = shortenIdiom(state, i, 1);
                    if (d) { update({ lexicon: [...state.lexicon, d] }); setStatus({ severity: 'success', message: `Phrase fossilized as "${displayOrtho(state, d)}".` }); }
                    else setStatus({ severity: 'error', message: '[CLS-E08] Add words to this idiom first.' });
                  }}>Shorten into word</Btn>
                </Box>
              );
            })}
          </Col>
<Typography variant="subtitle2">Search & filter the dictionary</Typography>
          <BtnGroup>
            <Field label="Search gloss (filters the list below)" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 180 }} />
            <Field select label="POS" value={posFilter} onChange={(e) => setPosFilter(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="">All</option>
              {state.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Field>
            <Field select label="Origin" value={originFilter} onChange={(e) => setOriginFilter(e.target.value)} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="">All</option>
              {['concept', 'derived', 'compound', 'shortened', 'idiom-shortened', 'inflected', 'numeral', 'translator', 'manual', 'soundchange'].map((o) => <option key={o} value={o}>{o}</option>)}
            </Field>
            <Field select label="Sort" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'alpha' | 'pos')} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="alpha">A–Z</option>
              <option value="pos">By POS</option>
            </Field>
          </BtnGroup>
          <ScrollBox scrollKey="lexicon" sx={{ maxHeight: 380, overflowY: 'auto' }}>
            <Col>
              {visibleLexicon.map((e) => (
                <Box key={e.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.5 }}>
                  <Row>
                    <Typography sx={{ fontWeight: 700, minWidth: 100 }}>{displayOrtho(state, e) || '—'}</Typography>
                    <Typography variant="body2" sx={{ fontStyle: 'italic' }}>/ {renderWord(state, e, 'ipa')} /</Typography>
                    <Typography variant="body2">— {e.gloss} ({e.pos})</Typography>
                    {e.field && <Typography variant="caption" sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 0.5 }}>{e.field}</Typography>}
                    {e.register && e.register !== 'neutral' && <Typography variant="caption" sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 0.5 }}>{e.register}</Typography>}
                    <Btn size="small" onClick={() => update({ lexicon: state.lexicon.map((x) => (x.id === e.id ? { ...x, isRoot: !x.isRoot } : x)) })}>{e.isRoot ? 'root ✓' : 'root'}</Btn>
                    <Btn size="small" onClick={() => (editingId === e.id ? setEditingId(null) : startEdit(e))}>edit</Btn>
                    <Btn size="small" color="error" onClick={() => update({ lexicon: state.lexicon.filter((x) => x.id !== e.id) })}>✕</Btn>
                  </Row>
                  {editingId === e.id && (
                    <Col sx={{ mt: 0.5 }}>
                      <Row>
                        <Field size="small" label="Gloss" value={edit.gloss ?? ''} onChange={(ev) => setEdit({ ...edit, gloss: ev.target.value })} />
                        <Field select size="small" label="POS" value={edit.pos ?? 'Noun'} onChange={(ev) => setEdit({ ...edit, pos: ev.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
                          {state.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                        </Field>
                        <Field select size="small" label="Field" value={edit.field ?? ''} onChange={(ev) => setEdit({ ...edit, field: ev.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
                          <option value="">—</option>
                          {SEMANTIC_FIELDS.map(([f]) => <option key={f} value={f}>{f}</option>)}
                        </Field>
                        <Field select size="small" label="Register" value={edit.register ?? 'neutral'} onChange={(ev) => setEdit({ ...edit, register: ev.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
                          {REGISTERS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </Field>
                        {state.nounClasses.length > 0 && (
                          <Field select size="small" label="Class" value={edit.classId ?? ''} onChange={(ev) => setEdit({ ...edit, classId: ev.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
                            <option value="">—</option>
                            {state.nounClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </Field>
                        )}
                      </Row>
                      <Field size="small" label="Definition" value={edit.definition ?? ''} onChange={(ev) => setEdit({ ...edit, definition: ev.target.value })} fullWidth />
                      <Field size="small" label="Respell / set IPA (re-syllabified)" placeholder={renderWord(state, e, 'ipa')}
                        onChange={(ev) => {
                          const sylls = syllabify(tokenizeIPA(state, ev.target.value));
                          update({ lexicon: state.lexicon.map((x) => (x.id === e.id ? { ...x, sylls, seed: x.seed + 1 } : x)) });
                        }} />
                      <Row>
                        <Btn size="small" variant="contained" onClick={saveEdit}>Save</Btn>
                        <Btn size="small" onClick={() => setEditingId(null)}>Cancel</Btn>
                        <Btn size="small" onClick={() => {
                          const others = state.lexicon.filter((x) => x.id !== e.id);
                          if (others.length) update({ lexicon: [...state.lexicon, combineEntries(state, e, others[0])] });
                        }}>Compound with first other word</Btn>
                      </Row>
                    </Col>
                  )}
                </Box>
              ))}
              {!visibleLexicon.length && <Typography color="text.secondary">No words here yet.</Typography>}
            </Col>
          </ScrollBox>
                  </Col>
      )}

      {tab === 'grammar' && (
        <Col>
          <Typography variant="subtitle2">Word categories</Typography>
          <Row>
            {state.categories.map((c) => (
              <Btn key={c} size="small" variant="outlined" onClick={() => update({ categories: state.categories.filter((x) => x !== c) })}>{c} ✕</Btn>
            ))}
            <Field size="small" label="New word category name" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
            <Btn variant="outlined" disabled={!newCat.trim()} onClick={() => { update({ categories: [...state.categories, newCat.trim()] }); setNewCat(''); }}>Add</Btn>
          </Row>
          <Typography variant="subtitle2">Noun classes (gender / animacy)</Typography>
          <Col>
            {state.nounClasses.map((c) => (
              <Row key={c.id}>
                <Typography sx={{ fontWeight: 700 }}>{c.name}</Typography>
                <Typography variant="body2">— {c.kind}{c.marker ? ` · marker ${c.marker}` : ''}</Typography>
                <Btn size="small" color="error" onClick={() => update({ nounClasses: state.nounClasses.filter((x) => x.id !== c.id) })}>✕</Btn>
              </Row>
            ))}
          </Col>
          <Row>
            <Field size="small" label="Name" value={newClass.name} onChange={(e) => setNewClass({ ...newClass, name: e.target.value })} />
            <Field select size="small" label="Kind" value={newClass.kind} onChange={(e) => setNewClass({ ...newClass, kind: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              {['Gender', 'Animate', 'Other'].map((k) => <option key={k} value={k}>{k}</option>)}
            </Field>
            <Field size="small" label="Marker" value={newClass.marker} onChange={(e) => setNewClass({ ...newClass, marker: e.target.value })} sx={{ width: 90 }} />
            <Btn variant="outlined" disabled={!newClass.name.trim()} onClick={() => { update({ nounClasses: [...state.nounClasses, { id: `c${Date.now().toString(36)}`, ...newClass }] }); setNewClass({ name: '', kind: 'Gender', marker: '' }); }}>Add class</Btn>
          </Row>
          <Typography variant="subtitle2">Sentence word order (◀ ▶ to reorder)</Typography>
          <Row>
            {state.wordOrder.map((w, i) => (
              <Row key={i}>
                <Btn size="small" variant="outlined" disabled={i === 0} onClick={() => { const o = [...state.wordOrder]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; update({ wordOrder: o }); }}>◀</Btn>
                <Typography sx={{ fontWeight: 700 }}>{w.role ? `${w.role} (${w.cat})` : w.cat}</Typography>
                <Btn size="small" variant="outlined" disabled={i === state.wordOrder.length - 1} onClick={() => { const o = [...state.wordOrder]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; update({ wordOrder: o }); }}>▶</Btn>
                <Btn size="small" color="error" onClick={() => update({ wordOrder: state.wordOrder.filter((_, j) => j !== i) })}>✕</Btn>
              </Row>
            ))}
            <Field select size="small" value={newSlot.cat} onChange={(e) => setNewSlot({ ...newSlot, cat: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              {state.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Field>
            <Field select size="small" value={newSlot.role} onChange={(e) => setNewSlot({ ...newSlot, role: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ width: 70 }}>
              <option value="">—</option><option value="S">S</option><option value="V">V</option><option value="O">O</option>
            </Field>
            <Btn variant="outlined" onClick={() => { update({ wordOrder: [...state.wordOrder, newSlot] }); setNewSlot({ cat: 'Noun', role: '' }); }}>Add slot</Btn>
          </Row>
          <Typography variant="subtitle2">Derivational affixes</Typography>
          <Row>
            <Field select size="small" label="Type" value={newAffix.type} onChange={(e) => setNewAffix({ ...newAffix, type: e.target.value as 'prefix' | 'suffix' })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              <option value="prefix">prefix</option><option value="suffix">suffix</option>
            </Field>
            <Field select size="small" label="Add IPA sound to affix form" value="" onChange={(e) => { if (e.target.value) setNewAffix({ ...newAffix, form: (newAffix.form || '') + e.target.value }); }} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} sx={{ minWidth: 170 }}>
              <option value="">choose a sound…</option>
              {[...state.consonants, ...state.vowels].map((ph) => <option key={ph} value={ph}>{ph}</option>)}
            </Field>
            <Typography sx={{ fontWeight: 700 }}>{newAffix.form ? (newAffix.type === 'prefix' ? newAffix.form + '-' : '-' + newAffix.form) : '(affix form)'}</Typography>
            <Btn size="small" onClick={() => setNewAffix({ ...newAffix, form: '' })}>clear form</Btn>
            <Field size="small" label="Gloss" value={newAffix.gloss} onChange={(e) => setNewAffix({ ...newAffix, gloss: e.target.value })} />
            <Field size="small" label="Meaning" value={newAffix.meaning} onChange={(e) => setNewAffix({ ...newAffix, meaning: e.target.value })} sx={{ minWidth: 180 }} />
            <Field select size="small" label="Applies to" value={newAffix.target} onChange={(e) => setNewAffix({ ...newAffix, target: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
              {['Any', ...state.categories].map((c) => <option key={c} value={c}>{c}</option>)}
            </Field>
            <Btn variant="contained" disabled={!newAffix.form?.trim()} onClick={() => {
              update({ affixes: [...state.affixes, { id: `a${Date.now().toString(36)}`, type: newAffix.type!, form: newAffix.form!.trim(), gloss: newAffix.gloss || '', target: newAffix.target || 'Any', meaning: newAffix.meaning || '' }] });
              setNewAffix({ type: 'suffix', form: '', gloss: '', target: 'Any', meaning: '' });
            }}>Add affix</Btn>
          </Row>
<Col>
            {state.affixes.map((a) => (
              <Row key={a.id}>
                <Typography sx={{ fontWeight: 700 }}>{a.type === 'prefix' ? a.form + '-' : '-' + a.form}</Typography>
                <Typography variant="body2">— {a.meaning || a.gloss} {a.target && a.target !== 'Any' ? `· applies to ${a.target}` : ''}</Typography>
                <Btn size="small" variant="outlined" title="Create inflected forms (internal vowel change + this affix) of all words it applies to" onClick={() => {
                  const pool = state.lexicon.filter((e) => a.target === 'Any' || e.pos === a.target);
                  const made = pool.map((e) => inflectEntry(state, e, a)).filter((x): x is LexEntry => !!x);
                  update({ lexicon: [...state.lexicon, ...made] });
                  setStatus({ severity: 'success', message: `Created ${made.length} inflected form(s) with "${a.form}".` });
                }}>Inflect matching words</Btn>
                <Btn size="small" color="error" onClick={() => update({ affixes: state.affixes.filter((x) => x.id !== a.id) })}>✕</Btn>
              </Row>
            ))}
          </Col>
                  </Col>
      )}

      {tab === 'etymology' && (
        <Col>
          <Typography variant="body2" color="text.secondary">
            {state.lexicon.filter((e) => e.isRoot).length} roots · {state.lexicon.filter((e) => e.origin === 'compound').length} compounds · {state.lexicon.filter((e) => e.origin === 'derived').length} derived · {state.lexicon.filter((e) => e.origin === 'numeral').length} numerals · {state.lexicon.filter((e) => e.origin === 'translator').length} translator-added
          </Typography>
          <Typography variant="subtitle2">Root words</Typography>
          <Col>
            {state.lexicon.filter((e) => e.isRoot).map((e) => (
              <Row key={e.id}>
                <Typography sx={{ fontWeight: 700 }}>{displayOrtho(state, e)}</Typography>
                <Typography variant="body2">— {e.gloss}</Typography>
              </Row>
            ))}
            {!state.lexicon.some((e) => e.isRoot) && <Typography color="text.secondary">No roots yet — mark words as roots in Lexicon.</Typography>}
          </Col>
          <Typography variant="subtitle2">Cognate groups (by root)</Typography>
          <Col>
            {cognateGroups(state).filter((g) => g.members.length > 1).map((g, gi) => (
              <Box key={gi} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{g.root ? `${displayOrtho(state, g.root)} — ${g.root.gloss} (root)` : 'Ungrouped'}</Typography>
                <Row>
                  {g.members.filter((m) => m !== g.root).map((m) => (
                    <Btn key={m.id} size="small" variant="outlined" title={`${m.gloss} (${m.origin || 'manual'})`}>{displayOrtho(state, m)}</Btn>
                  ))}
                </Row>
              </Box>
            ))}
            {!cognateGroups(state).some((g) => g.members.length > 1) && <Typography color="text.secondary">No cognate groups yet — mark roots and derive/compound words from them.</Typography>}
          </Col>
          <Typography variant="subtitle2">Word histories</Typography>
          <Col>
            {state.lexicon.filter((e) => e.origin && e.origin !== 'manual').map((e) => (
              <Row key={e.id}>
                <Typography sx={{ fontWeight: 700 }}>{displayOrtho(state, e)}</Typography>
                <Typography variant="body2">
                  ({e.gloss}): {e.origin === 'derived' && e.derivedVia ? `derived with ${e.derivedVia.type} "${e.derivedVia.form}" from "${(state.lexicon.find((x) => x.id === e.derivedFrom) || {}).gloss || '?'}"`
                    : e.origin === 'compound' && e.compoundGlosses ? `compound of "${e.compoundGlosses[0]}" and "${e.compoundGlosses[1]}"`
                    : e.origin === 'numeral' ? `cardinal ${e.numeral} (base-${state.numeralBase})`
                    : e.origin === 'shortened' ? `shortened from the compound "${(state.lexicon.find((x) => x.id === e.derivedFrom) || {}).gloss || '?'}"`
                    : e.origin === 'idiom-shortened' ? `fossilized from an idiom/phrase`
                    : e.origin === 'inflected' ? `inflected (vowel change + affix) from "${(state.lexicon.find((x) => x.id === e.derivedFrom) || {}).gloss || '?'}"`
                    : e.origin === 'translator' ? 'coined by the translator' : e.concept ? `generated for "${e.concept}"` : e.origin}
                </Typography>
              </Row>
            ))}
          </Col>
        </Col>
      )}

      {tab === 'translate' && (
        <Col>
          <Field multiline minRows={3} fullWidth label="Type in English" value={transText} onChange={(e) => setTransText(e.target.value)} placeholder="e.g. I love water and fire" />
          <Row>
            <Btn variant="contained" disabled={!transText.trim()} onClick={doTranslate}>Translate</Btn>
            <Btn variant="outlined" onClick={() => setTransText('I love water and fire')}>Try an example</Btn>
            <Btn variant="outlined" title="Build a random sentence from your word order and dictionary" onClick={() => setSentence(buildSentence(state))}>Generate random sentence</Btn>
            <Btn variant="outlined" onClick={() => { setTransText(''); setTransResult(null); }}>Clear</Btn>
          </Row>
          <Check label="Apply my sentence word order (Grammar)" checked={useOrder} onChange={setUseOrder} />
          <Check label="Auto-create unknown words (adds them to the dictionary)" checked={autoCreate} onChange={setAutoCreate} />
          <Check label="Show IPA under the translation" checked={showIpa} onChange={setShowIpa} />
          {sentence && sentence.length > 0 && (
            <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1 }}>
              <Typography variant="overline">Random sentence ({sentence.map((x) => x.role).join(' ')})</Typography>
              <Typography variant="h6">{sentence.map((x) => displayOrtho(state, x.entry)).join(' ')}</Typography>
              <Typography variant="body2" sx={{ fontStyle: 'italic' }}>{sentence.map((x) => renderWord(state, x.entry, 'ipa')).join(' ')}</Typography>
              <Typography variant="body2" color="text.secondary">Word-by-word: {sentence.map((x) => `${x.role}:${x.entry.gloss}`).join('  ')}</Typography>
            </Box>
          )}
          {transResult && (
            <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1 }}>
              <Typography variant="overline">Translation</Typography>
              <Typography variant="h6">{transOrtho}</Typography>
              {showIpa && <Typography variant="body2" sx={{ fontStyle: 'italic' }}>{transIpa}</Typography>}
              {unknownCount > 0 && <Typography variant="body2" color="warning.main">{unknownCount} word{unknownCount > 1 ? 's' : ''} not found — shown in [brackets].</Typography>}
              <Row sx={{ mt: 1 }}>
                <Btn size="small" variant="outlined" onClick={() => { void navigator.clipboard?.writeText(transOrtho); }}>Copy</Btn>
                <Typography variant="body2" color="text.secondary">Word-by-word: {transItems.map((t) => `${t.original}→${t.entry ? displayOrtho(state, t.entry) : '?'}`).join('  ')}</Typography>
              </Row>
            </Box>
          )}
        </Col>
      )}
    </Box>
    </Boundary>
  );

  if (!big) return body;
  return (
    <Box
      sx={{ position: 'fixed', inset: 0, zIndex: 1300, bgcolor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={() => setBig(false)}
    >
      <ScrollBox scrollKey="overlay"
        sx={{ bgcolor: 'background.paper', color: 'text.primary', width: 1600, height: 1000, maxWidth: '98vw', maxHeight: '96vh', overflowY: 'auto', borderRadius: 2, boxShadow: 24 }}
        onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
      >
        <Row sx={{ p: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle1" sx={{ flex: 1 }}>ConLang Studio — {state.langName || 'Untitled language'}</Typography>
          <Btn size="small" variant="outlined" onClick={() => setBig(false)}>✕ Close</Btn>
        </Row>
        {body}
      </ScrollBox>
    </Box>
  );
}
