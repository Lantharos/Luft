import { glassLabels } from '../glass/glass';
import { i18n } from '@luft/i18n';
import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
import { uriToPath } from '../wallpaper/api';
import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
import { commands } from '#lib/bindings.js';
import { fileUrl } from '@lantharos/sabine';

export const labels = {
	...glassLabels,
	clock: 'settings-lock-clock',
	picture: 'settings-lock-picture',
	widgets: 'settings-lock-widgets',
	layout: 'settings-lock-layout',
	monument: 'settings-lock-monument',
	centered: 'settings-lock-centered',
	stacked: 'settings-lock-stacked',
	serif: 'settings-lock-serif',
	heavy: 'settings-lock-heavy',
	thin: 'settings-lock-thin',
	'sign-in': 'settings-lock-sign-in',
	'top-start': 'settings-lock-top-start',
	'top-center': 'settings-lock-top-center',
	'top-end': 'settings-lock-top-end',
	'middle-start': 'settings-lock-middle-start',
	'middle-center': 'settings-lock-middle-center',
	'bottom-start': 'settings-lock-bottom-start',
	'bottom-center': 'settings-lock-bottom-center',
	'digital-clock': 'settings-lock-digital-clock',
	'analog-clock': 'settings-lock-analog-clock',
	'world-clocks': 'settings-lock-world-clocks',
	battery: 'settings-lock-battery',
	'moon-phase': 'settings-lock-moon-phase',
	'sun-arc': 'settings-lock-sun-arc',
	weather: 'settings-lock-weather',
	frosted: 'settings-lock-frosted',
	fluted: 'settings-lock-fluted',
	clear: 'settings-lock-clear'
} as const;

export const faces = {
	monument: { family: 'Open Runde', weight: 600, height: 30, tracking: -0.035 },
	centered: { family: 'Open Runde', weight: 600, height: 20, tracking: -0.04 },
	stacked: { family: 'Open Runde', weight: 700, height: 26, tracking: -0.03 },
	serif: { family: 'Noto Serif', weight: 300, height: 21, tracking: -0.025 },
	heavy: { family: 'Noto Sans', weight: 900, height: 20, tracking: -0.05 },
	thin: { family: 'Noto Sans', weight: 100, height: 22, tracking: -0.03 }
};
export const places = ['top-start', 'top-center', 'top-end', 'middle-start', 'middle-center', 'bottom-start', 'bottom-center'] as const;
export const parts = ['clock', 'widgets', 'sign-in'] as const;
export const materials = ['frosted', 'fluted', 'luca', 'maris', 'rina', 'clear'] as const;
export const widgets = ['digital-clock', 'analog-clock', 'world-clocks', 'battery', 'moon-phase', 'sun-arc', 'weather'] as const;

export type Face = keyof typeof faces;
export type Place = (typeof places)[number];
export type Part = (typeof parts)[number];
export type Material = (typeof materials)[number];
export type Widget = (typeof widgets)[number];

const initial = {
	'lock-screen-clock': 'monument' as Face,
	'lock-screen-clock-color': '',
	'lock-screen-clock-size': 0.6,
	'lock-screen-date': 'above',
	'lock-screen-material': 'frosted' as Material,
	'lock-screen-clock-place': 'top-center' as Place,
	'lock-screen-widgets-place': 'middle-center' as Place,
	'lock-screen-sign-in-place': 'bottom-center' as Place,
	'lock-screen-picture': '',
	'lock-screen-picture-shown': '',
	'lock-screen-widgets': [] as Widget[],
	'lock-screen-transition': 'fade',
	'lock-screen-content': false
};

type Look = typeof initial;
export type Lock = ReturnType<typeof lockSettings>;

export function lockSettings() {
	const look = useSettings<Look>(KESTREL_SCHEMA, Object.keys(initial) as (keyof Look)[]);
	const system = useSettings<{ 'clock-format': string; 'clock-show-seconds': boolean; 'color-scheme': string }>('org.gnome.desktop.interface', ['clock-format', 'clock-show-seconds', 'color-scheme']);
	const wallpaper = currentWallpaper();
	let value = $derived(look.loaded ? look.values : initial);
	let picture = $derived(value['lock-screen-picture']);
	let shown = $derived(picture.endsWith('/') ? value['lock-screen-picture-shown'] : picture);
	let photo = $state<string | null>(null);
	let size = $state<number | null>(null);
	let now = $state(new Date());

	$effect(() => {
		const path = shown;
		photo = null;
		if (!path) return;
		let active = true;
		void commands.appearanceThumbnail({ path: uriToPath(path) }).then((thumb) => {
			if (active) photo = fileUrl(thumb);
		});
		return () => { active = false; };
	});

	$effect(() => {
		const step = system.values['clock-show-seconds'] && value['lock-screen-clock'] !== 'stacked' ? 1000 : 60000;
		let timer: ReturnType<typeof setTimeout>;
		function tick() {
			now = new Date();
			timer = setTimeout(tick, step - Date.now() % step);
		}
		function sync() {
			clearTimeout(timer);
			if (!document.hidden) tick();
		}
		sync();
		document.addEventListener('visibilitychange', sync);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', sync);
		};
	});

	function time(face: Face, seconds = false) {
		const stacked = face === 'stacked';
		const format = new Intl.DateTimeFormat(i18n.formats, {
			hour: stacked ? '2-digit' : 'numeric',
			minute: '2-digit',
			second: !stacked && seconds && system.values['clock-show-seconds'] ? '2-digit' : undefined,
			hourCycle: system.values['clock-format'] === '12h' ? 'h12' : 'h23'
		});
		if (!stacked) return format.format(now);
		return format.formatToParts(now).filter(part => part.type === 'hour' || part.type === 'minute').map(part => part.value).join('\n');
	}

	return {
		get dark() { return system.values['color-scheme'] === 'prefer-dark'; },
		get value() { return value; },
		get picture() { return shown && photo ? photo : wallpaper.url; },
		get size() { return size; },
		set size(next: number | null) { size = next; },
		get now() { return now; },
		set: look.set.bind(look),
		time
	};
}
