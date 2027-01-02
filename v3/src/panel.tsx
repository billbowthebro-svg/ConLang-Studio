import * as React from 'react';
import type { PluginToolRenderProps } from '@paracosm/plugin';
import { StudioBody } from './studio';

/**
 * Left-panel entry. This host only allows openDialog from import/export
 * callbacks, so the panel tool itself hosts the full studio inline —
 * rendered with host components, so it follows the Paracosm theme.
 */
export default function Panel(props: PluginToolRenderProps) {
  return <StudioBody {...props} />;
}
