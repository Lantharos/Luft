import type { Enable } from '@luft/extension-api';

import { describePage } from './page.js';
import { answerPeers } from './peers.js';
import { Soundscapes, type Granted } from './soundscapes.js';
import { addTile } from './tile.js';
import { widget } from './widget.js';

const enable: Enable<Granted> = extension => {
  const soundscapes = new Soundscapes(extension);
  addTile(soundscapes);
  const desk = extension.widgets.add({
    key: 'soundscapes',
    name: extension.t('soundscapes'),
    sizes: ['small', 'wide'],
    content: layout => widget(soundscapes, layout),
  });
  soundscapes.onChanged(() => desk.refresh());
  describePage(soundscapes);
  answerPeers(soundscapes);
};

export default enable;
