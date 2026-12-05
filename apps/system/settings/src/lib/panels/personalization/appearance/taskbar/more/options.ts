export type AutoHide = 'never' | 'always' | 'windows';
export type Displays = 'all' | 'primary';

export const AUTO_HIDE: { value: AutoHide; label: string }[] = [
	{ value: 'never', label: 'settings-taskbar-hide-never' },
	{ value: 'always', label: 'settings-taskbar-hide-always' },
	{ value: 'windows', label: 'settings-taskbar-hide-windows' }
];
