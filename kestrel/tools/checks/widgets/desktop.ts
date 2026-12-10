import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {icons} from '../icons/lib/desktop.js';
import {checks} from '../lib/check.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {DESK, layer, place, shownWidgets, withWidgets} from './lib/widgets.js';

const {require, eventually} = checks('widgets on the desktop');
const IDLE_MS = 3000;

const overlaps = (a: {x: number; y: number; width: number; height: number}, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function checkPlaces() {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  const widgets = shownWidgets().map(widget => ({x: widget.x, y: widget.y, width: widget.width, height: widget.height}));
  require(widgets.every(rect => rect.x >= area.x && rect.y >= area.y && rect.x + rect.width <= area.x + area.width && rect.y + rect.height <= area.y + area.height),
    'every widget stays inside the work area');
  require(widgets.every((rect, index) => widgets.slice(index + 1).every(other => !overlaps(rect, other))), 'widgets never cover each other');
  require(icons().every(icon => widgets.every(rect => !overlaps(icon, rect))), 'desktop icons keep clear of widgets');
}

function paintsWhileIdle(): Promise<number> {
  return new Promise(resolve => {
    let painted = 0;
    const id = global.stage.connect('after-paint', () => painted++);
    setTimeout(() => {
      global.stage.disconnect(id);
      resolve(painted);
    }, IDLE_MS);
  });
}

export async function run() {
  await settled();
  const bare = await paintsWhileIdle();
  await withWidgets(DESK, async () => {
    await settled();
    checkPlaces();
    await capture('widgets-desktop');
    const idle = await paintsWhileIdle();
    require(idle <= bare + 1, `widgets paint nothing while the desktop is idle (${idle} frames with them, ${bare} without)`);
    place(DESK.map((widget, index) => ({...widget, material: index % 2 ? 'plain' : 'glass'})));
    await eventually(() => shownWidgets().filter(widget => widget.has_style_class_name('kestrel-widget-plain')).length === DESK.filter((widget, index) => index % 2).length,
      'each widget keeps its own material');
    await settled();
    await capture('widgets-desktop-plain');
  });
  await eventually(() => !shownWidgets().length, 'widgets leave the desktop when they are removed');
  require(!!layer(), 'the widget layer stays ready for new widgets');
}
