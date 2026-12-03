import Clutter from 'gi://Clutter';
import St from 'gi://St';

const TAP_MS = 350;

interface Touch {
  x: number;
  y: number;
  time: number;
}

interface Touches {
  down: Map<number, Touch>;
  most: number;
  began: number;
  moved: boolean;
}

function forgetStale(touches: Touches, time: number): void {
  for (const [slot, touch] of touches.down)
    if (time - touch.time > TAP_MS) touches.down.delete(slot);
}

/** Calls `tapped` where two fingers touched down and lifted together without moving, the touchscreen's right-click. */
export function twoFingerTap(actor: Clutter.Actor, tapped: (x: number, y: number) => void): void {
  const touches: Touches = { down: new Map(), most: 0, began: 0, moved: false };
  actor.connect('touch-event', (_actor, event: Clutter.Event) => {
    const type = event.type();
    const slot = event.get_event_sequence()!.get_slot();
    const [x, y] = event.get_coords();
    const time = event.get_time();
    if (type === Clutter.EventType.TOUCH_BEGIN) {
      forgetStale(touches, time);
      if (!touches.down.size) Object.assign(touches, { most: 0, began: time, moved: false });
      touches.down.set(slot, { x, y, time });
      touches.most = Math.max(touches.most, touches.down.size);
    } else if (type === Clutter.EventType.TOUCH_UPDATE) {
      const from = touches.down.get(slot) ?? { x, y };
      const threshold = St.Settings.get().drag_threshold * St.ThemeContext.get_for_stage(global.stage).scale_factor;
      if (Math.hypot(x - from.x, y - from.y) > threshold) touches.moved = true;
    } else {
      const lifted = touches.down.get(slot);
      touches.down.delete(slot);
      const tap = type === Clutter.EventType.TOUCH_END && !touches.down.size && touches.most === 2 && !touches.moved && time - touches.began <= TAP_MS;
      if (tap && lifted) tapped(lifted.x, lifted.y);
    }
    return Clutter.EVENT_PROPAGATE;
  });
}
