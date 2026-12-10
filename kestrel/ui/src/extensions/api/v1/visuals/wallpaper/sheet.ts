import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';

import type { Monitor } from '../../../../../desktop/panel/panel.js';
import type { Rect } from '../../types.js';

const OUTLINES = `${Clutter.rounded_corner_glsl()}
float outline_distance(vec2 point, vec4 rect, vec4 radii) {
  vec2 half_size = rect.zw * 0.5;
  vec2 offset = point - rect.xy - half_size;
  float radius = offset.y < 0.0 ? (offset.x < 0.0 ? radii.x : radii.y) : (offset.x < 0.0 ? radii.w : radii.z);
  return clutter_rounded_box(offset, half_size, radius).x;
}

float outline_corner_reach(vec4 rect, float radius) {
  return clutter_rounded_corner_reach(radius, rect.zw * 0.5);
}

float outline_corner_inset(vec4 rect, float radius, float depth) {
  return clutter_rounded_corner_inset(radius, rect.zw * 0.5, depth);
}
`;

export function layerSnippet(declarations: string, shader: string): Cogl.Snippet {
  const snippet = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, `uniform vec2 layer_size;\nuniform vec4 layer_area;\n${OUTLINES}${declarations}\n`, null);
  snippet.set_replace(`vec2 layer_position = layer_area.xy + cogl_tex_coord_in[0].xy * layer_area.zw;
vec4 layer_color = vec4(0.0);
{
${shader}
}
cogl_color_out = layer_color;
`);
  return snippet;
}

const SheetActor = GObject.registerClass(class ExtensionLayerSheet extends Clutter.Actor {
  private readonly pipeline: Cogl.Pipeline;
  private readonly locations = new Map<string, number>();

  constructor(snippet: Cogl.Snippet) {
    super({ reactive: false });
    const context = global.stage.context.get_backend().get_cogl_context();
    this.pipeline = Cogl.Pipeline.new(context);
    this.pipeline.set_layer_texture(0, Cogl.Texture2D.new_with_size(context, 1, 1));
    this.pipeline.add_snippet(snippet);
  }

  picture(name: string, unit: number, texture: Cogl.Texture): void {
    this.pipeline.set_layer_texture(unit, texture);
    this.pipeline.set_uniform_1i(this.location(name), unit);
  }

  private location(name: string): number {
    let location = this.locations.get(name);
    if (location === undefined) this.locations.set(name, location = this.pipeline.get_uniform_location(name));
    return location;
  }

  uniform(name: string, components: number, values: readonly number[]): void {
    const location = this.location(name);
    if (components === 1 && values.length === 1) this.pipeline.set_uniform_1f(location, values[0]);
    else this.pipeline.set_uniform_float(location, components, values.length / components, [...values]);
  }

  vfunc_paint_node(root: Clutter.PaintNode): void {
    const node = Clutter.PipelineNode.new(this.pipeline);
    root.add_child(node);
    node.add_rectangle(Clutter.ActorBox.new(0, 0, this.width, this.height));
  }
});

export class Sheet {
  readonly actor: InstanceType<typeof SheetActor>;
  destroyed = false;

  constructor(readonly monitor: Monitor, readonly primary: boolean, readonly part: number, area: Rect, snippet: Cogl.Snippet, name: string) {
    this.actor = new SheetActor(snippet);
    this.actor.name = name;
    this.actor.connect('destroy', () => (this.destroyed = true));
    this.actor.uniform('layer_size', 2, [monitor.width, monitor.height]);
    this.cover(area);
  }

  cover(area: Rect): void {
    this.actor.set_position(this.monitor.x + area.x, this.monitor.y + area.y);
    this.actor.set_size(area.width, area.height);
    this.actor.uniform('layer_area', 4, [area.x, area.y, area.width, area.height]);
  }

  destroy(): void {
    if (!this.destroyed) this.actor.destroy();
  }
}
