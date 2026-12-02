import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {Main, Pace, renderWidget, weatherSource, widgetCatalog} from 'resource:///com/lantharos/kestrel/kestrel.js';
import type {WidgetKind} from '../../../ui/src/desktop/widgets/index.js';

import {descendants} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {sampleWeather} from './lib/widgets.js';

const {require} = checks('widgets at every size');
const SHRINK = 0.6;
const PAGES = 2;

interface Shown {
  name: string;
  actor: Clutter.Actor;
}

function gallery(kinds: readonly WidgetKind[], pace: Pace) {
  const sheet = new St.Widget({
    style: 'background-color: #1d2024; padding: 24px;',
    layout_manager: new Clutter.FlowLayout({column_spacing: 16, row_spacing: 16}),
    width: global.stage.width, height: global.stage.height,
  });
  const shown: Shown[] = [];
  for (const kind of kinds) {
    for (const size of kind.sizes) {
      const rendered = renderWidget(kind, {size, material: 'glass', options: {}, pace});
      const holder = new St.Widget({width: rendered.actor.width * SHRINK, height: rendered.actor.height * SHRINK});
      rendered.actor.set_scale(SHRINK, SHRINK);
      holder.add_child(rendered.actor);
      sheet.add_child(holder);
      shown.push({name: `${kind.name()} (${size})`, actor: rendered.actor});
    }
  }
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
  const kinds = widgetCatalog.all;
  const perPage = Math.ceil(kinds.length / PAGES);
  try {
    for (let page = 0; page < PAGES; page++) {
      const {sheet, shown} = gallery(kinds.slice(page * perPage, (page + 1) * perPage), pace);
      Main.layoutManager.uiGroup.add_child(sheet);
      try {
        await settled();
        await capture(`widgets-sizes-${page + 1}`);
        const cut = shown.flatMap(({name, actor}) => cutOff(actor).map(text => `${name}: “${text}”`));
        require(!cut.length, `every widget shows all of its text at every size${cut.length ? `, but cuts off ${cut.join('; ')}` : ''}`);
      } finally {
        sheet.destroy();
      }
    }
  } finally {
    pace.set(false, false);
    weatherSource().pin(undefined);
  }
}
