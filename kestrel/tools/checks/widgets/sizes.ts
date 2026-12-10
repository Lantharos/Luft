import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {Main, Pace, pinTraffic, renderWidget, weatherSource, widgetCatalog} from 'resource:///com/lantharos/kestrel/kestrel.js';
import type {WidgetKind} from '../../../ui/src/desktop/widgets/index.js';

import {descendants} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {repository} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {sampleTraffic, sampleWeather} from './lib/widgets.js';

const {require} = checks('widgets at every size');
const SHRINK = 0.6;
const PHOTOS = {source: 'folder', folder: repository('os', 'image', 'files', 'usr', 'share', 'backgrounds', 'luft', 'Landscapes')};
const OPTIONS: Record<string, Record<string, unknown>> = {
  'photo': PHOTOS,
  'photo-stack': PHOTOS,
  'countdown': {title: 'Holidays', target: {title: '', date: Date.now() + 38.4 * 86_400_000}},
};

function gallery(kind: WidgetKind, pace: Pace) {
  const sheet = new St.Widget({
    style: 'background-color: #1d2024; padding: 24px;',
    layout_manager: new Clutter.FlowLayout({column_spacing: 16, row_spacing: 16}),
    width: global.stage.width, height: global.stage.height,
  });
  const shown = kind.sizes.map(size => {
    const rendered = renderWidget(kind, {size, material: 'glass', options: OPTIONS[kind.id] ?? {}, pace});
    const holder = new St.Widget({width: rendered.actor.width * SHRINK, height: rendered.actor.height * SHRINK});
    rendered.actor.set_scale(SHRINK, SHRINK);
    holder.add_child(rendered.actor);
    sheet.add_child(holder);
    return {name: `${kind.name()} (${size})`, actor: rendered.actor, loaded: rendered.loaded};
  });
  return {sheet, shown};
}

const cutOff = (actor: Clutter.Actor) => descendants(actor)
  .filter((child): child is St.Label => child instanceof St.Label && child.mapped && !!child.text)
  .filter(text => text.clutter_text.get_layout().is_ellipsized())
  .map(text => text.text);

export async function run() {
  const pace = new Pace();
  pace.set(true, false);
  weatherSource().pin(sampleWeather());
  pinTraffic(sampleTraffic());
  try {
    for (const kind of widgetCatalog.all) {
      const {sheet, shown} = gallery(kind, pace);
      Main.layoutManager.uiGroup.add_child(sheet);
      try {
        await Promise.all(shown.map(widget => widget.loaded));
        await settled();
        await capture(`widgets-sizes-${kind.id.replaceAll('/', '-')}`);
        const cut = shown.flatMap(({name, actor}) => cutOff(actor).map(text => `${name}: “${text}”`));
        require(!cut.length, `${kind.name()} shows all of its text at every size${cut.length ? `, but cuts off ${cut.join('; ')}` : ''}`);
      } finally {
        sheet.destroy();
      }
    }
  } finally {
    pace.set(false, false);
    weatherSource().pin(undefined);
    pinTraffic(undefined);
  }
}
