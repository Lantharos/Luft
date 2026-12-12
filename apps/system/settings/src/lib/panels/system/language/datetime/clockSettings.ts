export type ClockSettings = { 'clock-format': string; 'clock-show-seconds': boolean; 'clock-show-weekday': boolean };

export const CLOCK_KEYS: (keyof ClockSettings)[] = ['clock-format', 'clock-show-seconds', 'clock-show-weekday'];
