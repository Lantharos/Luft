import Clutter from 'gi://Clutter';
import St from 'gi://St';

const HOLD = 5000;
const CORNER = 48;

const scaleFactor = () => St.ThemeContext.get_for_stage(global.stage).scale_factor;

/** The top corner of the main screen on the side text starts from. */
function inCorner(x: number, y: number): boolean {
  const screen = global.display.get_monitor_geometry(global.display.get_primary_monitor());
  const size = CORNER * scaleFactor();
  const rtl = Clutter.get_default_text_direction() === Clutter.TextDirection.RTL;
  const left = rtl ? screen.x + screen.width - size : screen.x;
  return x >= left && x < left + size && y >= screen.y && y < screen.y + size;
}

/**
 * Calls `held` when a finger rests still in the corner for five seconds. Touches keep reaching
 * the app below until then, so a tap or a swipe there works as usual.
 */
export function cornerHold(held: () => void): () => void {
  const gesture = new Clutter.LongPressGesture({ name: 'Kestrel corner hold', long_press_duration_ms: HOLD });
  gesture.connect('should-handle-sequence', (_gesture, event: Clutter.Event) => {
    if (event.type() !== Clutter.EventType.TOUCH_BEGIN || !inCorner(...event.get_coords())) return false;
    gesture.cancel_threshold = St.Settings.get().drag_threshold * scaleFactor();
    return true;
  });
  gesture.connect('notify::state', () => {
    if (gesture.state === Clutter.GestureState.RECOGNIZING) held();
  });
  global.stage.add_action_full(gesture.name, Clutter.EventPhase.CAPTURE, gesture);
  return () => global.stage.remove_action(gesture);
}
