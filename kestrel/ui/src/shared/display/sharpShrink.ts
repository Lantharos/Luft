import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';

/** Draws an actor at its own size and shrinks the result smoothly, for text and lines that would turn jagged when scaled down. */
export class SharpShrink extends Clutter.OffscreenEffect {
  static {
    GObject.registerClass(this);
  }

  vfunc_paint_target(node: Clutter.PaintNode, paintContext: Clutter.PaintContext): void {
    this.get_pipeline()!.set_layer_filters(0, Cogl.PipelineFilter.LINEAR_MIPMAP_LINEAR, Cogl.PipelineFilter.LINEAR);
    super.vfunc_paint_target(node, paintContext);
  }
}
