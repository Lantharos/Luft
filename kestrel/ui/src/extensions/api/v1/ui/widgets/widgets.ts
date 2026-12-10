import type Clutter from 'gi://Clutter';

import type { WidgetContext, WidgetKind } from '../../../../../desktop/widgets/core/types.js';
import { widgetCatalog } from '../../../../../desktop/widgets/catalog/catalog.js';
import { SPANS } from '../../../../../desktop/widgets/core/sizes.js';
import type { ApiContext } from '../../core/context.js';
import type { DesktopWidget, DesktopWidgetOptions, WidgetLayout, Widgets } from '../../types.js';
import type { ControlHost } from '../popups/controls.js';
import { RenderedView } from '../popups/render.js';
import { menuEntries } from '../taskbar/taskbar.js';

const KEY = /^[a-z][a-z0-9-]*$/;
const SIZES = new Set(Object.keys(SPANS));
const STILL: ControlHost['act'] = () => {};

interface Drawn {
  readonly view: RenderedView;
  readonly layout: WidgetLayout;
}

export function widgetsApi(context: ApiContext): Widgets {
  return { add: options => addWidget(context, options) };
}

function addWidget(context: ApiContext, options: DesktopWidgetOptions): DesktopWidget {
  const { scope, manifest, path, dataPath } = context;
  if (!KEY.test(options.key)) throw new Error(`${options.key} isn't a lowercase key with dashes`);
  if (!options.sizes.length || !options.sizes.every(size => SIZES.has(size))) throw new Error(`${options.key} needs sizes from ${[...SIZES].join(', ')}`);
  let state = { ...options };
  const drawn = new Set<Drawn>();
  let showing = 0;
  const controls: ControlHost = { folders: [path, dataPath], extensionPath: path, act: run => context.fromPerson(run)() };
  const paint = ({ view, layout }: Drawn) => scope.run(() => view.show(state.content(layout)));
  const shown = (change: number) => {
    const before = showing > 0;
    showing += change;
    if (before !== showing > 0 && state.onShownChanged) scope.run(() => state.onShownChanged!(showing > 0));
  };
  const create = ({ size, width, height, pace, preview }: WidgetContext): Clutter.Actor => {
    const view = new RenderedView(preview ? { ...controls, act: STILL } : controls);
    view.actor.add_style_class_name('kestrel-widget-body');
    const entry = { view, layout: { size, width, height } };
    drawn.add(entry);
    paint(entry);
    let active = false;
    const follow = () => {
      if (pace.active === active) return;
      active = pace.active;
      shown(active ? 1 : -1);
      if (active) paint(entry);
    };
    const unwatch = pace.watch(follow);
    follow();
    view.actor.connect('destroy', () => {
      drawn.delete(entry);
      unwatch();
      if (active) shown(-1);
    });
    return view.actor;
  };
  const kind: WidgetKind = {
    id: `${manifest.id}/${options.key}`,
    name: () => state.name,
    category: () => context.name,
    sizes: [...options.sizes],
    lockScreen: false,
    ground: 'tile',
    defaults: {},
    menu: () => menuEntries(state.menu ?? [], context),
    create,
  };
  const disposable = scope.disposable(widgetCatalog.add(kind));
  return {
    update: changes => {
      state = { ...state, ...changes };
      drawn.forEach(paint);
    },
    refresh: () => drawn.forEach(paint),
    dispose: () => disposable.dispose(),
  };
}
