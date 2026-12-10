<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Select, Switch } from '@luft/ui';
	import type { Displays } from '#lib/bindings.js';
	import { commonResolutions, mirror, modeOf, monitorOf, pickMode, refreshRates, reshape, resolutions, setEnabled, setPrimary, type Draft, type Output } from '../config';

	interface Props {
		displays: Displays;
		draft: Draft;
		output: Output;
	}

	let { displays, draft, output }: Props = $props();

	let monitor = $derived(monitorOf(displays, output.connector));
	let mode = $derived(modeOf(displays, output));
	let several = $derived(displays.monitors.length > 1 && !draft.mirrored);
	let enabledCount = $derived(draft.outputs.filter((other) => other.enabled).length);
	let sizes = $derived(draft.mirrored ? commonResolutions(displays) : resolutions(monitor.modes));
	let rates = $derived(refreshRates(monitor, mode));

	function setSize(key: string) {
		const size = sizes.find((option) => option.value === key)!.size;
		if (draft.mirrored) return mirror(displays, draft, size);
		reshape(displays, draft, output, (changed) => {
			const next = pickMode(monitor, size, mode.refresh, mode.variable);
			changed.mode = next.id;
			if (!next.scales.includes(changed.scale)) changed.scale = next.preferredScale;
		});
	}
</script>

{#if several}
	<Row title={t('settings-display-use')}>
		<Switch
			label={t('settings-display-use')}
			checked={output.enabled}
			disabled={output.enabled && enabledCount === 1}
			onchange={(on) => setEnabled(displays, draft, output, on)}
		/>
	</Row>
{/if}
{#if output.enabled}
	{#if several && enabledCount > 1}
		<Row title={t('settings-display-main')} description={t('settings-display-main-description')}>
			<Switch label={t('settings-display-main')} checked={output.primary} disabled={output.primary} onchange={() => setPrimary(draft, output)} />
		</Row>
	{/if}
	<Row title={t('settings-display-resolution-title')}>
		<Select label={t('settings-display-resolution-title')} options={sizes} value="{mode.width}x{mode.height}" onchange={setSize} />
	</Row>
	{#if !draft.mirrored && rates.length > 1}
		<Row title={t('settings-display-refresh-rate-title')}>
			<Select
				label={t('settings-display-refresh-rate-title')}
				options={rates}
				value={rates.find((rate) => Math.abs(rate.value - mode.refresh) < 0.01)?.value ?? mode.refresh}
				onchange={(rate) => (output.mode = pickMode(monitor, mode, rate, mode.variable).id)}
			/>
		</Row>
	{/if}
{/if}
