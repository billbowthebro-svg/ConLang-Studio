import * as React from 'react';
import type { PluginComponentRenderProps } from '@paracosm/plugin';
import { StudioBody } from './studio';

/**
 * In-page studio block renderer. The host evaluates the bundled source with
 * component props; StudioBody only needs the optional client api, and falls
 * back to a browser download when it is absent.
 */
export default function StudioElement(props: PluginComponentRenderProps) {
  return <StudioBody api={undefined} />;
}
