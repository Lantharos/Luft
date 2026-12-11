import { PopupFrame } from '../../../extensions/api/v1/ui/popups/frame.js';
import { atPosition, besideTaskbar, type Placement } from '../../../extensions/api/v1/ui/popups/placement.js';
import { heldBack } from '../../../extensions/api/v1/ui/notifications/notifications.js';
import type { Point, View } from '../../../extensions/api/v1/types.js';
import type { ExtensionHost } from '../../../extensions/host.js';
import { playSound } from '../../sound/sounds/sounds.js';

export type { Point, View };

export interface Popup {
  readonly open: boolean;
  update(content: View): void;
  dispose(): void;
}

export interface PopupOptions {
  anchor: 'top-right' | 'center' | Point;
  kind: 'panel' | 'window';
  title: string;
  width: number;
  content: View;
  chime?: boolean;
  onClosed?(): void;
}

const CONTROLS = { folders: [], extensionPath: '', act: (run: () => void) => run() };

function placement(host: ExtensionHost, anchor: PopupOptions['anchor']): Placement {
  const [pointerX, pointerY] = global.get_pointer();
  const pointerMonitor = host.monitorAt(pointerX, pointerY) ?? host.monitors()[host.primaryIndex()];
  if (typeof anchor === 'string') return atPosition(host, pointerMonitor, anchor);
  return besideTaskbar(host, host.monitorAt(anchor.x, anchor.y) ?? pointerMonitor, { ...anchor, width: 0, height: 0 });
}

export function openPopup(host: ExtensionHost, options: PopupOptions): Popup {
  let open = true;
  const frame = new PopupFrame(host, CONTROLS, options.content, {
    kind: options.kind,
    title: options.title,
    width: options.width,
    placement: placement(host, options.anchor),
    closed: () => {
      open = false;
      options.onClosed?.();
    },
  });
  frame.open();
  if (options.chime && !heldBack()) playSound('notification');
  return {
    get open() {
      return open;
    },
    update: content => {
      if (open) frame.update(content);
    },
    dispose: () => frame.close(),
  };
}
