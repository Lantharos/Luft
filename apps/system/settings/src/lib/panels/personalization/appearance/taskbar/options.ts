import type { AutoHide, Edge, Look, PresetName, Shape, StoredArrangement } from '@luft/ui/taskbar';
import type { GustLook, WebSearch } from './gust/options';

export type Displays = 'all' | 'primary';

export type TaskbarSettings = {
	'taskbar-arrangement': StoredArrangement;
	'taskbar-show-pinned': boolean;
	'taskbar-displays': Displays;
	'taskbar-windows-per-display': boolean;
	'taskbar-windows-per-workspace': boolean;
	'taskbar-badges': boolean;
	'taskbar-shown': boolean;
	'taskbar-gust-button': boolean;
	'gust-look': GustLook;
	'gust-pin-new-apps': boolean;
	'search-web-engine': WebSearch;
	'favorite-apps': string[];
};

export const TASKBAR_KEYS: (keyof TaskbarSettings)[] = [
	'taskbar-arrangement',
	'taskbar-show-pinned',
	'taskbar-displays',
	'taskbar-windows-per-display',
	'taskbar-windows-per-workspace',
	'taskbar-badges',
	'taskbar-shown',
	'taskbar-gust-button',
	'gust-look',
	'gust-pin-new-apps',
	'search-web-engine',
	'favorite-apps'
];

export const PRESETS: { value: PresetName; label: string }[] = [
	{ value: 'classic', label: 'settings-taskbar-preset-classic' },
	{ value: 'centered', label: 'settings-taskbar-preset-centered' },
	{ value: 'mac', label: 'settings-taskbar-preset-mac' },
	{ value: 'two', label: 'settings-taskbar-preset-two' },
	{ value: 'side', label: 'settings-taskbar-preset-side' }
];

export const LOOKS: { value: Look; label: string }[] = [
	{ value: 'glass', label: 'settings-taskbar-look-glass' },
	{ value: 'gradient-blur', label: 'settings-taskbar-look-gradient-blur' },
	{ value: 'solid', label: 'settings-taskbar-look-solid' },
	{ value: 'transparent', label: 'settings-taskbar-look-transparent' },
	{ value: 'accent', label: 'settings-taskbar-look-accent' }
];

export const SHAPES: { value: Shape; label: string }[] = [
	{ value: 'bar', label: 'settings-taskbar-shape-bar' },
	{ value: 'floating', label: 'settings-taskbar-shape-floating' },
	{ value: 'separate', label: 'settings-taskbar-shape-separate' }
];

export const AUTO_HIDE: { value: AutoHide; label: string }[] = [
	{ value: 'never', label: 'settings-taskbar-hide-never' },
	{ value: 'windows', label: 'settings-taskbar-hide-windows' },
	{ value: 'always', label: 'settings-taskbar-hide-always' }
];

export const BARS: { value: Edge; label: string }[] = [
	{ value: 'top', label: 'settings-taskbar-bar-top' },
	{ value: 'bottom', label: 'settings-taskbar-bar-bottom' },
	{ value: 'left', label: 'settings-taskbar-bar-left' },
	{ value: 'right', label: 'settings-taskbar-bar-right' }
];

export const SIZE_DETENTS = [28, 40, 48, 56];
