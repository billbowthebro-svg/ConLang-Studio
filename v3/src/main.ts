import type { PluginAPI } from '@paracosm/plugin';
import {
  buildConlangPages,
  conlangHashtagCandidates,
  conlangHashtagTransformContent,
  conlangPageTree,
  parseProject,
  type ConlangState,
  type HashtagShape,
} from './shared/conlang';
import panel from './panel.tsx?dialog';
import studioElement from './studio-element.tsx?dialog';
import importDialog from './import-dialog.tsx?dialog';

interface TreeNode {
  name: string;
  content?: unknown[];
  meta?: Record<string, string | number | boolean>;
  children?: TreeNode[];
}

/** A tag-line paragraph ("#a #b") in page content. */
function contentTagLine(content: unknown): string | null {
  for (const node of Array.isArray(content) ? (content as Record<string, unknown>[]) : []) {
    const text = node && node.type === 'paragraph' && Array.isArray(node.children)
      ? (node.children as Record<string, unknown>[]).map((c) => (c && typeof c.text === 'string' ? c.text : '')).join('')
      : '';
    if (/^#[\w-]+( #[\w-]+)*$/.test(text)) return text;
  }
  return null;
}

/** Authored hashtag tags of a saved page: computed tags minus folder-rule tags. */
function authoredTags(saved: unknown): string[] {
  const s = saved as { _computed?: { _tags?: unknown[]; _folderTags?: unknown[] } };
  const tags = (Array.isArray(s?._computed?._tags) ? s._computed!._tags! : []).map((t) => String(t).replace(/^#/, '')).filter(Boolean);
  const folder = new Set((Array.isArray(s?._computed?._folderTags) ? s._computed!._folderTags! : []).map((t) => String(t).replace(/^#/, '')));
  return tags.filter((t) => !folder.has(t));
}

/**
 * Depth-first save of a page tree with real parent ids. Tag lines are written as
 * real hashtag inline nodes — the only form the host indexes — after a one-time
 * probe finds the node shape this host reports as tagged.
 */
function saveTree(api: PluginAPI, tree: TreeNode[]): { created: number; tags: string[] } {
  let created = 0;
  let shape: HashtagShape | null = null;
  let probed = false;
  const verified = new Set<string>();

  const createPage = (node: TreeNode, parentId?: number) => {
    if (!node || typeof node.name !== 'string' || !node.name.trim()) throw new Error('A page in the sync batch is malformed.');
    const children = Array.isArray(node.children) ? node.children : [];
    const meta = (node.meta && typeof node.meta === 'object' && !Array.isArray(node.meta) ? node.meta : {}) as Record<string, string | number | boolean>;
    const content = Array.isArray(node.content) ? node.content : [];
    const line = contentTagLine(content);
    let saved: { id: number; _computed?: { _tags?: unknown[] } };
    if (line && !probed) {
      probed = true;
      const probeTag = 'conlangsyncprobe';
      const probeLine = [{ type: 'paragraph', children: [{ text: '#' + probeTag }] }];
      let winner: HashtagShape | null = null;
      saved = undefined as never;
      for (const cand of conlangHashtagCandidates()) {
        const attempt = conlangHashtagTransformContent(probeLine, cand);
        if (!attempt) continue;
        try {
          saved = api.savePage({ id: saved ? saved.id : -1, name: node.name.trim(), content: attempt as never, meta: {}, parentId });
        } catch { continue; }
        if (authoredTags(saved).includes(probeTag)) { winner = cand; break; }
      }
      const finalContent = winner ? (conlangHashtagTransformContent(content, winner) || content) : content;
      saved = api.savePage({ id: saved ? saved.id : -1, name: node.name.trim(), content: finalContent as never, meta, parentId });
      shape = winner;
    } else if (line && shape) {
      const attempt = conlangHashtagTransformContent(content, shape);
      saved = api.savePage({ name: node.name.trim(), content: (attempt || content) as never, meta, parentId });
    } else {
      saved = api.savePage({ name: node.name.trim(), content: content as never, meta, parentId });
    }
    created += 1;
    for (const t of authoredTags(saved)) verified.add(t);
    for (const child of children) createPage(child, saved.id);
  };
  for (const node of tree) createPage(node, undefined);
  return { created, tags: Array.from(verified) };
}

function syncProject(api: PluginAPI, project: ConlangState) {
  const pages = buildConlangPages(project, { tag: 'conlang' });
  const tree = conlangPageTree(pages);
  const result = saveTree(api, tree);
  api.notify({
    severity: 'success',
    message: `ConLang Studio synced ${result.created} page${result.created === 1 ? '' : 's'} into this World with native tags.`,
  });
  return { pages: result.created, tags: result.tags };
}

/** The host injects the API. All imports from @paracosm/plugin are type-only. */
export default function initialize(api: PluginAPI) {
  // Surface exactly which registration or callback the host rejects: collect
  // failures instead of letting one throw kill the whole load, then notify.
  const failures: string[] = [];
  const reg = (name: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      failures.push(`${name}: ${String(err)}`);
      api.logger.error(`registration failed: ${name}`, err);
    }
  };
  const guard = <A extends unknown[], R>(name: string, fn: (...args: A) => R): ((...args: A) => R | undefined) =>
    (...args: A) => {
      try {
        return fn(...args);
      } catch (err) {
        failures.push(`${name}: ${String(err)}`);
        api.logger.error(`callback failed: ${name}`, err);
        api.notify({ severity: 'error', message: `ConLang Studio: ${name} failed: ${String(err)}` });
        return undefined;
      }
    };

  let endpoint: { url: string; token: string } | null = null;
  reg('registerWebhookHandler', () => {
    endpoint = api.registerWebhookHandler(
      'sync',
      {
        type: 'object',
        additionalProperties: false,
        required: ['project'],
        properties: { project: { type: 'object' } },
      },
      guard('webhook sync', (request: { body: unknown }) => syncProject(api, (request.body as { project: ConlangState }).project)),
    );
  });

  // Optional true-IPA engine: Google Cloud TTS accepts SSML <phoneme alphabet="ipa">.
  // The API key stays in the worker; the browser only gets the webhook URL + token.
  let ttsEndpoint: { url: string; token: string } | null = null;
  api.registerPreference({ id: 'cloud-tts-key', label: 'Cloud TTS API key (optional, enables true-IPA pronunciation)', type: 'string', defaultValue: '' });
  reg('registerWebhookHandler tts', () => {
    ttsEndpoint = api.registerWebhookHandler(
      'tts',
      {
        type: 'object',
        additionalProperties: false,
        required: ['ipa'],
        properties: { ipa: { type: 'string', minLength: 1, maxLength: 500 }, lang: { type: 'string', maxLength: 20 } },
      },
      async (request) => {
        const key = String(api.getPreference('cloud-tts-key') || '').trim();
        if (!key) throw new Error('Set "Cloud TTS API key" in the plugin preferences to enable true-IPA pronunciation.');
        const body = request.body as { ipa: string; lang?: string };
        const ipa = body.ipa.replace(/[<>&"']/g, '');
        const ssml = `<speak><phoneme alphabet="ipa" ph="${ipa}">${ipa}</phoneme></speak>`;
        const res = await api.sendHttpRequest('https://texttospeech.googleapis.com/v1/text:synthesize', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: { input: { ssml }, voice: { languageCode: body.lang || 'en-US' }, audioConfig: { audioEncoding: 'MP3' } },
        });
        if (res.status !== 200) throw new Error(`Cloud TTS failed (${res.status}): ${res.body.slice(0, 200)}`);
        return JSON.parse(res.body) as { audioContent?: string };
      },
    );
  });

  // Make the endpoints available to the browser studio renderers.
  const syncLiteral = JSON.stringify(endpoint);
  const ttsLiteral = JSON.stringify(ttsEndpoint);
  const inject = (source: string) =>
    source.replace(
      'function(props) {',
      `function(props) { globalThis.__CONLANG_SYNC__ = ${syncLiteral}; globalThis.__CONLANG_TTS__ = ${ttsLiteral};`,
    );

  reg('registerIcon', () =>
    api.registerIcon({
      id: 'conlang',
      name: 'ConLang',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3zm1 4v5.6l4.2 2.4-.9 1.6L11 13.7V7h2z"/></svg>',
    }),
  );

  reg('registerTool', () =>
    api.registerTool({ id: 'conlang-studio', label: 'ConLang Studio', icon: 'plugin:conlang-studio:conlang', render: inject(panel) }),
  );
  reg('registerDialog conlang-studio-import', () => api.registerDialog('conlang-studio-import', importDialog));

  reg('registerImporter sync', () =>
    api.registerImporter(['json'], 'ConLang Studio sync (create pages with native tags)', guard('importer sync', (fileData: string) => {
      syncProject(api, parseProject(fileData));
    })),
  );
  // This host opens import dialogs from the importer callback itself
  // (the dialogId form is rejected), so call openDialog here.
  reg('registerImporter open-in-studio', () =>
    api.registerImporter(['json'], 'ConLang Studio project (open in studio)', guard('importer open-in-studio', (fileData: string) => {
      api.openDialog('conlang-studio-import', { fileData });
    })),
  );

  reg('registerComponent', () =>
    api.registerComponent({ subtype: 'conlang-studio:studio', render: inject(studioElement) }),
  );

  // This host only allows openDialog from import/export callbacks, so the
  // slash command embeds the studio as a full-width page block instead of
  // opening a dialog; the keybinding points to the available entries.
  reg('registerSlashCommand', () =>
    api.registerSlashCommand({
      id: 'open',
      label: 'ConLang Studio',
      description: 'Embed the ConLang Studio full-width in this page',
      element: {
        type: 'custom-block-text',
        subtype: 'conlang-studio:studio',
        html: '<div>ConLang Studio</div>',
        children: [{ text: ' ' }],
      },
    }),
  );
  reg('registerKeybinding', () =>
    api.registerKeybinding(
      { id: 'open', label: 'Open ConLang Studio', shortcut: 'Ctrl+Alt+S', allowInEditor: true },
      guard('pointToEntries', () =>
        api.notify({ severity: 'info', message: 'ConLang Studio: use the left-panel entry, or type /ConLang Studio to embed it in this page.' }),
      ),
    ),
  );

  if (failures.length) {
    api.notify({ severity: 'error', message: `ConLang Studio: failed registrations — ${failures.join(' | ')}` });
    api.logger.error('ConLang Studio loaded with failures', failures);
  } else {
    api.notify({ severity: 'success', message: 'ConLang Studio loaded — open it from the left panel.' });
    api.logger.info('ConLang Studio ready: left panel entry hosts the studio inline.');
  }
}
