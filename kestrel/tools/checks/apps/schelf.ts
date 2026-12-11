import {withApp} from './lib/apps.js';
import {checkPalette, withPalette} from './lib/palette.js';

const PAGE_HEADER = {x: 300, y: 0, width: 700, height: 72};

export async function run() {
  await withPalette(palette => withApp('schelf', [], app => checkPalette(app, palette, {surface: PAGE_HEADER})));
}
