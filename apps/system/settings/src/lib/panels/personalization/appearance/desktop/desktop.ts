export const DESKTOP_SCHEMA = 'com.lantharos.kestrel.desktop';

export type DesktopArrangement = 'grid' | 'free';
export type DesktopSort = 'name' | 'kind' | 'modified';
export type DesktopIconSize = 'small' | 'medium' | 'large';

export type DesktopSettings = {
	icons: boolean;
	home: boolean;
	trash: boolean;
	drives: boolean;
	network: boolean;
	arrangement: DesktopArrangement;
	sort: DesktopSort;
	size: DesktopIconSize;
};

export const DESKTOP_KEYS: (keyof DesktopSettings)[] = ['icons', 'home', 'trash', 'drives', 'network', 'arrangement', 'sort', 'size'];

export const ARRANGEMENTS: { value: DesktopArrangement; label: string }[] = [
	{ value: 'grid', label: 'settings-desktop-arrangement-grid' },
	{ value: 'free', label: 'settings-desktop-arrangement-free' }
];

export const SORTS: { value: DesktopSort; label: string }[] = [
	{ value: 'name', label: 'settings-desktop-sort-name' },
	{ value: 'kind', label: 'settings-desktop-sort-kind' },
	{ value: 'modified', label: 'settings-desktop-sort-modified' }
];

export const SIZES: { value: DesktopIconSize; label: string }[] = [
	{ value: 'small', label: 'settings-desktop-size-small' },
	{ value: 'medium', label: 'settings-desktop-size-medium' },
	{ value: 'large', label: 'settings-desktop-size-large' }
];
