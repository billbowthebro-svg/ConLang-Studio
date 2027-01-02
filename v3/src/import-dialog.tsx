import * as React from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import type { PluginDialogRenderProps } from '@paracosm/plugin';
import { parseProject } from './shared/conlang';

const SAVE_KEY = 'conlang-studio-v3';

/** Opened from the "open in studio" importer callback, which passes the file text as data.fileData. */
export default function ImportDialog({ data, onClose }: PluginDialogRenderProps) {
  const result = React.useMemo(() => {
    try {
      const project = parseProject(String((data as { fileData?: unknown })?.fileData ?? ''));
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(project)); } catch { /* storage unavailable */ }
      return { ok: true as const, words: project.lexicon.length, name: project.langName || 'Untitled language' };
    } catch (err) {
      return { ok: false as const, message: String(err) };
    }
  }, [data]);

  return (
    <Dialog open onClose={onClose}>
      <DialogTitle>{result.ok ? 'ConLang Studio project loaded' : 'Import failed'}</DialogTitle>
      <DialogContent>
        <Stack spacing={1}>
          {result.ok ? (
            <Alert severity="success">
              Loaded {result.words} words from &quot;{result.name}&quot;. Open the ConLang Studio (Ctrl+Alt+S) to keep working on it, or import the same file via
              &quot;ConLang Studio sync (create pages with native tags)&quot; to create its pages.
            </Alert>
          ) : (
            <Alert severity="error">{result.message}</Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            The project was saved to this browser.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
