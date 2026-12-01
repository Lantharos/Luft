import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';

import * as DND from '../../../shared/popups/dnd.js';
import type { Entry } from '../sources/entry.js';
import type { DesktopIcon } from './icon.js';
import type { DesktopLayer } from './layer.js';

const LIFTED_OPACITY = 90;
const CARRIED_OPACITY = 230;

export interface CarriedFiles {
  desktopFiles: Gio.File[];
}

export interface DropHost {
  receives(entry: Entry): boolean;
  repositions(): boolean;
  dropOnto(entry: Entry, files: Gio.File[], copy: boolean): void;
  moved(ids: string[], dx: number, dy: number): void;
  droppedFiles(files: Gio.File[], target: Entry | null, x: number, y: number): void;
}

type Delegated = Clutter.Actor & { _delegate?: DND.DragDelegate & Partial<CarriedFiles> & { ids?: string[] } };

export const carriesFiles = (source: unknown): source is CarriedFiles =>
  !!source && Array.isArray((source as Partial<CarriedFiles>).desktopFiles);

const copying = () => !!((Clutter.get_current_event()?.get_state() ?? global.get_pointer()[2]) & Clutter.ModifierType.CONTROL_MASK);

export class DesktopDrag {
  private highlighted: DesktopIcon | null = null;
  private lifted: DesktopIcon[] = [];
  private carried: Set<string> = new Set();
  private origin: [number, number] = [0, 0];

  constructor(private readonly layer: DesktopLayer, private readonly host: DropHost) {
    const actor = layer.actor as Delegated;
    actor._delegate = {
      handleDragOver: (source, _dragActor, x, y) => this.over(source, x, y),
      acceptDrop: (source, dragActor, x, y) => this.drop(source, dragActor, x, y),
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
    const actor = icon.actor as Delegated;
    const delegate: NonNullable<Delegated['_delegate']> = {
      desktopFiles: [],
      getDragActor: () => this.carry(icon),
      getDragActorSource: () => icon.actor,
    };
    actor._delegate = delegate;
    const draggable = DND.makeDraggable(icon.actor, { dragActorOpacity: CARRIED_OPACITY });
    draggable.connect('drag-begin', () => {
      this.layer.dragStarted();
      if (!this.layer.selection.has(icon.entry.id)) this.layer.selection.only(icon.entry.id);
      this.lifted = this.layer.selected;
      this.carried = new Set(this.lifted.map(lifted => lifted.entry.id));
      delegate.desktopFiles = this.lifted.flatMap(lifted => lifted.entry.editable && lifted.entry.file ? [lifted.entry.file] : []);
      for (const lifted of this.lifted) lifted.actor.opacity = LIFTED_OPACITY;
    });
    draggable.connect('drag-end', () => {
      for (const lifted of this.lifted) lifted.actor.opacity = 255;
      this.lifted = [];
      this.carried = new Set();
      this.highlight(null);
    });
  }

  private carry(grabbed: DesktopIcon): Clutter.Actor {
    const group = new Clutter.Actor();
    const [baseX, baseY] = grabbed.actor.get_transformed_position();
    const lifted = this.layer.selection.has(grabbed.entry.id) ? this.layer.selected : [grabbed];
    for (const icon of lifted) {
      const [x, y] = icon.actor.get_transformed_position();
      group.add_child(new Clutter.Clone({ source: icon.actor, x: x - baseX, y: y - baseY }));
    }
    this.origin = [baseX, baseY];
    group.set_position(baseX, baseY);
    return group;
  }

  private highlight(icon: DesktopIcon | null): void {
    if (this.highlighted === icon) return;
    if (this.highlighted) this.highlighted.dropping = false;
    this.highlighted = icon;
    if (icon) icon.dropping = true;
  }

  private receiverAt(x: number, y: number): DesktopIcon | null {
    const id = this.layer.idAt(x, y, this.carried);
    const icon = id ? this.layer.icon(id)! : null;
    return icon && this.host.receives(icon.entry) ? icon : null;
  }

  private over(source: unknown, x: number, y: number): DND.DragMotionResult {
    if (!carriesFiles(source)) return DND.DragMotionResult.CONTINUE;
    const receiver = this.receiverAt(x, y);
    this.highlight(receiver);
    if (receiver) return copying() ? DND.DragMotionResult.COPY_DROP : DND.DragMotionResult.MOVE_DROP;
    return this.carried.size && this.host.repositions() ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.CONTINUE;
  }

  private drop(source: unknown, dragActor: Clutter.Actor, x: number, y: number): boolean {
    if (!carriesFiles(source)) return false;
    const receiver = this.receiverAt(x, y);
    this.highlight(null);
    if (receiver) {
      this.host.dropOnto(receiver.entry, source.desktopFiles, copying());
      return true;
    }
    if (!this.carried.size || !this.host.repositions()) return false;
    const [toX, toY] = dragActor.get_transformed_position();
    this.host.moved([...this.carried], toX - this.origin[0], toY - this.origin[1]);
    return true;
  }

  private followPointer(): void {
    const [x, y] = global.get_pointer();
    this.highlight(this.receiverAt(x, y));
  }

  private dropPaths(paths: string[]): void {
    const [x, y] = global.get_pointer();
    const receiver = this.receiverAt(x, y);
    this.highlight(null);
    this.host.droppedFiles(paths.map(path => Gio.File.new_for_path(path)), receiver?.entry ?? null, x, y);
  }
}
