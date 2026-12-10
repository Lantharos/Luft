import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gly from 'gi://Gly';
import St from 'gi://St';
import { cornerRadius } from '../../appearance/glass/kestrelGlass.js';
import { ROUNDED_GLSL } from './rounded.js';

Gio._promisify(Gly.Loader.prototype, 'load_async');
Gio._promisify(Gly.Image.prototype, 'next_frame_async');

const PIXEL_LIMIT = 40_000_000;

const ROUNDED_CORNERS = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, `${ROUNDED_GLSL}
uniform vec2 thumbnail_size; uniform float corner_radius; uniform vec4 crop;`, `
  vec2 position = (cogl_tex_coord_in[0].xy - crop.xy) / crop.zw * thumbnail_size;
  cogl_color_out *= clamp(0.5 - clutter_rounded_box(position - thumbnail_size * 0.5, thumbnail_size * 0.5, corner_radius).x, 0.0, 1.0);
`);

export interface ThumbnailBounds {
  width: number;
  height: number;
  radius: number;
  /** Fills the bounds, cutting off what sticks out, instead of fitting inside them. */
  cover?: boolean;
}

export interface Thumbnail {
  content: Clutter.Content;
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
}

function displayScale(): number {
  const { display } = global;
  return Math.max(...Array.from({ length: display.get_n_monitors() }, (_, monitor) => display.get_monitor_scale(monitor)));
}

function fit(width: number, height: number, bounds: ThumbnailBounds): [number, number] {
  if (bounds.cover) return [bounds.width, bounds.height];
  const scale = Math.min(1, bounds.width / width, bounds.height / height);
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function cropOf(width: number, height: number, bounds: ThumbnailBounds): [number, number, number, number] {
  if (!bounds.cover) return [0, 0, 1, 1];
  const scale = Math.max(bounds.width / width, bounds.height / height);
  const [shownWidth, shownHeight] = [bounds.width / scale / width, bounds.height / scale / height];
  return [(1 - shownWidth) / 2, (1 - shownHeight) / 2, shownWidth, shownHeight];
}

async function decode(source: Gio.File | GLib.Bytes): Promise<Gly.Frame | null> {
  const loader = source instanceof GLib.Bytes ? Gly.Loader.new_for_bytes(source) : Gly.Loader.new(source);
  loader.set_accepted_memory_formats(Gly.MemoryFormatSelection.R8G8B8A8_PREMULTIPLIED);
  const image = await loader.load_async(null);
  if (image.get_width() * image.get_height() > PIXEL_LIMIT) return null;
  return image.next_frame_async(null);
}

function render(frame: Gly.Frame, bounds: ThumbnailBounds): Thumbnail {
  const context = global.stage.context.get_backend().get_cogl_context();
  const source = new St.ImageContent();
  source.set_bytes(context, frame.get_buf_bytes(), Cogl.PixelFormat.RGBA_8888_PRE, frame.get_width(), frame.get_height(), frame.get_stride());
  const thumbnail = thumbnailOf(source.get_texture()!, bounds);
  source.get_texture()!.run_dispose();
  return thumbnail;
}

export function thumbnailOf(texture: Cogl.Texture, bounds: ThumbnailBounds): Thumbnail {
  const context = global.stage.context.get_backend().get_cogl_context();
  const [imageWidth, imageHeight] = [texture.get_width(), texture.get_height()];
  const [width, height] = fit(imageWidth, imageHeight, bounds);
  const scale = displayScale();
  const [pixelWidth, pixelHeight] = [Math.ceil(width * scale), Math.ceil(height * scale)];
  const target = Cogl.Texture2D.new_with_size(context, pixelWidth, pixelHeight);
  const framebuffer = Cogl.Offscreen.new_with_texture(target);
  framebuffer.allocate();
  framebuffer.orthographic(0, 0, pixelWidth, pixelHeight, -1, 1);
  framebuffer.clear4f(Cogl.BufferBit.COLOR, 0, 0, 0, 0);

  const pipeline = Cogl.Pipeline.new(context);
  pipeline.set_layer_texture(0, texture);
  pipeline.set_layer_filters(0, Cogl.PipelineFilter.LINEAR_MIPMAP_LINEAR, Cogl.PipelineFilter.LINEAR);
  pipeline.set_blend('RGBA = ADD (SRC_COLOR, 0)');
  pipeline.add_snippet(ROUNDED_CORNERS);
  pipeline.set_uniform_float(pipeline.get_uniform_location('thumbnail_size'), 2, 1, [pixelWidth, pixelHeight]);
  pipeline.set_uniform_1f(pipeline.get_uniform_location('corner_radius'), Math.min(cornerRadius(bounds.radius) * scale, pixelWidth / 2, pixelHeight / 2));
  const crop = cropOf(imageWidth, imageHeight, bounds);
  pipeline.set_uniform_float(pipeline.get_uniform_location('crop'), 4, 1, crop);
  framebuffer.draw_textured_rectangle(pipeline, 0, 0, pixelWidth, pixelHeight, crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]);
  framebuffer.flush();

  return { content: Clutter.TextureContent.new_from_texture(target, null), width, height, imageWidth, imageHeight };
}

export async function createThumbnail(source: Gio.File | GLib.Bytes, bounds: ThumbnailBounds): Promise<Thumbnail | null> {
  try {
    const frame = await decode(source);
    return frame && render(frame, bounds);
  } catch (error) {
    if (error instanceof GLib.Error) return null;
    throw error;
  }
}
