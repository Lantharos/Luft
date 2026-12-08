<script lang="ts">
	import { t } from '@luft/i18n';
	import Image from '@luft/symbols/icons/image';
	import Layers from '@luft/symbols/icons/layers';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import Lock from '@luft/symbols/icons/lock';
	import Monitor from '@luft/symbols/icons/monitor';
	import MousePointer2 from '@luft/symbols/icons/mouse-pointer-2';
	import Palette from '@luft/symbols/icons/palette';
	import PanelBottom from '@luft/symbols/icons/panel-bottom';
	import Type from '@luft/symbols/icons/type';
	import { appearance, Row, Section } from '@luft/ui';
	import RowValue from '#lib/components/RowValue.svelte';
	import { percent } from '#lib/format.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import ExtensionRows from '../../extensions/ExtensionRows.svelte';
	import { wallpaperName } from '../../wallpaper/current.svelte';
	import { cursors } from '../cursors/cursors.svelte';
	import { ARRANGEMENTS, DESKTOP_KEYS, DESKTOP_SCHEMA, type DesktopSettings } from '../desktop/desktop';
	import { fontLibrary } from '../fonts/library.svelte';
	import { GLASS_SCHEMA, glassSummary, type Glass } from '../glass/glass.js';
	import { LOOKS, STYLES, type Look, type Style } from '../taskbar/options';
	import ThemesRow from '../themes/ThemesRow.svelte';
	import LivePreview from './LivePreview.svelte';

	type Kestrel = {
		'app-icon-style': string;
		'lock-screen-material': string;
		'dark-schedule': string;
		'rounded-window-corners': boolean;
		'taskbar-style': Style;
		'taskbar-look': Look;
		'taskbar-shown': boolean;
	};
	type Interface = { 'text-scaling-factor': number; 'cursor-theme': string; 'color-scheme': string };

	let { onopen }: { onopen: (section: string) => void } = $props();

	const GLASS_STYLES = {
		luca: 'settings-appearance-glass-luca',
		maris: 'settings-appearance-glass-maris',
		niko: 'settings-appearance-glass-niko',
		rina: 'settings-appearance-glass-rina',
		mixed: 'settings-appearance-glass-mixed'
	};

	const ICON_STYLES: Record<string, string> = {
		default: 'settings-appearance-icons-original',
		tinted: 'settings-appearance-icons-tinted',
		clear: 'settings-appearance-icons-clear',
		monochrome: 'settings-appearance-icons-monochrome'
	};

	const LOCK_MATERIALS: Record<string, string> = {
		frosted: 'settings-appearance-lock-frosted',
		fluted: 'settings-appearance-lock-fluted',
		luca: 'settings-appearance-lock-luca',
		maris: 'settings-appearance-lock-maris',
		niko: 'settings-appearance-lock-niko',
		rina: 'settings-appearance-lock-rina',
		clear: 'settings-appearance-lock-clear'
	};

	const kestrel = useSettings<Kestrel>(KESTREL_SCHEMA, [
		'app-icon-style',
		'lock-screen-material',
		'dark-schedule',
		'rounded-window-corners',
		'taskbar-style',
		'taskbar-look',
		'taskbar-shown'
	]);
	const desktop = useSettings<Interface>('org.gnome.desktop.interface', ['text-scaling-factor', 'cursor-theme', 'color-scheme']);
	const glass = useSettings<Glass>(GLASS_SCHEMA, ['taskbar', 'surfaces', 'windows', 'widgets']);
	const desktopIcons = useSettings<DesktopSettings>(DESKTOP_SCHEMA, DESKTOP_KEYS);
	const wallpaper = wallpaperName();

	let dark = $derived(desktop.values['color-scheme'] === 'prefer-dark');
	let rounded = $derived(kestrel.values['rounded-window-corners'] ?? true);
	let style = $derived(
		(kestrel.values['dark-schedule'] ?? 'off') !== 'off' ? 'settings-appearance-style-auto' : dark ? 'settings-appearance-style-dark' : 'settings-appearance-style-light'
	);
	let colors = $derived([t(style), t(rounded ? 'settings-appearance-corners-rounded' : 'settings-appearance-corners-square')].join(', '));
	let taskbar = $derived(
		(kestrel.values['taskbar-shown'] ?? true)
			? [STYLES, LOOKS].map((options, index) => t(options.find((option) => option.value === [kestrel.values['taskbar-style'] ?? 'bar', kestrel.values['taskbar-look'] ?? 'glass'][index])!.label)).join(', ')
			: t('settings-taskbar-hidden')
	);
	let font = $derived(appearance.typography.interface ?? fontLibrary.defaults?.interface ?? '');
	let text = $derived([font, percent(desktop.values['text-scaling-factor'] ?? 1)].filter(Boolean).join(', '));
	let cursorName = $derived(desktop.values['cursor-theme'] ?? '');
	let cursorTitle = $derived(cursors.themes?.find((theme) => theme.name === cursorName)?.title ?? cursorName.replace(/[-_]/g, ' '));
	let desktopSummary = $derived(
		desktopIcons.values.icons
			? t(ARRANGEMENTS.find((option) => option.value === (desktopIcons.values.arrangement ?? 'grid'))!.label)
			: t('settings-desktop-no-icons')
	);

	if (!cursors.themes) void cursors.load();
	void fontLibrary.load();
</script>

<LivePreview onopen={(part) => onopen(part === 'window' ? 'colors' : part)} />

<ThemesRow />

<Section>
	<Row title={t('settings-appearance-wallpaper')} icon={Image} onclick={() => onopen('wallpaper')}>
		<RowValue text={wallpaper.name} />
	</Row>
	<Row title={t('settings-page-colors')} icon={Palette} onclick={() => onopen('colors')}>
		<RowValue text={colors} />
	</Row>
	<Row title={t('settings-page-taskbar')} icon={PanelBottom} onclick={() => onopen('taskbar')}>
		<RowValue text={taskbar} />
	</Row>
	<Row title={t('settings-appearance-glass')} icon={Layers} onclick={() => onopen('glass')}>
		<RowValue text={t(GLASS_STYLES[glassSummary(glass.values)])} />
	</Row>
</Section>

<Section>
	<Row title={t('settings-appearance-icons')} icon={LayoutGrid} onclick={() => onopen('icons')}>
		<RowValue text={t(ICON_STYLES[kestrel.values['app-icon-style'] ?? 'default'])} />
	</Row>
	<Row title={t('settings-appearance-text')} icon={Type} onclick={() => onopen('text')}>
		<RowValue {text} />
	</Row>
	<Row title={t('settings-cursors')} icon={MousePointer2} onclick={() => onopen('cursor')}>
		<RowValue text={cursorTitle} />
	</Row>
	<Row title={t('settings-appearance-desktop')} icon={Monitor} onclick={() => onopen('desktop')}>
		<RowValue text={desktopSummary} />
	</Row>
	<Row title={t('settings-appearance-lock-screen')} icon={Lock} onclick={() => onopen('lock')}>
		<RowValue text={t(LOCK_MATERIALS[kestrel.values['lock-screen-material'] ?? 'frosted'])} />
	</Row>
</Section>

<ExtensionRows page="appearance" />
