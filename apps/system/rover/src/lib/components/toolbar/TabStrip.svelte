<script lang="ts">
	import Clock from '@luft/symbols/icons/clock';
	import Folder from '@luft/symbols/icons/folder';
	import House from '@luft/symbols/icons/house';
	import Plus from '@luft/symbols/icons/plus';
	import Trash from '@luft/symbols/icons/trash';
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import type { Component } from 'svelte';
	import type { DragController } from '#lib/file-manager/drag/controller.svelte.js';
	import { tabDropKey } from '#lib/file-manager/drag/drop-targets.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';
	import type { Tab } from '#lib/types/index.js';

	interface Props {
		manager: FileManager;
		drag: DragController;
	}

	let { manager, drag }: Props = $props();

	const VIEW_ICONS: Record<'recent' | 'trash', Component> = { recent: Clock, trash: Trash };

	function tabIcon(tab: Tab) {
		if (tab.view !== 'home') return VIEW_ICONS[tab.view];
		return tab.path === manager.homePath ? House : Folder;
	}

	function closeOnMiddleClick(event: MouseEvent, id: string) {
		if (event.button !== 1) return;
		event.preventDefault();
		manager.closeTab(id);
	}

	function leaveTab(event: DragEvent) {
		const next = event.relatedTarget;
		if (next instanceof Node && event.currentTarget instanceof HTMLElement && event.currentTarget.contains(next)) return;
		drag.leaveTab();
	}
</script>

{#if manager.tabs.list.length > 1}
	<div class="tab-strip" role="tablist" aria-label={t('rover-tabs')}>
		{#each manager.tabs.list as tab (tab.id)}
			{const Icon = $derived(tabIcon(tab))}
			<div
				class={['tab', manager.tabs.activeId === tab.id && 'is-active', drag.target?.key === tabDropKey(tab.id) && 'is-drop-target']}
				role="presentation"
				ondragover={(event) => drag.overTab(event, tab)}
				ondragleave={leaveTab}
				ondrop={(event) => drag.dropOnTab(event, tab)}
			>
				<button
					class="tab-main"
					type="button"
					role="tab"
					aria-selected={manager.tabs.activeId === tab.id}
					onclick={() => manager.switchTab(tab.id)}
					onauxclick={(event) => closeOnMiddleClick(event, tab.id)}
				>
					<Icon size={14} />
					<span class="truncate">{tab.title}</span>
				</button>
				<button
					class="tab-close"
					type="button"
					aria-label={t('rover-tabs-close')}
					onclick={() => manager.closeTab(tab.id)}
					onauxclick={(event) => closeOnMiddleClick(event, tab.id)}
				>
					<X size={12} />
				</button>
			</div>
		{/each}
		<button class="icon-button" type="button" aria-label={t('rover-new-tab')} onclick={() => manager.openTab()} {@attach tooltip(t('rover-new-tab'))}>

			<Plus size={15} />
		</button>
	</div>
{/if}

<style>
	.tab-strip {
		display: flex;
		height: 38px;
		flex: none;
		align-items: center;
		gap: 4px;
		padding: 0 12px 6px;
	}

	.tab {
		display: flex;
		height: 30px;
		min-width: 0;
		max-width: 240px;
		flex: 1 1 0;
		align-items: center;
		border-radius: 10px;
		color: var(--text-muted);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			color var(--motion-tap) var(--ease-decelerate);
	}

	.tab:hover {
		background: var(--surface-hover);
		color: var(--text-soft);
	}

	.tab.is-active {
		background: var(--control);
		color: var(--text);
	}

	.tab.is-drop-target {
		background: var(--accent-soft);
		color: var(--text);
	}

	.tab-main {
		display: flex;
		height: 100%;
		min-width: 0;
		flex: 1;
		align-items: center;
		gap: 7px;
		padding-left: 12px;
		font-size: 13px;
	}

	.tab-close {
		display: grid;
		height: 22px;
		width: 22px;
		margin-right: 5px;
		flex: none;
		place-items: center;
		border-radius: var(--radius-pill);
		opacity: 0;
		transition:
			opacity var(--motion-tap) var(--ease-decelerate),
			background-color var(--motion-tap) var(--ease-decelerate);
	}

	.tab:hover .tab-close,
	.tab.is-active .tab-close {
		opacity: 1;
	}

	.tab-close:hover {
		background: var(--surface-hover);
	}
</style>
