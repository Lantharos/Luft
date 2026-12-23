<script lang="ts">
	import { appWindow } from '@lantharos/sabine';
	import Minimize from '@luft/symbols/icons/window-minimize';
	import Maximize from '@luft/symbols/icons/window-maximize';
	import Restore from '@luft/symbols/icons/window-restore';
	import Close from '@luft/symbols/icons/window-close';
	import { t } from '@luft/i18n';
	import { controlRegions } from './controlRegions';

	interface Props {
		minimizable?: boolean;
		maximizable?: boolean;
		closable?: boolean;
		onclose?: () => void;
	}

	let { minimizable = true, maximizable = true, closable = true, onclose }: Props = $props();

	let maximized = $state(appWindow.maximized);

	$effect(() => {
		if (maximizable) return appWindow.onStateChanged((state) => (maximized = state.maximized));
	});

	let native = $derived(
		(['minimize', 'maximize', 'close'] as const).filter((action) => ({ minimize: minimizable, maximize: maximizable, close: closable && !onclose })[action])
	);
</script>

<div class="flex items-center" data-no-drag {@attach controlRegions(native)}>
	{#if minimizable}
		<button type="button" class="window-control" data-action="minimize" aria-label={t('ui-window-minimize')} onclick={() => appWindow.minimize()}>
			<Minimize size={16} />
		</button>
	{/if}
	{#if maximizable}
		<button type="button" class="window-control" data-action="maximize" aria-label={maximized ? t('ui-window-restore') : t('ui-window-maximize')} onclick={() => appWindow.toggleMaximize()}>
			{#if maximized}
				<Restore size={16} />
			{:else}
				<Maximize size={16} />
			{/if}
		</button>
	{/if}
	<button type="button" class="window-control" data-action="close" aria-label={t('ui-window-close')} disabled={!closable} onclick={onclose ?? (() => appWindow.close())}>
		<Close size={16} />
	</button>
</div>
