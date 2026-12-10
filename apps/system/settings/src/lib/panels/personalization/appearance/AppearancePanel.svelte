<script lang="ts">
	import { t } from '@luft/i18n';
	import { Toast } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import WallpaperPage from '../wallpaper/WallpaperPage.svelte';
	import ColorsPage from './colors/ColorsPage.svelte';
	import CursorSection from './cursors/CursorSection.svelte';
	import CursorStore from './cursors/CursorStore.svelte';
	import DesktopSection from './desktop/DesktopSection.svelte';
	import FontsPage from './fonts/FontsPage.svelte';
	import FontsSection from './fonts/FontsSection.svelte';
	import GlassSection from './glass/GlassSection.svelte';
	import AppearanceHome from './home/AppearanceHome.svelte';
	import IconsPage from './icons/IconsPage.svelte';
	import LockPage from './lock/LockPage.svelte';
	import GustPage from './taskbar/gust/GustPage.svelte';
	import MorePage from './taskbar/more/MorePage.svelte';
	import TaskbarPage from './taskbar/TaskbarPage.svelte';
	import { themes } from './themes/themes.svelte';

	const WALLPAPER = 'wallpaper';
	const WALLPAPER_GROUP = 'wallpaper/';
	const TASKBAR = 'taskbar';

	const open = (section: string | null) => (app.section = section);
	const home = () => open(null);
</script>

{#if app.section === 'cursors'}
	<CursorStore onclose={() => open('cursor')} />
{:else if app.section === 'fonts'}
	<FontsPage onclose={() => open('text')} />
{:else if app.section === WALLPAPER || app.section?.startsWith(WALLPAPER_GROUP)}
	<WallpaperPage
		group={app.section.startsWith(WALLPAPER_GROUP) ? app.section.slice(WALLPAPER_GROUP.length) : null}
		onopen={(group) => open(group ? WALLPAPER_GROUP + group : WALLPAPER)}
		onclose={home} />
{:else if app.section === 'colors'}
	<ColorsPage onclose={home} />
{:else if app.section === TASKBAR}
	<TaskbarPage onopen={(section) => open(`${TASKBAR}/${section}`)} onclose={home} />
{:else if app.section === `${TASKBAR}/gust`}
	<GustPage onclose={() => open(TASKBAR)} />
{:else if app.section === `${TASKBAR}/more`}
	<MorePage onclose={() => open(TASKBAR)} />
{:else if app.section === 'icons'}
	<IconsPage onclose={home} />
{:else if app.section === 'text'}
	<SubPage title={t('settings-appearance-text')} onclose={home}>
		<FontsSection onbrowse={() => open('fonts')} />
	</SubPage>
{:else if app.section === 'glass'}
	<SubPage title={t('settings-appearance-glass')} onclose={home}>
		<GlassSection />
	</SubPage>
{:else if app.section === 'cursor'}
	<SubPage title={t('settings-cursors')} onclose={home}>
		<CursorSection onbrowse={() => open('cursors')} />
	</SubPage>
{:else if app.section === 'desktop'}
	<SubPage title={t('settings-appearance-desktop')} onclose={home}>
		<DesktopSection />
	</SubPage>
{:else if app.section === 'lock'}
	<LockPage onclose={home} />
{:else}
	<AppearanceHome onopen={open} />
{/if}

<Toast toast={themes.toasts.current} ondismiss={themes.toasts.dismiss} onhold={themes.toasts.hold} onrelease={themes.toasts.release} />
