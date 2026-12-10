import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';

import { ROUNDED_GLSL } from '../../../shared/display/rounded.js';

const DECLARATIONS = `${ROUNDED_GLSL}
uniform vec2 mask_size; uniform vec2 hole_origin; uniform vec2 hole_size; uniform float hole_radius;`;

const CODE = `
  vec2 position = cogl_tex_coord_in[0].xy * mask_size;
  cogl_color_out *= clamp(0.5 + clutter_rounded_box(position - hole_origin - hole_size * 0.5, hole_size * 0.5, hole_radius).x, 0.0, 1.0);
`;

/** Cuts a rounded hole out of the actor it's on, so whatever is under the hole shows through. */
export class HoleMask extends Clutter.ShaderEffect {
  static {
    GObject.registerClass(this);
  }

  vfunc_get_static_snippet(): Cogl.Snippet {
    return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, DECLARATIONS, CODE);
  }

  cut(width: number, height: number, hole: { x: number; y: number; width: number; height: number }, radius: number): void {
    this.set_uniform_float('mask_size', 2, [width, height]);
    this.set_uniform_float('hole_origin', 2, [hole.x, hole.y]);
    this.set_uniform_float('hole_size', 2, [hole.width, hole.height]);
    this.set_uniform_float('hole_radius', 1, [radius]);
  }
}
