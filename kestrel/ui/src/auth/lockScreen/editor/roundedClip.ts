import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';

import { ROUNDED_GLSL } from '../../../shared/display/rounded.js';

const DECLARATIONS = `${ROUNDED_GLSL}
uniform vec2 clip_size; uniform float clip_radius;`;

const CODE = `
  vec2 position = cogl_tex_coord_in[0].xy * clip_size;
  cogl_color_out *= clamp(0.5 - clutter_rounded_box(position - clip_size * 0.5, clip_size * 0.5, clip_radius).x, 0.0, 1.0);
`;

export class RoundedClip extends Clutter.ShaderEffect {
  static {
    GObject.registerClass(this);
  }

  vfunc_paint_target(node: Clutter.PaintNode, paintContext: Clutter.PaintContext): void {
    this.get_pipeline()!.set_layer_filters(0, Cogl.PipelineFilter.LINEAR_MIPMAP_LINEAR, Cogl.PipelineFilter.LINEAR);
    super.vfunc_paint_target(node, paintContext);
  }

  vfunc_get_static_snippet(): Cogl.Snippet {
    return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, DECLARATIONS, CODE);
  }

  shape(width: number, height: number, radius: number): void {
    this.set_uniform_float('clip_size', 2, [width, height]);
    this.set_uniform_float('clip_radius', 1, [radius]);
  }
}
