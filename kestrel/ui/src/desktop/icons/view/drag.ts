import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { popModal, pushModal, uiGroup } from '../../../core/main.js';
import type { DragDelegate } from '../../../shared/popups/dndTargets.js';
import type { Entry } from '../sources/entry.js';
import type { DesktopIcon } from './icon.js';
import type { DesktopLayer } from './layer.js';

const LIFTED_OPACITY = 90;
const CARRIED_OPACITY = 230;

export interface DropHost {
  receives(entry: Entry): boolean;
  repositions(): boolean;
  dropOnto(entry: Entry, files: Gio.File[], copy: boolean): void;
  moved(ids: string[], dx: number, dy: number): void;
  droppedFiles(files: Gio.File[], target: Entry | null, x: number, y: number): void;
}

interface Carried {
  ids: Set<string>;
  copy: boolean;
  lifted: DesktopIcon[];
  paths: Set<string>;
  start: [number, number];
}

interface Carrying extends Carried {
  actor: Clutter.Actor;
  offset: [number, number];
  signals: number[];
}

const copying = () => !!(global.get_pointer()[2] & Clutter.ModifierType.CONTROL_MASK);

export class DesktopDrag {
  private highlighted: DesktopIcon | null = null;
  private carrying: Carrying | null = null;
  private carried: Carried | null = null;

  constructor(private readonly layer: DesktopLayer, private readonly host: DropHost) {
    (layer.actor as Clutter.Actor & { _delegate?: DragDelegate })._delegate = {
      fileDrop: {
        takes: () => {
          this.followPointer();
          return true;
        },
        hover: over => { if (!over) this.highlight(null); },
        drop: paths => this.dropPaths(paths),
      },
    };
  }

  attach(icon: DesktopIcon): void {
    const gesture = new St.DndStartGesture();
    gesture.connect('recognize', () => this.start(icon, gesture.get_drag_triggering_event(), gesture.get_point_begin_event().get_coords()));
    icon.actor.add_action(gesture);
  }

  private start(icon: DesktopIcon, event: Clutter.Event, [x, y]: [number, number]): void {
    this.layer.dragStarted();
    if (!this.layer.selection.has(icon.entry.id)) this.layer.selection.only(icon.entry.id);
    const lifted = this.layer.selected;
    const paths = lifted.flatMap(each => each.entry.file?.get_path() ?? []);
    if (!paths.length) {
      if (this.host.repositions()) this.slide(icon, lifted, [x, y]);
      return;
    }
    const dnd = global.backend.get_dnd();
    if (!dnd.start_shell_drag(St.Clipboard.files_source(paths, false), event)) return;
    const actor = this.carry(icon, lifted);
    const [iconX, iconY] = icon.actor.get_transformed_position();
    this.carrying = {
      ids: new Set(lifted.map(each => each.entry.id)), lifted, paths: new Set(paths), copy: copying(), actor, start: [x, y], offset: [iconX - x, iconY - y],
      signals: [
        dnd.connect('dnd-position-change', (_dnd, toX: number, toY: number) => {
          actor.set_position(toX + this.carrying!.offset[0], toY + this.carrying!.offset[1]);
          this.carrying!.copy = copying();
        }),
        dnd.connect('shell-drag-end', () => this.finish()),
      ],
    };
    for (const each of lifted) each.actor.opacity = LIFTED_OPACITY;
  }

  private slide(icon: DesktopIcon, lifted: DesktopIcon[], start: [number, number]): void {
    const actor = this.carry(icon, lifted);
    const [iconX, iconY] = icon.actor.get_transformed_position();
    for (const each of lifted) each.actor.opacity = LIFTED_OPACITY;
    const catcher = new Clutter.Actor({ reactive: true });
    uiGroup.add_child(catcher);
    const grab = pushModal(catcher, { dismissShell: false });
    catcher.connect('event', (_catcher, event: Clutter.Event) => {
      const type = event.type();
      const [x, y] = event.get_coords();
      if (type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE) {
        actor.set_position(iconX + x - start[0], iconY + y - start[1]);
        return Clutter.EVENT_STOP;
      }
      const cancelled = type === Clutter.EventType.TOUCH_CANCEL || (type === Clutter.EventType.KEY_PRESS && event.get_key_symbol() === Clutter.KEY_Escape);
      if (!cancelled && type !== Clutter.EventType.BUTTON_RELEASE && type !== Clutter.EventType.TOUCH_END) return Clutter.EVENT_PROPAGATE;
      popModal(grab);
      catcher.destroy();
      actor.destroy();
      for (const each of lifted) each.actor.opacity = 255;
      if (!cancelled) this.setDown(lifted.map(each => each.entry.id), x - start[0], y - start[1]);
      return Clutter.EVENT_STOP;
    });
  }

  private carry(grabbed: DesktopIcon, lifted: DesktopIcon[]): Clutter.Actor {
    const [baseX, baseY] = grabbed.actor.get_transformed_position();
    const group = new Clutter.Actor({ x: baseX, y: baseY, opacity: CARRIED_OPACITY });
    for (const icon of lifted) {
      const [x, y] = icon.actor.get_transformed_position();
      group.add_child(new Clutter.Clone({ source: icon.actor, x: x - baseX, y: y - baseY }));
    }
    uiGroup.add_child(group);
    Shell.util_set_hidden_from_pick(group, true);
    return group;
  }

  private finish(): void {
    const carrying = this.carrying;
    if (!carrying) return;
    const dnd = global.backend.get_dnd();
    for (const id of carrying.signals) dnd.disconnect(id);
    for (const each of carrying.lifted) each.actor.opacity = 255;
    carrying.actor.destroy();
    this.highlight(null);
    this.carrying = null;
    this.carried = carrying;
  }

  private highlight(icon: DesktopIcon | null): void {
    if (this.highlighted === icon) return;
    if (this.highlighted) this.highlighted.dropping = false;
    this.highlighted = icon;
    if (icon) icon.dropping = true;
  }

  private receiverAt(x: number, y: number): DesktopIcon | null {
    const id = this.layer.idAt(x, y, this.carrying?.ids);
    const icon = id ? this.layer.icon(id)! : null;
    return icon && this.host.receives(icon.entry) ? icon : null;
  }

  private followPointer(): void {
    const [x, y] = global.get_pointer();
    this.highlight(this.receiverAt(x, y));
  }

  private dropPaths(paths: string[]): void {
    const [x, y] = global.get_pointer();
    const receiver = this.receiverAt(x, y);
    const files = paths.map(path => Gio.File.new_for_path(path));
    const carrying = this.carrying ?? this.carried;
    this.carried = null;
    this.highlight(null);
    if (!carrying || paths.some(path => !carrying.paths.has(path))) {
      this.host.droppedFiles(files, receiver?.entry ?? null, x, y);
      return;
    }
    const own = carrying.lifted.flatMap(each => each.entry.editable && each.entry.file ? [each.entry.file] : []);
    if (receiver) this.host.dropOnto(receiver.entry, own, carrying.copy);
    else if (this.host.repositions()) this.setDown([...carrying.ids], x - carrying.start[0], y - carrying.start[1]);
  }

  private setDown(ids: string[], dx: number, dy: number): void {
    this.layer.setDown(ids, dx, dy);
    this.host.moved(ids, dx, dy);
  }
}
