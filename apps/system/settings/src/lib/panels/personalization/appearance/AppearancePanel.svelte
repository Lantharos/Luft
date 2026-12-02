<script lang="ts">
	import { commands } from '#lib/bindings.js';
	import ExtensionRows from '#lib/panels/personalization/extensions/ExtensionRows.svelte';
	import MessageContent from '#lib/panels/protection/privacy/MessageContent.svelte';
	import { t } from '@luft/i18n';
	import Image from '@luft/symbols/icons/image';
	import Layers from '@luft/symbols/icons/layers';
	import Lock from '@luft/symbols/icons/lock';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import Monitor from '@luft/symbols/icons/monitor';
	import MousePointer2 from '@luft/symbols/icons/mouse-pointer-2';
	import Paintbrush from '@luft/symbols/icons/paintbrush';
	import Type from '@luft/symbols/icons/type';
	import { appearance, Row, Section, Switch } from '@luft/ui';
	import RowValue from '#lib/components/RowValue.svelte';
	import SubPage from '#lib/components/SubPage.svelte';
	import { percent } from '#lib/format.js';
	import { app } from '#lib/state/app.svelte.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { wallpaperName } from '../wallpaper/current.svelte';
	import WallpaperPage from '../wallpaper/WallpaperPage.svelte';
	import AppIconsSection from './AppIconsSection.svelte';
	import { cursors } from './cursors/cursors.svelte';
	import CursorSection from './cursors/CursorSection.svelte';
	import CursorStore from './cursors/CursorStore.svelte';
	import { ARRANGEMENTS, DESKTOP_KEYS, DESKTOP_SCHEMA, type DesktopSettings } from './desktop/desktop';
	import DesktopSection from './desktop/DesktopSection.svelte';
	import FontsPage from './fonts/FontsPage.svelte';
	import FontsSection from './fonts/FontsSection.svelte';
	import { GLASS_SCHEMA, glassSummary, type Glass } from './glass.js';
	import GlassSection from './GlassSection.svelte';
	import { fontLibrary } from './fonts/library.svelte';
	import StyleSection from './StyleSection.svelte';

	type Kestrel = { 'app-icon-style': string; 'theme-apps': boolean; 'lock-screen-material': string };
	type Interface = { 'text-scaling-factor': number; 'cursor-theme': string };

	const WALLPAPER = 'wallpaper';
	const WALLPAPER_GROUP = 'wallpaper/';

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

	const kestrel = useSettings<Kestrel>(KESTREL_SCHEMA, ['app-icon-style', 'theme-apps', 'lock-screen-material']);
	const notifications = useSettings<{ 'show-in-lock-screen': boolean }>('org.gnome.desktop.notifications', ['show-in-lock-screen']);
	const desktop = useSettings<Interface>('org.gnome.desktop.interface', ['text-scaling-factor', 'cursor-theme']);
	const glass = useSettings<Glass>(GLASS_SCHEMA, ['taskbar', 'surfaces', 'windows', 'widgets']);
	const desktopIcons = useSettings<DesktopSettings>(DESKTOP_SCHEMA, DESKTOP_KEYS);
	const wallpaper = wallpaperName();

	let font = $derived(appearance.typography.interface ?? fontLibrary.defaults?.interface ?? '');
	let text = $derived([font, percent(desktop.values['text-scaling-factor'] ?? 1)].filter(Boolean).join(', '));
	let lockNotifications = $derived(notifications.values['show-in-lock-screen'] ?? true);
	let cursorName = $derived(desktop.values['cursor-theme'] ?? '');
	let desktopSummary = $derived(
		desktopIcons.values.icons
			? t(ARRANGEMENTS.find((option) => option.value === (desktopIcons.values.arrangement ?? 'grid'))!.label)
			: t('settings-desktop-no-icons')
	);
	let cursorTitle = $derived(cursors.themes?.find((theme) => theme.name === cursorName)?.title ?? cursorName.replace(/[-_]/g, ' '));

	if (!cursors.themes) void cursors.load();

	const open = (section: string | null) => (app.section = section);

	void fontLibrary.load();
</script>

{#if app.section === 'cursors'}
	<CursorStore onclose={() => open('cursor')} />
{:else if app.section === 'fonts'}
	<FontsPage onclose={() => open('text')} />
{:else if app.section === WALLPAPER || app.section?.startsWith(WALLPAPER_GROUP)}
	<WallpaperPage
		group={app.section.startsWith(WALLPAPER_GROUP) ? app.section.slice(WALLPAPER_GROUP.length) : null}
		onopen={(group) => open(group ? WALLPAPER_GROUP + group : WALLPAPER)}
		onclose={() => open(null)} />
{:else if app.section === 'icons'}
	<SubPage title={t('settings-appearance-icons')} onclose={() => open(null)}>
		<AppIconsSection />
		<Section>
			<Row title={t('settings-appearance-theme-apps')} description={t('settings-appearance-theme-apps-description')}>
				<Switch label={t('settings-appearance-theme-apps')} checked={kestrel.values['theme-apps'] ?? false} onchange={(on) => kestrel.set('theme-apps', on)} />
			</Row>
		</Section>
	</SubPage>
{:else if app.section === 'text'}
	<SubPage title={t('settings-appearance-text')} onclose={() => open(null)}>
		<FontsSection onbrowse={() => open('fonts')} />
	</SubPage>
{:else if app.section === 'glass'}
	<SubPage title={t('settings-appearance-glass')} onclose={() => open(null)}>
		<GlassSection />
	</SubPage>
{:else if app.section === 'cursor'}
	<SubPage title={t('settings-cursors')} onclose={() => open(null)}>
		<CursorSection onbrowse={() => open('cursors')} />
	</SubPage>
{:else if app.section === 'desktop'}
	<SubPage title={t('settings-appearance-desktop')} onclose={() => open(null)}>
		<DesktopSection desktop={desktopIcons} />
	</SubPage>
{:else if app.section === 'lock'}
	<SubPage title={t('settings-appearance-lock-screen')} onclose={() => open(null)}>
		<Section>
			<Row
				title={t('settings-appearance-lock-edit')}
				description={t('settings-appearance-lock-edit-description')}
				icon={Paintbrush}
				onclick={() => commands.appearanceEditLockScreen()} />
		</Section>
		<Section>
			<Row title={t('settings-notifications-show-lock-screen')}>
				<Switch
					label={t('settings-notifications-show-lock-screen')}
					checked={lockNotifications}
					onchange={(on) => notifications.set('show-in-lock-screen', on)} />
			</Row>
			<MessageContent lockScreen={lockNotifications} />
		</Section>
	</SubPage>
{:else}
	<StyleSection />

	<Section>
		<Row title={t('settings-appearance-wallpaper')} icon={Image} onclick={() => open(WALLPAPER)}>
			<RowValue text={wallpaper.name} />
		</Row>
		<Row title={t('settings-appearance-icons')} icon={LayoutGrid} onclick={() => open('icons')}>
			<RowValue text={t(ICON_STYLES[kestrel.values['app-icon-style'] ?? 'default'])} />
		</Row>
		<Row title={t('settings-appearance-desktop')} icon={Monitor} onclick={() => open('desktop')}>
			<RowValue text={desktopSummary} />
		</Row>
		<Row title={t('settings-appearance-glass')} icon={Layers} onclick={() => open('glass')}>
			<RowValue text={t(GLASS_STYLES[glassSummary(glass.values)])} />
		</Row>
		<Row title={t('settings-appearance-text')} icon={Type} onclick={() => open('text')}>
			<RowValue {text} />
		</Row>
		<Row title={t('settings-cursors')} icon={MousePointer2} onclick={() => open('cursor')}>
			<RowValue text={cursorTitle} />
		</Row>
		<Row title={t('settings-appearance-lock-screen')} icon={Lock} onclick={() => open('lock')}>
			<RowValue text={t(`settings-appearance-lock-${kestrel.values['lock-screen-material'] ?? 'frosted'}`)} />
		</Row>
	</Section>

	<ExtensionRows page="appearance" />
{/if}
