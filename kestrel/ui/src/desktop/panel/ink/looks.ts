export type TaskbarLook = 'glass' | 'solid' | 'transparent' | 'accent';

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  color: string;
}

export interface GlassShading {
  dim: number;
  lift: number;
  saturation: number;
}

export interface TaskbarHalos {
  icon: Shadow | null;
  text: Shadow | null;
}

