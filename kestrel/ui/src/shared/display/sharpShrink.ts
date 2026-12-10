import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Mtk from 'gi://Mtk';

function paintedWhole(actor: Clutter.Actor, paintContext: Clutter.PaintContext): boolean {
  const clip = paintContext.get_redraw_clip();
  const [painted, box] = actor.get_paint_box();
  if (!clip || !painted) return true;
  const stage = global.stage;
  const x = Math.max(0, Math.ceil(box.x1));
  const y = Math.max(0, Math.ceil(box.y1));
  const width = Math.min(stage.width, Math.floor(box.x2)) - x;
  const height = Math.min(stage.height, Math.floor(box.y2)) - y;
  return width <= 0 || height <= 0 || clip.contains_rectangle(new Mtk.Rectangle({ x, y, width, height })) === Mtk.RegionOverlap.IN;
}

/**
 * Draws an actor at its own size and shrinks the result smoothly, for text and lines that would turn jagged when scaled
 * down. What's drawn is kept between frames, so a redraw of only part of the actor is followed by one of all of it.
 */
export class SharpShrink extends Clutter.OffscreenEffect {
  static {
    GObject.registerClass(this);
  }

  private completing = 0;

  vfunc_paint(node: Clutter.PaintNode, paintContext: Clutter.PaintContext, flags: Clutter.EffectPaintFlags): void {
    if (flags & Clutter.EffectPaintFlags.ACTOR_DIRTY && !this.completing && !paintedWhole(this.get_actor()!, paintContext)) {
      this.completing = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
        this.completing = 0;
        this.get_actor()?.queue_redraw();
        return GLib.SOURCE_REMOVE;
      });
    }
    super.vfunc_paint(node, paintContext, flags);
  }

  vfunc_paint_target(node: Clutter.PaintNode, paintContext: Clutter.PaintContext): void {
    this.get_pipeline()!.set_layer_filters(0, Cogl.PipelineFilter.LINEAR_MIPMAP_LINEAR, Cogl.PipelineFilter.LINEAR);
    super.vfunc_paint_target(node, paintContext);
  }
}
