import type { DesktopWidget, DesktopWidgetOptions, ElementLayout, Taskbar, TaskbarElement, TaskbarElementOptions, View, WidgetLayout, Widgets } from '../../api/v1/types.js';
import type { Stub } from './accept.js';

const EMPTY: View = { type: 'row', children: [] };

type Asked<Layout> = (layout: Layout) => Promise<unknown>;

export const elementAnchors = new WeakMap<object, TaskbarElement>();

/** Views the sandboxed extension draws for each layout, asked for once each and kept until it changes them. */
class Views<Layout> {
  private readonly known = new Map<string, { view: View; generation: number }>();
  private readonly asked = new Map<string, number>();
  private generation = 0;

  constructor(private ask: Asked<Layout> | null, private readonly arrived: () => void) {}

  get asking(): Asked<Layout> | null {
    return this.ask;
  }

  get(layout: Layout): View | null {
    if (!this.ask) return null;
    const key = JSON.stringify(layout);
    const known = this.known.get(key);
    if (!known && !this.asked.has(key)) this.fetch(key, layout);
    return known?.view ?? EMPTY;
  }

  replace(ask: Asked<Layout> | null): void {
    this.ask = ask;
    this.generation++;
    if (!ask) {
      this.known.clear();
      this.asked.clear();
      return;
    }
    for (const key of new Set([...this.known.keys(), ...this.asked.keys()])) this.fetch(key, JSON.parse(key) as Layout);
  }

  private fetch(key: string, layout: Layout): void {
    const generation = this.generation;
    const settled = () => {
      if (this.asked.get(key) === generation) this.asked.delete(key);
    };
    this.asked.set(key, generation);
    this.ask!(layout).then(view => {
      settled();
      if (!this.ask || generation < (this.known.get(key)?.generation ?? -1)) return;
      this.known.set(key, { view: view as View, generation });
      this.arrived();
    }, settled);
  }
}

type Changes = Partial<Omit<TaskbarElementOptions, 'key' | 'content' | 'expanded'>> & { content?: Stub; expanded?: Stub | null };
type Shown = Partial<Omit<TaskbarElementOptions, 'key'>>;

export function sandboxedElement(taskbar: Taskbar, options: TaskbarElementOptions & { content: Stub; expanded?: Stub }) {
  let real: TaskbarElement | null = null;
  const refresh = () => real?.refresh();
  const content = new Views<ElementLayout>(options.content, refresh);
  const expanded = new Views<ElementLayout>(options.expanded ?? null, refresh);
  real = taskbar.addElement({
    ...options,
    content: layout => content.get(layout)!,
    expanded: options.expanded && (layout => expanded.get(layout)!),
  });
  const element = {
    update: (changes: Changes) => {
      const { content: newContent, expanded: newExpanded, ...rest } = changes;
      const shown: Shown = rest;
      content.replace(newContent ?? content.asking);
      if ('expanded' in changes) shown.expanded = newExpanded ? layout => expanded.get(layout)! : undefined;
      expanded.replace('expanded' in changes ? newExpanded ?? null : expanded.asking);
      real!.update(shown);
    },
    refresh: () => {
      content.replace(content.asking);
      expanded.replace(expanded.asking);
    },
    dispose: () => real!.dispose(),
  };
  elementAnchors.set(element, real);
  return element;
}

type WidgetChanges = Partial<Omit<DesktopWidgetOptions, 'key' | 'sizes' | 'content'>> & { content?: Stub };

export function sandboxedWidget(widgets: Widgets, options: DesktopWidgetOptions & { content: Stub }) {
  let real: DesktopWidget | null = null;
  const content = new Views<WidgetLayout>(options.content, () => real?.refresh());
  real = widgets.add({ ...options, content: layout => content.get(layout)! });
  return {
    update: ({ content: newContent, ...rest }: WidgetChanges) => {
      content.replace(newContent ?? content.asking);
      real!.update(rest);
    },
    refresh: () => content.replace(content.asking),
    dispose: () => real!.dispose(),
  };
}
