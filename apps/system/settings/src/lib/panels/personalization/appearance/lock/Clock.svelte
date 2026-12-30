<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Slider } from '@luft/ui';
	import ColorPicker from '#lib/components/pickers/color/ColorPicker.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { percent } from '#lib/format.js';
	import { labels, faces, type Face, type Lock } from './lock.svelte';

	let { lock }: { lock: Lock } = $props();
	let picker = $state<HTMLElement | null>(null);
	let settings = $derived(lock.value);
	let options = $derived((Object.keys(faces) as Face[]).map(value => ({ value, label: t(labels[value]) })));
	let color = $derived(settings['lock-screen-clock-color']);
</script>

<OptionTiles title={t('settings-lock-style')} {options} value={settings['lock-screen-clock']} onchange={(face) => lock.set('lock-screen-clock', face)}>
	{#snippet visual(option)}
		{const face = $derived(faces[option.value])}
		<span class="sample" style:font-family={face.family} style:font-weight={face.weight} style:letter-spacing="{face.tracking}em"
			style:font-size="{face.height * 0.77}px">{option.value === 'stacked' ? '10\n24' : '10:24'}</span>
	{/snippet}
</OptionTiles>

<Section>
	<Row title={t('settings-lock-size')}>
		<span class="text-[var(--text-muted)] tabular-nums">{percent(lock.size ?? settings['lock-screen-clock-size'])}</span>
		{#snippet below()}
			<Slider label={t('settings-lock-size')} value={settings['lock-screen-clock-size']} min={0.3} max={1} step={0.05} format={percent}
				oninput={(value) => lock.size = value === settings['lock-screen-clock-size'] ? null : value}
				onchange={(value) => {
					lock.size = null;
					void lock.set('lock-screen-clock-size', value);
				}} />
		{/snippet}
	</Row>
	<Row title={t('settings-lock-color')}>
		<button type="button" class="button" aria-pressed={!color} disabled={!color} onclick={() => lock.set('lock-screen-clock-color', '')}>
			{t('settings-lock-auto')}
		</button>
		<button type="button" class="button" onclick={(event) => picker = event.currentTarget}>
			<span class="size-4 rounded-full shadow-[inset_0_0_0_1px_var(--hairline)]" style:background={color || 'var(--text)'}></span>
			{t('settings-lock-custom')}
		</button>
	</Row>
	<Row title={t('settings-lock-date')}>
		<Segmented label={t('settings-lock-date')} options={[
			{ value: 'above', label: t('settings-lock-date-above') },
			{ value: 'below', label: t('settings-lock-date-below') }
		]} value={settings['lock-screen-date']} onchange={(position) => lock.set('lock-screen-date', position)} />
	</Row>
</Section>

{#if picker}
	<ColorPicker anchor={picker} label={t('settings-lock-color')} color={color || '#f8f5eb'} chroma={{ min: 0, max: 0.25 }}
		onpick={(next) => lock.set('lock-screen-clock-color', next)} onclose={() => picker = null} />
{/if}

<style>
	.sample {
		white-space: pre;
		line-height: 0.77;
		font-variant-numeric: tabular-nums;
	}
</style>
