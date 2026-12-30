<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Select, Switch } from '@luft/ui';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { GUST_LOOKS, WEB_SEARCH, type GustLook, type WebSearch } from '../../../../../../../adler/taskbar/start';

	type Gust = { 'gust-look': GustLook; 'gust-pin-new-apps': boolean; 'taskbar-gust-button': boolean; 'search-web-engine': WebSearch };

	let { onclose }: { onclose: () => void } = $props();

	const wallpaper = currentWallpaper();
	const settings = useSettings<Gust>(KESTREL_SCHEMA, ['gust-look', 'gust-pin-new-apps', 'taskbar-gust-button', 'search-web-engine']);

	let look = $derived(settings.values['gust-look'] ?? 'panel');
	let looks = $derived(GUST_LOOKS.map((option) => ({ value: option.value, label: t(option.label) })));
</script>

<SubPage title={t('settings-page-gust')} {onclose}>
	<OptionTiles
		title={t('settings-gust-look')}
		description={t(look === 'palette' ? 'settings-gust-look-grid-description' : 'settings-gust-look-pinned-description')}
		options={looks}
		value={look}
		large
		onchange={(value) => settings.set('gust-look', value)}
	>
		{#snippet visual(option)}
			{const palette = $derived(option.value === 'palette')}
			<span class="screen" aria-hidden="true">
				{#if wallpaper.url}<img src={wallpaper.url} alt="" decoding="async" class="absolute inset-0 size-full object-cover" />{/if}
				<span class={['menu', { palette }]}>
					<span class="search"></span>
					{#each Array(palette ? 32 : 18) as _, index (index)}
						<span class="app"></span>
					{/each}
				</span>
				<span class="bar"></span>
			</span>
		{/snippet}
	</OptionTiles>
	<Section>
		<Row title={t('settings-gust-pin-new-apps')} description={t('settings-gust-pin-new-apps-description')}>
			<Switch label={t('settings-gust-pin-new-apps')} checked={settings.values['gust-pin-new-apps'] ?? true} onchange={(on) => settings.set('gust-pin-new-apps', on)} />
		</Row>
		<Row title={t('settings-gust-button')} description={t('settings-gust-button-description')}>
			<Switch label={t('settings-gust-button')} checked={settings.values['taskbar-gust-button'] ?? true} onchange={(on) => settings.set('taskbar-gust-button', on)} />
		</Row>
		<Row title={t('settings-gust-web')}>
			<Select label={t('settings-gust-web')} options={WEB_SEARCH} value={settings.values['search-web-engine'] ?? 'duckduckgo'} onchange={(value) => settings.set('search-web-engine', value)} />
		</Row>
	</Section>
</SubPage>

<style>
	.screen {
		width: 100%;
		display: block;
		position: relative;
		aspect-ratio: 2;
		border-radius: 10px;
		overflow: hidden;
		background: var(--control);
		container-type: inline-size;
	}

	.menu {
		position: absolute;
		left: 50%;
		bottom: 10%;
		transform: translateX(-50%);
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 2cqw;
		width: 33%;
		padding: 2.5cqw;
		border-radius: 3cqw;
		background: color-mix(in oklab, var(--raised) 90%, transparent);
		box-shadow: 0 6px 18px var(--shadow-faint);
	}

	.palette {
		bottom: 50%;
		transform: translate(-50%, 50%);
		grid-template-columns: repeat(8, 1fr);
		width: 50%;
	}

	.search {
		grid-column: 1 / -1;
		height: 3cqw;
		border-radius: 999px;
		background: var(--control-hover);
	}

	.app {
		aspect-ratio: 1;
		background: var(--text-muted);
		border-radius: 0.8cqw;
	}

	.app:nth-child(5n + 2) {
		background: var(--accent);
	}

	.bar {
		position: absolute;
		inset: auto 0 0;
		height: 6%;
		background: color-mix(in oklab, var(--raised) 76%, transparent);
	}
</style>
