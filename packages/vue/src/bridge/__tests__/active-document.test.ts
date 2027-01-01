import { describe, it, expect, afterEach } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { h, defineComponent, nextTick } from 'vue';
import { ActiveDocumentContext } from '@dyrected/admin/public';
import { wrapVueComponent } from '../react-in-vue';
import { useDocument } from '../../composables/useDocument';
import { defineFieldComponent } from '../../components/defineFieldComponent';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await nextTick();
  });

function mount(Component: React.ComponentType<any>, doc: Record<string, unknown>, props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const render = (next: Record<string, unknown>) =>
    act(() =>
      root!.render(
        React.createElement(ActiveDocumentContext.Provider, { value: { doc: next } }, React.createElement(Component, props)),
      ),
    );
  render(doc);
  return render;
}

describe('custom field helpers in a Vue island', () => {
  it('useDocument() follows the record', async () => {
    const Probe = defineComponent({
      setup() {
        const { doc, id } = useDocument<{ name: string }>();
        return () => h('p', `${id.value}:${doc.value.name}`);
      },
    });
    const render = mount(wrapVueComponent(Probe), { id: 'g1', name: 'Ada' });
    await tick();
    expect(container!.textContent).toBe('g1:Ada');

    render({ id: 'g1', name: 'Grace' });
    await tick();
    expect(container!.textContent).toBe('g1:Grace');
  });

  it('defineFieldComponent() receives the admin props as props', async () => {
    const Field = defineFieldComponent<string, { leadPhone: string }>((props) => {
      return () => h('p', `${props.value}:${props.doc?.leadPhone}`);
    });
    mount(wrapVueComponent(Field), {}, { value: 'hi', doc: { leadPhone: '080' } });
    await tick();
    expect(container!.textContent).toBe('hi:080');
  });
});
