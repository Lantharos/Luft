<script lang="ts">
	import ChevronLeft from '@luft/symbols/icons/chevron-left';
	import ChevronRight from '@luft/symbols/icons/chevron-right';
	import { t } from '@luft/i18n';
	import { IconButton, PageStage, TitleBar } from '@luft/ui';
	import { iconOf, isShown, PANELS, titleOf } from '#lib/panels/registry.js';
	import { app } from '#lib/state/app.svelte.js';
	import { hardware } from '#lib/state/hardware.svelte.js';

	const MOUSE_BACK = 3;
	const MOUSE_FORWARD = 4;

	let view = $derived(app.view);
	let present = $derived(hardware.present);
	let panelTitle = $derived(view && present ? titleOf(view.panel, present) : '');

	function navigateWithKeys(event: KeyboardEvent) {
		if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
		event.preventDefault();
		if (event.key === 'ArrowLeft') app.back();
		else app.forward();
	}

	function navigateWithMouse(event: MouseEvent) {
		if (event.button === MOUSE_BACK) app.back();
		else if (event.button === MOUSE_FORWARD) app.forward();
	}
</script>

<svelte:window onkeydown={navigateWithKeys} onmouseup={navigateWithMouse} />

<TitleBar actions={app.page?.actions}>
	{#snippet leading()}
		<IconButton icon={ChevronLeft} label={t('settings-navigate-back')} large disabled={!app.canGoBack} onclick={() => app.back()} />
		<IconButton icon={ChevronRight} label={t('settings-navigate-forward')} large disabled={!app.canGoForward} onclick={() => app.forward()} />
	{/snippet}
	<h1 class="@container ml-2 flex min-w-0 flex-1 items-center gap-2 text-[24px] font-semibold tracking-[-0.015em]">
		{#if app.page && view && present}
			{const Icon = $derived(iconOf(view.panel, present))}
			<button type="button" class="up grid flex-none place-items-center" aria-label={panelTitle} onclick={() => app.leavePages()}>
				<span class="hidden @min-[310px]:block">{panelTitle}</span>
				<span class="grid size-8 place-items-center @min-[310px]:hidden"><Icon size={21} /></span>
			</button>
			<ChevronRight size={14} class="flex-none self-center text-[var(--text-muted)]" />
			<span class="truncate">{app.page.title}</span>
		{:else}
			<span class="truncate">{panelTitle}</span>
		{/if}
	</h1>
</TitleBar>
{#if view && present}
	<PageStage page={view.panel} order={PANELS.indexOf(view.panel)} class="w-full max-w-[780px] gap-7 px-8 pt-1.5 pb-10">
		{#if isShown(view.panel, present)}
			<view.component />
		{:else if view.panel.needs}
			<p class="px-1.5 text-[14px] text-[var(--text-muted)]">{t(view.panel.needs.missing)}</p>
		{/if}
	</PageStage>
{/if}

<style>
	.up {
		font-weight: 500;
		color: var(--text-muted);
		transition: color var(--motion-tap) var(--ease-decelerate);
	}

	.up:hover {
		color: var(--text);
	}
</style>
