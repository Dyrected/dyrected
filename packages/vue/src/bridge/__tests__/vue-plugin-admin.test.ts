import { afterEach, describe, expect, it } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { defineComponent, h } from 'vue';
import { mergeAdminComponents } from '@dyrected/admin/public';
import { wrapComponents } from '../react-in-vue.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

/** What a Vue-authored plugin's built `./admin` entry exports: its Vue components, wrapped for the React admin. */
const PluginPage = defineComponent({ setup: () => () => h('p', { id: 'plugin-page' }, 'Inbox from a Vue plugin') });
const pluginAdmin = wrapComponents({ pages: { 'vue-plugin.inbox': PluginPage } }, null);

describe('a plugin written in Vue', () => {
  it('renders once merged into the admin registry, and the app can still override it', () => {
    const AppPage = defineComponent({ setup: () => () => h('p', { id: 'app-page' }, 'The app replaced it') });
    const appComponents = wrapComponents({ pages: { 'vue-plugin.other': AppPage } }, null);

    const merged = mergeAdminComponents(pluginAdmin, appComponents);
    // Already-wrapped plugin components pass through untouched, so they are not wrapped a second time.
    expect(merged.pages!['vue-plugin.inbox']).toBe(pluginAdmin.pages['vue-plugin.inbox']);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const Page = merged.pages!['vue-plugin.inbox'] as unknown as React.ComponentType<any>;
    act(() => root!.render(React.createElement(Page, {})));
    expect(container.querySelector('#plugin-page')?.textContent).toBe('Inbox from a Vue plugin');

    const overridden = mergeAdminComponents(pluginAdmin, { pages: { 'vue-plugin.inbox': appComponents.pages['vue-plugin.other'] } });
    expect(overridden.pages!['vue-plugin.inbox']).toBe(appComponents.pages['vue-plugin.other']);
  });
});
