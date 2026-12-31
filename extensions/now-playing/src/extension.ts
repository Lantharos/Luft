import type { ElementLayout, Enable, Popup } from '@luft/extension-api';

import { compact, expanded, type Layout } from './element.js';
import { Following } from './following.js';
import { describePage } from './page.js';
import { Pause } from './pause.js';
import { nowPlaying } from './popup.js';
import { widget } from './widget.js';

type Granted = 'taskbar' | 'media' | 'popups';

const enable: Enable<Granted> = extension => {
  const { media, settings } = extension;
  let popup: Popup | null = null;
  let stopWatching: (() => void) | null = null;
  let stopRing: (() => void) | null = null;
  let stopWidgets: (() => void) | null = null;

  const shown = () => {
    const player = following.player;
    return !!player && !pause.hides(player);
  };
  const keepCoverRingMoving = () => {
    const wanted = settings.get<Layout>('layout') === 'cover' && !!following.player?.playing;
    if (wanted && !stopRing) stopRing = following.watch();
    else if (!wanted && stopRing) {
      stopRing();
      stopRing = null;
    }
  };
  const changed = () => {
    pause.follow(following.player);
    keepCoverRingMoving();
    element.update({ shown: shown() });
    desk.refresh();
    if (!following.player) popup?.dispose();
    else if (popup?.open) popup.update(nowPlaying(extension, following));
  };
  const following = new Following(extension, () => changed());
  const pause = new Pause(extension, () => changed());
  const hoverView = () => settings.get<boolean>('expand-on-hover') ? (layout: ElementLayout) => expanded(extension, following, layout) : undefined;

  const element = extension.taskbar.addElement({
    key: 'now-playing',
    label: extension.t('now-playing'),
    shown: shown(),
    content: layout => compact(extension, following, layout),
    expanded: hoverView(),
    onExpandedChanged: grown => {
      if (grown) stopWatching ??= following.watch();
      else {
        stopWatching?.();
        stopWatching = null;
      }
    },
    onClick: () => {
      if (popup?.open) {
        popup.dispose();
        return;
      }
      const watching = following.watch();
      popup = extension.popups.open({
        anchor: element,
        title: extension.t('now-playing'),
        width: 340,
        content: nowPlaying(extension, following),
        onClosed: () => watching(),
      });
    },
    menu: ['settings'],
  });

  const desk = extension.widgets.add({
    key: 'now-playing',
    name: extension.t('now-playing'),
    sizes: ['small', 'wide', 'large'],
    content: layout => widget(extension, following, layout),
    onShownChanged: shownOnDesk => {
      if (shownOnDesk) stopWidgets ??= following.watch();
      else {
        stopWidgets?.();
        stopWidgets = null;
      }
    },
  });

  media.onChanged(() => {
    following.sync();
    changed();
  });
  media.output.onChanged(() => {
    if (popup?.open) popup.update(nowPlaying(extension, following));
  });
  settings.onChanged(key => {
    if (key === 'expand-on-hover') element.update({ expanded: hoverView() });
    changed();
  });
  describePage(extension, following);
  pause.follow(following.player);
  following.sync();
};

export default enable;
