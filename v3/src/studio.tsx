import * as React from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { PluginToolRenderProps } from '@paracosm/plugin';
import {
  CONCEPTS,
  DEFAULT_STATE,
  TONES,
  displayOrtho,
  generateEntry,
  parseProject,
  renderWord,
  type Affix,
  type ConlangState,
  type LexEntry,
} from './shared/conlang';
import { ipaToSpeechText, pickVoice } from './shared/ipa';

const SAVE_KEY = 'conlang-studio-v3';
const LEGACY_KEY = 'conlang-forge-save-v1';

type Tab = 'sounds' | 'spelling' | 'lexicon' | 'grammar' | 'project';
const TABS: { id: Tab; label: string }[] = [
  { id: 'sounds', label: 'Sounds' },
  { id: 'spelling', label: 'Spelling' },
  { id: 'lexicon', label: 'Lexicon' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'project', label: 'Project' },
];

function loadInitial(): ConlangState {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (raw) return parseProject(raw);
  } catch { /* corrupted save: start fresh */ }
  return { ...DEFAULT_STATE, lexicon: [], idioms: [] };
}

function speakIpa(ipa: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const text = ipaToSpeechText(ipa, 'en-US');
  const u = new window.SpeechSynthesisUtterance!(text || ipa);
  u.lang = 'en-US';
  const voice = pickVoice(synth.getVoices(), 'en-US');
  if (voice) u.voice = voice as SpeechSynthesisVoice;
  synth.speak(u);
}

/** The studio body, shared by the fullscreen dialog and the left-panel tool. */
export function StudioBody({ api }: PluginToolRenderProps) {
  const [state, setState] = React.useState<ConlangState>(loadInitial);
  const [tab, setTab] = React.useState<Tab>('lexicon');
  const [status, setStatus] = React.useState<{ severity: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [newCons, setNewCons] = React.useState('');
  const [newVowel, setNewVowel] = React.useState('');
  const [gloss, setGloss] = React.useState('');
  const [pos, setPos] = React.useState('Noun');
  const [newAffix, setNewAffix] = React.useState<Partial<Affix>>({ type: 'suffix', form: '', gloss: '', target: 'Any', meaning: '' });
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  }, [state]);

  const update = (changes: Partial<ConlangState>) => setState((s) => ({ ...s, ...changes }));

  const sync = async () => {
    const sync = (globalThis as unknown as { __CONLANG_SYNC__?: { url: string; token: string } }).__CONLANG_SYNC__;
    if (!sync) {
      setStatus({ severity: 'error', message: 'Sync endpoint unavailable. Use the import menu: "ConLang Studio sync (create pages with native tags)".' });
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
      setStatus({ severity: 'error', message: String(err) });
    }
  };

  const importFile = async (file: File) => {
    try {
      const project = parseProject(await file.text());
      setState(project);
      setStatus({ severity: 'success', message: `Loaded "${project.langName}" with ${project.lexicon.length} words.` });
    } catch (err) {
      setStatus({ severity: 'error', message: String(err) });
    }
  };

  const addWord = (g: string, p: string) => {
    const entry = generateEntry(state, g, p);
    update({ lexicon: [...state.lexicon, entry] });
  };

  const phonemes = [...state.vowels, ...state.consonants];

  return (
    <Box>
      <DialogTitle>
        <Stack direction="row" spacing={2} alignItems="center">
          <TextField
            size="small"
            label="Language name"
            value={state.langName}
            onChange={(e) => update({ langName: e.target.value })}
            sx={{ minWidth: 240 }}
          />
          <Typography variant="body2" color="text.secondary">
            {state.lexicon.length} words · {state.consonants.length} consonants · {state.vowels.length} vowels
          </Typography>
        </Stack>
      </DialogTitle>
      <Box sx={{ mt: 1 }}>
        <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', gap: 1 }}>
          {TABS.map((t) => (
            <Button key={t.id} variant={tab === t.id ? 'contained' : 'outlined'} size="small" onClick={() => setTab(t.id)}>
              {t.label}
            </Button>
          ))}
        </Stack>
        {status && (
          <Alert severity={status.severity} sx={{ mb: 2 }} onClose={() => setStatus(null)}>
            {status.message}
          </Alert>
        )}

        {tab === 'sounds' && (
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle2">Consonants</Typography>
              <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5, my: 1 }}>
                {state.consonants.map((c) => (
                  <Button key={c} size="small" variant="outlined" onClick={() => update({ consonants: state.consonants.filter((x) => x !== c) })}>
                    {c} ✕
                  </Button>
                ))}
              </Stack>
              <Stack direction="row" spacing={1}>
                <TextField size="small" label="Add consonant (IPA)" value={newCons} onChange={(e) => setNewCons(e.target.value)} />
                <Button
                  variant="contained"
                  onClick={() => {
                    const v = newCons.trim();
                    if (v && !state.consonants.includes(v)) update({ consonants: [...state.consonants, v], positions: { initial: [...state.positions.initial, v], medial: [...state.positions.medial, v], final: [...state.positions.final, v] } });
                    setNewCons('');
                  }}
                >
                  Add
                </Button>
              </Stack>
            </Box>
            <Box>
              <Typography variant="subtitle2">Vowels</Typography>
              <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5, my: 1 }}>
                {state.vowels.map((v) => (
                  <Button key={v} size="small" variant="outlined" onClick={() => update({ vowels: state.vowels.filter((x) => x !== v) })}>
                    {v} ✕
                  </Button>
                ))}
              </Stack>
              <Stack direction="row" spacing={1}>
                <TextField size="small" label="Add vowel (IPA)" value={newVowel} onChange={(e) => setNewVowel(e.target.value)} />
                <Button
                  variant="contained"
                  onClick={() => {
                    const v = newVowel.trim();
                    if (v && !state.vowels.includes(v)) update({ vowels: [...state.vowels, v] });
                    setNewVowel('');
                  }}
                >
                  Add
                </Button>
              </Stack>
            </Box>
            <Stack direction="row" spacing={2}>
              <TextField type="number" size="small" label="Syllables min" value={state.sylMin} inputProps={{ min: 1, max: 6 }} onChange={(e) => update({ sylMin: Number(e.target.value) })} />
              <TextField type="number" size="small" label="Syllables max" value={state.sylMax} inputProps={{ min: 1, max: 6 }} onChange={(e) => update({ sylMax: Math.max(Number(e.target.value), state.sylMin) })} />
              <TextField type="number" size="small" label="% words starting with vowel" value={state.initialVowelProb} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ initialVowelProb: Number(e.target.value) })} />
              <TextField type="number" size="small" label="% words ending with vowel" value={state.finalVowelProb} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ finalVowelProb: Number(e.target.value) })} />
            </Stack>
            <FormControlLabel control={<Checkbox checked={state.clusters} onChange={(e) => update({ clusters: e.target.checked })} />} label="Allow consonant clusters" />
            <Stack direction="row" spacing={2}>
              <TextField select size="small" label="Vowel harmony" value={state.harmony} onChange={(e) => update({ harmony: e.target.value })} SelectProps={{ native: true }} sx={{ minWidth: 200 }}>
                {[['none', 'None'], ['frontback', 'Front / back'], ['rounded', 'Rounded / unrounded'], ['height', 'Height']].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </TextField>
              {state.harmony !== 'none' && (
                <TextField type="number" size="small" label="Harmony strength %" value={state.harmonyStrength} inputProps={{ min: 0, max: 100 }} onChange={(e) => update({ harmonyStrength: Number(e.target.value) })} />
              )}
              <TextField select size="small" label="Stressed syllable" value={state.stress} onChange={(e) => update({ stress: e.target.value })} SelectProps={{ native: true }} sx={{ minWidth: 200 }}>
                {[['none', 'No stress'], ['first', 'First'], ['last', 'Final'], ['penultimate', 'Penultimate'], ['antepenultimate', 'Antepenultimate'], ['random', 'Random (fixed per word)']].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </TextField>
              <TextField select size="small" label="Stress marking in spelling" value={state.stressOrtho} onChange={(e) => update({ stressOrtho: e.target.value })} SelectProps={{ native: true }} sx={{ minWidth: 220 }}>
                {[['none', 'Not written'], ['acute', 'Acute accent on the vowel'], ['ipa', 'IPA mark ˈ'], ['custom', 'Custom prefix']].map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </TextField>
            </Stack>
            <FormControlLabel
              control={<Checkbox checked={state.tonesEnabled} onChange={(e) => update({ tonesEnabled: e.target.checked })} />}
              label="Enable lexical tone on vowels"
            />
            {state.tonesEnabled && (
              <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', gap: 1 }}>
                {state.vowels.map((v) => (
                  <TextField key={v} select size="small" label={`Tone of ${v}`} value={state.vowelTones[v] || 'none'} onChange={(e) => update({ vowelTones: { ...state.vowelTones, [v]: e.target.value } })} SelectProps={{ native: true }} sx={{ minWidth: 140 }}>
                    <option value="none">No tone</option>
                    {TONES.map((t) => (
                      <option key={t.id} value={t.id}>{t.label} {t.mark}</option>
                    ))}
                  </TextField>
                ))}
              </Stack>
            )}
          </Stack>
        )}

        {tab === 'spelling' && (
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              Map each phoneme to its written form. Variants can be separated with "|". Empty = the IPA symbol itself.
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 1 }}>
              {phonemes.map((ph) => (
                <TextField
                  key={ph}
                  size="small"
                  label={ph}
                  value={(state.ortho[ph] || []).join('|')}
                  placeholder={ph}
                  onChange={(e) => update({ ortho: { ...state.ortho, [ph]: e.target.value.split('|').map((s) => s.trim()).filter(Boolean) } })}
                />
              ))}
            </Box>
          </Stack>
        )}

        {tab === 'lexicon' && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField size="small" label="Gloss (English meaning)" value={gloss} onChange={(e) => setGloss(e.target.value)} sx={{ minWidth: 260 }} />
              <TextField select size="small" label="Part of speech" value={pos} onChange={(e) => setPos(e.target.value)} SelectProps={{ native: true }} sx={{ minWidth: 150 }}>
                {state.categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </TextField>
              <Button
                variant="contained"
                disabled={!gloss.trim()}
                onClick={() => {
                  addWord(gloss.trim(), pos);
                  setGloss('');
                }}
              >
                Generate word
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  const entries = CONCEPTS.filter(([g]) => !state.lexicon.some((e) => e.gloss === g)).slice(0, 10).map(([g, p]) => generateEntry(state, g, p));
                  update({ lexicon: [...state.lexicon, ...entries] });
                }}
              >
                Add 10 concepts
              </Button>
              <Button
                color="error"
                variant="outlined"
                onClick={() => update({ lexicon: [] })}
                disabled={!state.lexicon.length}
              >
                Clear
              </Button>
            </Stack>
            <Box sx={{ maxHeight: 420, overflowY: 'auto' }}>
              <Stack spacing={0.5}>
                {state.lexicon.map((e: LexEntry) => (
                  <Stack key={e.id} direction="row" spacing={1} alignItems="center">
                    <IconButton size="small" title="Speak pronunciation" onClick={() => speakIpa(renderWord(state, e, 'ipa'))}>
                      ▶
                    </IconButton>
                    <Typography sx={{ fontWeight: 700, minWidth: 120 }}>{displayOrtho(state, e) || '—'}</Typography>
                    <Typography variant="body2" sx={{ fontStyle: 'italic' }}>/ {renderWord(state, e, 'ipa')} /</Typography>
                    <Typography variant="body2">— {e.gloss} ({e.pos})</Typography>
                    <Button size="small" onClick={() => update({ lexicon: state.lexicon.map((x) => (x.id === e.id ? { ...x, isRoot: !x.isRoot } : x)) })}>
                      {e.isRoot ? 'root ✓' : 'mark root'}
                    </Button>
                    <Button size="small" color="error" onClick={() => update({ lexicon: state.lexicon.filter((x) => x.id !== e.id) })}>
                      ✕
                    </Button>
                  </Stack>
                ))}
                {!state.lexicon.length && <Typography color="text.secondary">No words yet — generate one above.</Typography>}
              </Stack>
            </Box>
          </Stack>
        )}

        {tab === 'grammar' && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Word order template: {(state.wordOrder || []).map((w) => (w.role ? `${w.role} (${w.cat})` : w.cat)).join(' → ') || '—'}
            </Typography>
            <Typography variant="subtitle2">Derivational affixes</Typography>
            <Stack spacing={1}>
              {state.affixes.map((a) => (
                <Stack key={a.id} direction="row" spacing={1} alignItems="center">
                  <Typography sx={{ fontWeight: 700 }}>{a.type === 'prefix' ? a.form + '-' : '-' + a.form}</Typography>
                  <Typography variant="body2">— {a.meaning || a.gloss} {a.target && a.target !== 'Any' ? `· applies to ${a.target}` : ''}</Typography>
                  <Button size="small" color="error" onClick={() => update({ affixes: state.affixes.filter((x) => x.id !== a.id) })}>✕</Button>
                </Stack>
              ))}
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField select size="small" label="Type" value={newAffix.type} onChange={(e) => setNewAffix({ ...newAffix, type: e.target.value as 'prefix' | 'suffix' })} SelectProps={{ native: true }}>
                <option value="prefix">prefix</option>
                <option value="suffix">suffix</option>
              </TextField>
              <TextField size="small" label="Form" value={newAffix.form} onChange={(e) => setNewAffix({ ...newAffix, form: e.target.value })} />
              <TextField size="small" label="Gloss" value={newAffix.gloss} onChange={(e) => setNewAffix({ ...newAffix, gloss: e.target.value })} />
              <TextField select size="small" label="Applies to" value={newAffix.target} onChange={(e) => setNewAffix({ ...newAffix, target: e.target.value })} SelectProps={{ native: true }}>
                {['Any', ...state.categories].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </TextField>
              <Button
                variant="contained"
                disabled={!newAffix.form?.trim()}
                onClick={() => {
                  update({ affixes: [...state.affixes, { id: `a${Date.now().toString(36)}`, type: newAffix.type!, form: newAffix.form!.trim(), gloss: newAffix.gloss || '', target: newAffix.target || 'Any', meaning: newAffix.meaning || '' }] });
                  setNewAffix({ type: 'suffix', form: '', gloss: '', target: 'Any', meaning: '' });
                }}
              >
                Add affix
              </Button>
            </Stack>
          </Stack>
        )}

        {tab === 'project' && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button variant="contained" onClick={sync}>Sync to World (native tags)</Button>
              <Button variant="outlined" onClick={() => api.downloadFile(`${state.langName || 'conlang'}.conlang.json`, JSON.stringify(state, null, 2), 'application/json')}>
                Export project JSON
              </Button>
              <Button variant="outlined" onClick={() => fileRef.current?.click()}>Import project JSON</Button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Sync creates "{state.langName} language" with Lexicon, Grammar, and Etymology child pages through Paracosm's own page pipeline, tagged with native hashtags
              (#conlang #lexicon #grammar #etymology), so they appear in the World's tag system, search, and filters.
            </Typography>
          </Stack>
        )}
      </Box>
    </Box>
  );
}

/** Fullscreen dialog wrapper (used where the host allows openDialog). */
export default function Studio(props: PluginToolRenderProps) {
  return (
    <Dialog open fullWidth maxWidth="lg" onClose={props.onClose}>
      <StudioBody {...props} />
    </Dialog>
  );
}
