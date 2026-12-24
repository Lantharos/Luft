import type { AudioListener, Enable, LayerDisplay } from '@luft/extension-api';

import { type Edge, edgeAreas, type Placement, strip } from './edges.js';
import { describePage } from './page.js';
import { BANDS, DECLARATIONS, SHADER, STYLES, type Style } from './shader.js';
import { Spectrum } from './spectrum.js';

type Granted = 'wallpaper' | 'audio-levels';

const FADE_IN_S = 0.8;
const FADE_OUT_S = 1.2;

const eased = (fraction: number) => fraction * fraction * (3 - 2 * fraction);

function rgb(hex: string): number[] {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
}

const enable: Enable<Granted> = visualizer => {
  const { settings, appearance, audioLevels } = visualizer;
  const spectrum = new Spectrum();
  let listener: AudioListener | undefined;
  let presence = 0;
  const placed = (): Placement => ({ edges: settings.get<readonly Edge[]>('edges'), reach: settings.get<number>('reach') });
  let placement = placed();

  const color = () => {
    const chosen = settings.get<string>('color');
    if (chosen === 'accent') return rgb(appearance.accent);
    if (chosen === 'wallpaper') return rgb(appearance.wallpaperAccent);
    return rgb(chosen);
  };
  let tint = color();
  let intensity = settings.get<number>('intensity');
  let style = STYLES[settings.get<Style>('style')];
  const moment: [number, number, number, number] = [0, 0, 0, 0];

  const paint = (display: LayerDisplay) => {
    display.uniformArray('vis_bands', 1, spectrum.bands);
    display.uniformArray('vis_strip', 4, strip(placement, placement.edges[display.part], display));
    display.uniform('vis_moment', ...moment);
    display.uniform('vis_color', ...tint);
  };

  const layer = visualizer.wallpaper.addLayer({
    declarations: DECLARATIONS,
    shader: SHADER,
    depth: 'below-windows',
    throughTaskbar: true,
    active: audioLevels.playing,
    area: display => settings.get('displays') === 'primary' && !display.primary ? null : edgeAreas(placement, display),
    drawingChanged(drawing) {
      if (drawing || !listener) return;
      listener.dispose();
      listener = undefined;
    },
    frame: ({ time, elapsed, displays }) => {
      listener ??= audioLevels.listen(BANDS);
      spectrum.follow(listener.read(), elapsed);
      presence = audioLevels.playing ? Math.min(1, presence + elapsed / FADE_IN_S) : Math.max(0, presence - elapsed / FADE_OUT_S);
      if (presence === 0 && !audioLevels.playing) layer.active = false;
      moment[0] = spectrum.level;
      moment[1] = time;
      moment[2] = eased(presence) * intensity;
      moment[3] = style;
      for (const display of displays) paint(display);
    },
  });

  audioLevels.onPlayingChanged(() => {
    if (audioLevels.playing) layer.active = true;
  });
  appearance.onChanged(() => (tint = color()));
  settings.onChanged(key => {
    if (key === 'color') tint = color();
    if (key === 'intensity') intensity = settings.get<number>('intensity');
    if (key === 'style') style = STYLES[settings.get<Style>('style')];
    if (key === 'edges' || key === 'reach') placement = placed();
    if (key === 'edges' || key === 'reach' || key === 'displays') layer.reshape();
  });
  describePage(visualizer);
};

export default enable;
