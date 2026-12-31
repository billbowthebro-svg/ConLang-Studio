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
import studio from './studio.tsx?dialog';
import launcher from './launcher.tsx?dialog';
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
  let endpoint: { url: string; token: string } | null = null;
  try {
    endpoint = api.registerWebhookHandler(
      'sync',
      {
        type: 'object',
        additionalProperties: false,
        required: ['project'],
        properties: { project: { type: 'object' } },
      },
      (request) => syncProject(api, (request.body as { project: ConlangState }).project),
    );
  } catch (err) {
    api.logger.warn('Webhook sync unavailable; use the project importer instead: ' + String(err));
  }

  // Make the sync endpoint available to the browser studio renderers.
  const syncLiteral = JSON.stringify(endpoint);
  const inject = (source: string) =>
    source.replace('function(props) {', `function(props) { globalThis.__CONLANG_SYNC__ = ${syncLiteral};`);

  api.registerIcon({
    id: 'conlang',
    name: 'ConLang',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3zm1 4v5.6l4.2 2.4-.9 1.6L11 13.7V7h2z"/></svg>',
  });

  api.registerTool({ id: 'conlang-studio', label: 'ConLang Studio', icon: 'plugin:conlang-studio:conlang', render: inject(launcher) });
  api.registerDialog('conlang-studio', inject(studio));
  api.registerDialog('conlang-studio-import', importDialog);

  api.registerImporter(['json'], 'ConLang Studio sync (create pages with native tags)', (fileData) => {
    syncProject(api, parseProject(fileData));
  });
  // This host opens import dialogs from the importer callback itself
  // (the dialogId form is rejected), so call openDialog here.
  api.registerImporter(['json'], 'ConLang Studio project (open in studio)', (fileData) => {
    api.openDialog('conlang-studio-import', { fileData });
  });

  const openStudio = () => api.openDialog('conlang-studio');
  api.registerSlashCommand({ id: 'open', label: 'ConLang Studio', description: 'Open the ConLang Studio window' }, openStudio);
  api.registerKeybinding({ id: 'open', label: 'Open ConLang Studio', shortcut: 'Ctrl+Alt+S', allowInEditor: true }, openStudio);

  api.logger.info('ConLang Studio ready: open it from the left panel, the /ConLang Studio command, or Ctrl+Alt+S.');
}
