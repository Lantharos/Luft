import type { Component } from 'svelte';
import Accessibility from '@luft/symbols/icons/accessibility';
import AppWindow from '@luft/symbols/icons/app-window';
import BatteryCharging from '@luft/symbols/icons/battery-charging';
import Bluetooth from '@luft/symbols/icons/bluetooth';
import EthernetPort from '@luft/symbols/icons/ethernet-port';
import House from '@luft/symbols/icons/house';
import Keyboard from '@luft/symbols/icons/keyboard';
import Languages from '@luft/symbols/icons/languages';
import LayoutGrid from '@luft/symbols/icons/layout-grid';
import Monitor from '@luft/symbols/icons/monitor';
import MonitorCog from '@luft/symbols/icons/monitor-cog';
import Palette from '@luft/symbols/icons/palette';
import Puzzle from '@luft/symbols/icons/puzzle';
import ShieldCheck from '@luft/symbols/icons/shield-check';
import UserRound from '@luft/symbols/icons/user-round';
import Volume2 from '@luft/symbols/icons/volume-2';
import Wifi from '@luft/symbols/icons/wifi';
import { t } from '@luft/i18n';
import { PAGES, type Page, type PageId } from '@luft/settings-pages';
import type { Hardware } from '#lib/bindings.js';
import { policy } from '#lib/state/policy.svelte.js';
import { customiseSection, SETTINGS_SECTIONS } from './personalization/appearance/customise';

export type Tint = 'home' | 'connections' | 'devices' | 'look' | 'protection' | 'system';

export type PanelId =
	| 'home'
	| 'network'
	| 'bluetooth'
	| 'display'
	| 'sound'
	| 'power'
	| 'input'
	| 'appearance'
	| 'windows'
	| 'extensions'
	| 'accessibility'
	| 'privacy'
	| 'accounts'
	| 'apps'
	| 'language'
	| 'system';

interface Outside {
	open: (section: string | null) => void;
	except: string[];
}

interface Needs {
	present: (hardware: Hardware) => boolean;
	missing: string;
}

export interface Panel {
	id: PanelId;
	title: string;
	tint: Tint;
	icon: Component;
	load: () => Promise<{ default: Component }>;
	outside?: Outside;
	pages: Page[];
	titleFor?: (hardware: Hardware) => string;
	iconFor?: (hardware: Hardware) => Component;
	needs?: Needs;
}

const page = (id: PageId) => PAGES.find((candidate) => candidate.id === id)!;

const HOSTED: Partial<Record<PageId, string>> = {
	post: 'network',
	printers: 'input/printers',
	pen: 'input/pen',
	security: 'privacy'
};

type Definition = Omit<Panel, 'id' | 'title' | 'tint' | 'pages'> & { title?: string; also?: PageId[] };

const DEFINITIONS: [Tint, Partial<Record<PanelId, Definition>>][] = [
	['home', { home: { title: 'settings-page-home', icon: House, load: () => import('./home/HomePanel.svelte') } }],
	[
		'connections',
		{
			network: {
				icon: Wifi,
				iconFor: (hardware) => (hardware.wifi ? Wifi : EthernetPort),
				load: () => import('./connections/network/NetworkPanel.svelte'),
				also: ['network', 'post']
			},
			bluetooth: {
				icon: Bluetooth,
				load: () => import('./connections/bluetooth/BluetoothPanel.svelte'),
				needs: { present: (hardware) => hardware.bluetooth, missing: 'settings-bluetooth-missing' }
			}
		}
	],
	[
		'devices',
		{
			display: { icon: Monitor, load: () => import('./devices/display/DisplayPanel.svelte') },
			sound: { icon: Volume2, load: () => import('./devices/sound/SoundPanel.svelte') },
			power: {
				icon: BatteryCharging,
				load: () => import('./devices/power/PowerPanel.svelte'),
				titleFor: (hardware) => (hardware.battery ? 'settings-page-power' : 'settings-power-title')
			},
			input: { title: 'settings-page-devices', icon: Keyboard, load: () => import('./devices/DevicesPanel.svelte'), also: ['input', 'printers', 'pen'] }
		}
	],
	[
		'look',
		{
			appearance: {
				icon: Palette,
				load: () => import('./personalization/appearance/AppearancePanel.svelte'),
				outside: { open: (section) => void customiseSection(section), except: SETTINGS_SECTIONS }
			},
			windows: { icon: AppWindow, load: () => import('./personalization/windows/WindowsPanel.svelte') },
			extensions: { icon: Puzzle, load: () => import('./personalization/extensions/ExtensionsPanel.svelte') },
			accessibility: { icon: Accessibility, load: () => import('./personalization/accessibility/AccessibilityPanel.svelte') }
		}
	],
	[
		'protection',
		{
			privacy: {
				title: 'settings-page-privacy-security',
				icon: ShieldCheck,
				load: () => import('./protection/ProtectionPanel.svelte'),
				also: ['privacy', 'security']
			},
			accounts: { icon: UserRound, load: () => import('./system/accounts/AccountsPanel.svelte') }
		}
	],
	[
		'system',
		{
			apps: { icon: LayoutGrid, load: () => import('./system/apps/AppsPanel.svelte') },
			language: { icon: Languages, load: () => import('./system/language/LanguagePanel.svelte') },
			system: { icon: MonitorCog, load: () => import('./system/SystemPanel.svelte') }
		}
	]
];

const GROUPS: Panel[][] = DEFINITIONS.map(([tint, panels]) =>
	Object.entries(panels).map(([id, { title, also, ...view }]) => {
		const pages = (also ?? (id === 'home' ? [] : [id as PageId])).map(page);
		return { ...view, id: id as PanelId, tint, title: title ?? pages[0].title, pages };
	})
);

export const PANELS = GROUPS.flat();

const ONE_APP_PAGES = ['network', 'network/wifi', 'sound', 'sound/custom'];

/** Whether the organization hides the page `id`, or the panel it's on. */
export const hiddenByPolicy = (id: string) => {
	if (policy.confinement === 'one-app' && !ONE_APP_PAGES.includes(id)) return true;
	const hidden = policy.current?.settings.hidden ?? [];
	return hidden.includes(id) || hidden.includes(id.split('/')[0]);
};

export interface Link {
	panel: PanelId;
	section: string | null;
}

/** Where the page `id` from the shared list of pages lives in Settings, as a link. */
export function linkOf(id: PageId) {
	const [top, ...rest] = id.split('/') as [PageId, ...string[]];
	const host = HOSTED[top];
	return host ? [host, ...rest].join('/') : id;
}

export function resolveLink(target: string): Link | null {
	const [name, ...section] = target
		.replace(/^kestrel-settings:(\/\/)?/, '')
		.split(/[?#]/)[0]
		.toLowerCase()
		.split('/');
	const hidden = hiddenByPolicy([name, ...section].join('/'));
	const [panelId, ...hostSection] = linkOf(name as PageId).split('/');
	const panel = PANELS.find((candidate) => candidate.id === panelId);
	const place = [...hostSection, ...section].join('/') || null;
	return panel && !hidden && !hiddenByPolicy(panel.id) ? { panel: panel.id, section: place } : null;
}

export function titleOf(panel: Panel, hardware: Hardware) {
	return t(panel.titleFor?.(hardware) ?? panel.title);
}

export function iconOf(panel: Panel, hardware: Hardware) {
	return panel.iconFor?.(hardware) ?? panel.icon;
}

export function isShown(panel: Panel, hardware: Hardware) {
	return !hiddenByPolicy(panel.id) && (panel.needs?.present(hardware) ?? true);
}

export function shownGroups(hardware: Hardware): Panel[][] {
	return GROUPS.map((group) => group.filter((panel) => isShown(panel, hardware))).filter((group) => group.length);
}

export const firstShown = (hardware: Hardware) => PANELS.find((panel) => isShown(panel, hardware))?.id ?? 'home';

export const hostOf = (id: PageId) => PANELS.find((panel) => panel.id === linkOf(id).split('/')[0])!;
