<script lang="ts">
	import CircleAlert from '@luft/symbols/icons/circle-alert';
	import Cloud from '@luft/symbols/icons/cloud';
	import CloudOff from '@luft/symbols/icons/cloud-off';
	import Pause from '@luft/symbols/icons/pause';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import Plus from '@luft/symbols/icons/plus';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import { t } from '@luft/i18n';
	import { ContextMenu, isInside, MenuItem, MenuSeparator, tooltip } from '@luft/ui';
	import type { Component } from 'svelte';
	import type { Drive } from '#lib/bindings.js';
	import * as api from '#lib/bridge/index.js';
	import { googleSignIn } from '#lib/features/google-sign-in.svelte.js';
	import type { DragController } from '#lib/file-manager/drag/controller.svelte.js';
	import { dropKey } from '#lib/file-manager/drag/drop-targets.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';
	import SidebarItem from './SidebarItem.svelte';

	interface Props {
		manager: FileManager;
		drag: DragController;
		adding: boolean;
		onopentab: (event: MouseEvent, open: () => void) => void;
	}

	let { manager, drag, adding, onopentab }: Props = $props();

	function mark(drive: Drive): { icon: Component; label: string; spinning?: boolean } | null {
		if (drive.state === 'signInAgain') return { icon: CircleAlert, label: t('rover-cloud-sign-in-again') };
		if (drive.paused) return { icon: Pause, label: drive.paused === 'metered' ? t('rover-cloud-sidebar-paused-metered') : t('rover-cloud-sidebar-paused-battery') };
		if (drive.syncing > 0) return { icon: RefreshCw, label: t('rover-cloud-mark-syncing'), spinning: true };
		return null;
	}

	let adder = $state<{ x: number; y: number } | null>(null);

	function openAdder(event: MouseEvent) {
		const button = (event.currentTarget as HTMLElement).getBoundingClientRect();
		adder = { x: button.left, y: button.bottom + 4 };
	}

	function choose(action: () => unknown) {
		adder = null;
		void action();
	}
</script>

<div class="flex flex-none flex-col gap-px" role="group" aria-label={t('rover-cloud-heading')}>
	<div class="sidebar-heading">
		<span>{t('rover-cloud-heading')}</span>
		{#if adding}
			<button class="sidebar-item__action" type="button" aria-label={t('rover-cloud-add-account')} onclick={openAdder} {@attach tooltip(t('rover-cloud-add-account-short'))}>

				<Plus size={15} />
			</button>
		{/if}
	</div>
	{#if adder}
		<ContextMenu at={adder} onclose={() => (adder = null)}>
			<MenuItem onclick={() => choose(() => googleSignIn.start(manager))}>
				<Cloud size={16} />
				<span>{t('rover-cloud-add-google')}</span>
			</MenuItem>
			<MenuSeparator />
			<MenuItem onclick={() => choose(() => api.addCloudAccount().catch(manager.notify))}>
				<Ellipsis size={16} />
				<span>{t('rover-cloud-add-other')}</span>
			</MenuItem>
		</ContextMenu>
	{/if}
	{#each manager.cloud.drives as drive (drive.account)}
		{const key = $derived(dropKey('sidebar', drive.path))}
		{const status = $derived(mark(drive))}
		<SidebarItem
			icon={drive.state === 'offline' ? CloudOff : Cloud}
			label={drive.name}
			active={manager.view === 'home' && isInside(manager.currentPath, drive.path)}
			dropping={drag.target?.key === key}
			onclick={() => manager.navigate(drive.path)}
			onauxclick={(event) => onopentab(event, () => manager.openTab(drive.path))}
			ondragover={(event) => drag.overPath(event, drive.path, key)}
			ondragleave={drag.leave}
			ondrop={(event) => drag.drop(event, drive.path)}
		>
			{#snippet trailing()}
				{#if status}
					<span class="sidebar-item__status" {@attach tooltip(status.label)}>
						<status.icon size={14} class={status.spinning ? 'animate-spin' : ''} />
					</span>
				{/if}
			{/snippet}
		</SidebarItem>
	{/each}
</div>

<style>
	.sidebar-heading {
		display: flex;
		min-height: 30px;
		align-items: center;
		justify-content: space-between;
		padding-left: 12px;
		color: var(--sidebar-text-muted);
		font-size: 12.5px;
		font-weight: 500;
	}

	.sidebar-item__status {
		display: grid;
		margin-right: 12px;
		place-items: center;
		color: var(--sidebar-text-muted);
	}
</style>
