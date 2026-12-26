<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { SearchField, selectionPill } from '@luft/ui';
	import type { Hardware } from '#lib/bindings.js';
	import IconTile from '#lib/components/tiles/IconTile.svelte';
	import { iconOf, PANELS, shownGroups, titleOf, type Panel } from '#lib/panels/registry.js';
	import { search } from '#lib/panels/search.js';
	import { app } from '#lib/state/app.svelte.js';
	import { hardware } from '#lib/state/hardware.svelte.js';
	import { updates } from '#lib/state/updates.svelte.js';
	import SidebarProgress from '#lib/panels/system/updates/SidebarProgress.svelte';
	import { extensions, searchOptions } from '#lib/panels/personalization/extensions/extensions.svelte.js';

	let nav = $state<HTMLElement>();
	let present = $derived(hardware.present);
	let searching = $derived(app.query.trim() !== '');
	let found = $derived(present && searching ? search(app.query, present) : []);
	let options = $derived(searching ? searchOptions(app.query) : []);
	let extensionsPanel = $derived(PANELS.find((panel) => panel.id === 'extensions')!);
	let groups = $derived(present && !searching ? shownGroups(present) : []);

	$effect(() => {
		if (!searching) return;
		const list = extensions.list;
		untrack(() => (list ? extensions.indexPages() : void extensions.load()));
	});

	$effect(() => {
		void app.query;
		void app.panel;
		void tick().then(() => {
			const current = nav?.querySelector('[aria-current="page"]');
			if (current) current.scrollIntoView({ block: 'nearest' });
			else nav?.scrollTo({ top: 0 });
		});
	});

	function openFirst(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		const [first] = found;
		if (first) app.open(first.link);
		else if (options.length) app.open(options[0].link);
	}
</script>

{#snippet item(panel: Panel, title: string, detail: string | null, link: string, present: Hardware)}
	{const current = $derived(!detail && app.panel === link)}
	<button type="button" class={['item', { current }]} aria-current={current ? 'page' : undefined} onclick={() => app.open(link)}>
		<IconTile icon={iconOf(panel, present)} tint={panel.tint} />
		{#if detail}
			<span class="flex min-w-0 flex-col">
				<span class="truncate text-[13.5px] leading-tight">{title}</span>
				<span class="nav-detail truncate leading-tight">{detail}</span>
			</span>
		{:else}
			<span class="truncate">{title}</span>
		{/if}
		{#if panel.id === 'system' && app.panel !== 'system' && updates.activity.running}
			<SidebarProgress activity={updates.activity} />
		{/if}
	</button>
{/snippet}

<aside class="glass-sidebar drag-region gap-3 p-(--sheet-inset)">
	<SearchField variant="sidebar" label={t('settings-search')} bind:value={app.query} onkeydown={openFirst} />
	<nav bind:this={nav} class="hidden-scroll scroll-fade flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" {@attach selectionPill()}>
		{#if present}
			{#each groups as group, index (index)}
				<section class="flex flex-col gap-px">
					{#each group as panel (panel.id)}
						{@render item(panel, titleOf(panel, present), null, panel.id, present)}
					{/each}
				</section>
			{/each}
			{#if searching}
				<section class="flex flex-col gap-px">
					{#each found as result (`${result.link} ${result.title}`)}
						{@render item(result.panel, result.title, result.detail, result.link, present)}
					{/each}
					{#each options as option (`${option.link} ${option.title}`)}
						{@render item(extensionsPanel, option.title, option.where, option.link, present)}
					{/each}
				</section>
			{/if}
		{/if}
		{#if searching && present && !found.length && !options.length}
			<p class="px-3 text-[13px] text-[var(--sidebar-text-muted)]">{t('settings-search-empty')}</p>
		{/if}
	</nav>
</aside>

<style>
	.item {
		display: flex;
		min-height: 36px;
		width: 100%;
		flex: none;
		align-items: center;
		gap: 11px;
		padding: 5px 8px;
		border-radius: 11px;
		text-align: left;
		font-size: 14px;
		color: var(--sidebar-text);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.item:hover {
		background: var(--sidebar-control);
		color: var(--text);
	}

	.item.current,
	.item.current:hover {
		background: transparent;
		color: var(--sidebar-active-text);
		font-weight: 500;
	}
</style>
