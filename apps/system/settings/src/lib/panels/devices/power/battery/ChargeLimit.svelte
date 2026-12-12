<script lang="ts">
	import BatteryCharging from '@luft/symbols/icons/battery-charging';
	import Heart from '@luft/symbols/icons/heart';
	import { t } from '@luft/i18n';
	import Card from '#lib/components/cards/Card.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { commands } from '#lib/bindings.js';
	import type { ChargeLimit } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';

	let { limit }: { limit: ChargeLimit } = $props();

	let pending = $state<boolean | null>(null);
	let failed = $state(false);

	let enabled = $derived(pending ?? limit.enabled);
	let description = $derived.by(() => {
		if (failed) return t('settings-power-limit-failed');
		if (limit.elsewhere) {
			if (limit.applied === null) return t('settings-power-limit-elsewhere-off');
			const level = { level: percent(limit.applied / 100) };
			return enabled ? t('settings-power-limit-elsewhere-changed', level) : t('settings-power-limit-elsewhere-on', level);
		}
		if (limit.stopsAt === null) return enabled ? t('settings-power-limit-automatic') : t('settings-power-limit-description');
		const level = { level: percent(limit.stopsAt / 100) };
		return enabled ? t('settings-power-limit-stops-at', level) : t('settings-power-limit-description-at', level);
	});

	$effect(() => {
		if (pending === limit.enabled) pending = null;
	});

	async function toggle(on: boolean) {
		pending = on;
		failed = false;
		try {
			await commands.powerSetChargeLimit({ enabled: on });
		} catch {
			pending = null;
			failed = true;
		}
	}
</script>

{#if limit.adjustable}
	<ToggleTile title={t('settings-power-limit')} {description} icon={Heart} checked={enabled} onchange={toggle} />
{:else if limit.applied !== null}
	<Card title={t('settings-power-limit-applied', { level: percent(limit.applied / 100) })} icon={BatteryCharging}>
		<span class="text-[13px] text-[var(--text-muted)]">{t('settings-power-limit-applied-description')}</span>
	</Card>
{/if}
