<script lang="ts">
	import Info from '@luft/symbols/icons/info';
	import { t } from '@luft/i18n';
	import { IconButton, Spinner } from '@luft/ui';
	import type { BluetoothDevice } from '#lib/bindings.js';
	import TintedIcon from '#lib/components/tiles/TintedIcon.svelte';
	import { KIND_ICONS } from './kinds';

	interface Props {
		device: BluetoothDevice;
		status?: string;
		alert: boolean;
		busy: boolean;
		disabled: boolean;
		ontoggle: () => void;
		oninspect: () => void;
	}

	let { device, status, alert, busy, disabled, ontoggle, oninspect }: Props = $props();
</script>

<div class="tile" class:connected={device.connected}>
	<button type="button" class="main" {disabled} onclick={ontoggle}>
		<TintedIcon icon={KIND_ICONS[device.kind]} tint={device.connected ? 'connections' : null} size={24} />
		<span class="flex min-w-0 flex-col">
			<span class="truncate text-[14px] font-medium">{device.name}</span>
			{#if status}
				<span class={['truncate text-[12.5px]', alert ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]']}>{status}</span>
			{/if}
		</span>
	</button>
	{#if busy}
		<Spinner size={16} />
	{/if}
	<IconButton icon={Info} label={t('settings-bluetooth-details')} onclick={oninspect} />
</div>

<style>
	.tile {
		display: flex;
		min-width: 0;
		height: 68px;
		align-items: center;
		gap: 6px;
		padding-right: 10px;
		border-radius: 16px;
		background: var(--card);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.tile:hover {
		background: var(--card-hover);
	}

	.main {
		display: flex;
		min-width: 0;
		height: 100%;
		flex: 1;
		align-items: center;
		gap: 12px;
		padding-left: 14px;
		text-align: left;
	}

	.main:disabled {
		opacity: 0.45;
	}
</style>
