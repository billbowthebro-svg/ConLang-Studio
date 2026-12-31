import * as React from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import type { PluginToolRenderProps } from '@paracosm/plugin';
import { parseProject } from './shared/conlang';

const SAVE_KEY = 'conlang-studio-v3';
const LEGACY_KEY = 'conlang-forge-save-v1';

/** Left-panel launcher, rendered with host components so it matches the Paracosm theme. */
export default function Launcher(_props: PluginToolRenderProps) {
  const [summary, setSummary] = React.useState('No project loaded yet.');
  const [supported, setSupported] = React.useState(true);

  React.useEffect(() => {
    setSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    try {
      const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_KEY);
      if (raw) {
        const p = parseProject(raw);
        setSummary(`"${p.langName}": ${p.lexicon.length} words, ${p.consonants.length} consonants, ${p.vowels.length} vowels.`);
      }
    } catch { /* ignore corrupted save */ }
  }, []);

  return (
    <Stack spacing={1.5} sx={{ p: 1 }}>
      <Typography variant="subtitle2">ConLang Studio</Typography>
      <Typography variant="body2" color="text.secondary">
        Design a language from sounds to sentences: phonology, spelling, lexicon, grammar, and etymology.
      </Typography>
      <Typography variant="body2">{summary}</Typography>
      {!supported && <Alert severity="info">Word pronunciation needs a browser with the Web Speech API.</Alert>}
      <Typography variant="body2" color="text.secondary">
        Open the full studio with the /ConLang Studio command or Ctrl+Alt+S.
      </Typography>
    </Stack>
  );
}
