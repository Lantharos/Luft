<script lang="ts">
	import CircuitBoard from '@luft/symbols/icons/circuit-board';
	import { t } from '@luft/i18n';
	import { bytes, Spinner } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Activity, Firmware } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { percent } from '#lib/format.js';

	let { devices, activity }: { devices: Firmware[]; activity: Activity } = $props();

	let error = $state<string | null>(null);

	const busy = $derived(activity.running !== null);

	async function install(device: Firmware) {
		error = null;
		await commands.updatesFirmwareInstall({ id: device.id }).catch((reason) => (error = String(reason)));
	}
</script>

<Group title={t('settings-updates-firmware')}>
	<Dash>
		{#each devices as device (device.id)}
			{const installing = $derived(activity.running === 'firmware' && activity.target === device.id)}
			<Card title={device.vendor ? `${device.vendor} ${device.name}` : device.name} icon={CircuitBoard} span={3}>
				<BigValue value={device.current ? `${device.current} → ${device.version}` : device.version} size="medium" />
				<span class="truncate text-[13px] text-[var(--text-muted)]">
					{[device.size ? bytes(device.size) : null, device.restart ? t('settings-updates-firmware-restart') : null].filter(Boolean).join(' · ')}
				</span>
				<div class="mt-auto flex items-center gap-2 pt-1 text-[13px] text-[var(--text-muted)]">
					{#if installing}
						{#if activity.progress?.fraction != null}
							<span class="tabular-nums">{percent(activity.progress.fraction)}</span>
						{:else}
							<Spinner />{t('settings-updates-firmware-installing')}
						{/if}
					{:else}
						<button type="button" class="button" disabled={busy} onclick={() => install(device)}>{t('settings-updates-firmware-update')}</button>
					{/if}
				</div>
			</Card>
		{/each}
	</Dash>
	{#if error}
		<div class="flex flex-col px-2 text-[13px] text-[var(--danger)]">
			<span class="font-medium">{t('settings-updates-firmware-failed')}</span>
			<span>{error}</span>
		</div>
	{/if}
</Group>
