import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';

import {existing} from '../lib/actors.js';
import {centerOf, click} from '../lib/input/input.js';
import {gjs, stop, waitForWindow} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {beside, cancel, closeSheet, deselect, drawnSharp, eventually, inPopover, inSheet, open, openMore, popover, require} from './lib/editor.js';

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const glass = new Gio.Settings({schema_id: 'com.lantharos.kestrel.glass'});
const glassKeys = ['taskbar', 'surfaces', 'windows', 'see-through', 'blurs'];
const remembered = () => [...glassKeys.map(key => glass.get_string(key)), shell.get_string('gust-look'), shell.get_string('taskbar-look'), shell.get_boolean('taskbar-badges'), shell.get_boolean('gust-pin-new-apps'), shell.get_string('search-web-engine')].join();


const EDGE = 24;

function centredOn(target: Clutter.Actor): boolean {
  const [x] = target.get_transformed_position();
  const [width] = target.get_transformed_size();
  const [left] = popover()!.get_transformed_position();
  const [across] = popover()!.get_transformed_size();
  const atEdge = left <= EDGE || left + across >= global.stage.width - EDGE;
  return atEdge || Math.abs(left + across / 2 - (x + width / 2)) <= 2;
}

async function eachIsland() {
  click(inPopover('Bar')!);
  await eventually(() => shell.get_string('taskbar-style') === 'bar', 'the taskbar can be one bar');
  await settled();
  const islands = existing('kestrel-panel').get_children().filter(child => child.name?.startsWith('kestrel-island-') && child.visible);
  require(islands.length > 1, 'the taskbar has several islands to pick');
  for (const island of islands) {
    const [x, y] = island.get_transformed_position();
    click([x + 3, y + island.get_transformed_size()[1] / 2]);
    await eventually(() => inPopover('Solid') && centredOn(island), `the taskbar's popover opens centred on ${island.name}, the island clicked`);
    await eventually(() => drawnSharp(popover()!), 'popovers draw at full size on whole pixels');
  }
  const [first] = islands;
  const [x, y] = first.get_transformed_position();
  const [width, height] = first.get_transformed_size();
  click([x + width + 12, y + height / 2]);
  await settled();
  require(centredOn(first), "clicking the bar beside an island opens the popover centred on that island");
}
async function windowGlass() {
  const window = existing('kestrel-customise-window');
  click(centerOf(window));
  await eventually(() => inPopover('Rina'), 'picking the app offers the glass windows are made of');
  await settled();
  require(beside(window), "the window's popover opens beside the window");
  click(inPopover('Maris')!);
  await eventually(() => glass.get_string('windows') === 'maris', 'Maris makes windows of Maris glass');
  require(!inPopover('Frost')?.mapped, 'frost is only offered for Rina');
  click(inPopover('Rina')!);
  await eventually(() => glass.get_string('windows') === 'rina' && inPopover('Frost')?.mapped, 'Rina offers how frosted it is');
  await settled();
  await capture('customise-glass-window');
  await openMore('More… opens the rarer glass choices', 'customise-glass-more');
  const before = glass.get_string('blurs');
  click(inSheet('Blur only the wallpaper')!);
  await eventually(() => glass.get_string('blurs') !== before, 'glass can blur everything behind it or only the wallpaper');
  await closeSheet();
}

async function taskbarMore() {
  click(existing('kestrel-taskbar-clock'));
  await deselect();
  const panel = existing('kestrel-panel');
  const [x, y] = panel.get_transformed_position();
  click([x + 4, y + panel.get_transformed_size()[1] / 2]);
  await eventually(() => inPopover('Solid'), 'picking the taskbar offers where it sits and how it looks');
  await settled();
  require(beside(panel), "the taskbar's popover opens beside the taskbar");
  await eachIsland();
  await capture('customise-taskbar');
  click(inPopover('Glass')!);
  await eventually(() => shell.get_string('taskbar-look') === 'glass', 'the taskbar can be made of glass');
  await settled();
  await openMore("More… opens the taskbar's rarer options", 'customise-taskbar-more');
  click(inSheet('Niko')!);
  await eventually(() => glass.get_string('taskbar') === 'niko', 'the taskbar takes the glass picked');
  const badges = shell.get_boolean('taskbar-badges');
  click(inSheet('Badges on app icons')!);
  await eventually(() => shell.get_boolean('taskbar-badges') !== badges, 'badges can be turned off');
  click(inSheet('Always')!);
  await eventually(() => shell.get_string('taskbar-auto-hide') === 'always', 'the taskbar can hide itself');
  click(inSheet('Never')!);
  await eventually(() => shell.get_string('taskbar-auto-hide') === 'never', 'or stay');
  await closeSheet();
}

async function gust() {
  const button = existing('kestrel-taskbar-gust');
  click(centerOf(button));
  await eventually(() => inPopover('Every app in the middle'), "picking Gust's button offers how Gust looks");
  click(inPopover('Every app in the middle')!);
  await eventually(() => shell.get_string('gust-look') === 'palette', 'Gust can open in the middle');
  click(inPopover('Luca')!);
  await eventually(() => glass.get_string('surfaces') === 'luca', "and Gust's glass changes with it");
  await settled();
  await capture('customise-gust');
  await openMore("Gust's More… opens a sheet", 'customise-gust-more');
  const pinNew = shell.get_boolean('gust-pin-new-apps');
  click(inSheet('Pin new apps')!);
  await eventually(() => shell.get_boolean('gust-pin-new-apps') !== pinNew, 'new apps can be left unpinned');
  click(inSheet('Kagi')!);
  await eventually(() => shell.get_string('search-web-engine') === 'kagi', 'which chooses where Gust searches the web');
  await closeSheet();
  await deselect();
}

export async function run() {
  const before = remembered();
  const app = gjs('clients/windows/window.js');
  await waitForWindow('Kestrel window check');
  try {
    await open();
    await windowGlass();
    await taskbarMore();
    await gust();
    await cancel();
    require(remembered() === before, 'Cancel puts the glass, Gust and the taskbar back as they were');
  } finally {
    await stop(app);
  }
}
