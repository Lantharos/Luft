<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import type { SettingsGroup } from '#lib/state/gsettings.svelte.js';
	import type { ClockSettings } from './clockSettings';
	import { type WeekStart, useWeekStart, weekdayName } from './weekStart.svelte';

	let { desktop, now }: { desktop: SettingsGroup<ClockSettings>; now: number } = $props();

	const weekStart = useWeekStart();
	const FIRST_DAY: Record<WeekStart, number | null> = { automatic: null, monday: 1, sunday: 0 };

	let formats = $derived([
		{ value: '24h', label: t('settings-datetime-format-24h') },
		{ value: '12h', label: t('settings-datetime-format-12h') }
	]);
	let starts = $derived<{ value: WeekStart; label: string }[]>([
		{ value: 'automatic', label: t('settings-datetime-week-start-automatic') },
		{ value: 'monday', label: t('settings-datetime-week-start-monday') },
		{ value: 'sunday', label: t('settings-datetime-week-start-sunday') }
	]);
	let minute = $derived(Math.floor(now / 60000) * 60000);

	const sample = (format: string) =>
		new Intl.DateTimeFormat(i18n.formats, { hour: 'numeric', minute: '2-digit', hourCycle: format === '12h' ? 'h12' : 'h23' }).format(minute);
	const week = (choice: WeekStart) => {
		const first = FIRST_DAY[choice] ?? weekStart.regional;
		return Array.from({ length: 7 }, (_, index) => weekdayName((first + index) % 7, 'narrow'));
	};
</script>

<div class="grid grid-cols-[2fr_3fr] gap-6">
	<OptionTiles title={t('settings-datetime-time-format')} options={formats} value={desktop.values['clock-format'] ?? '24h'} onchange={(format) => desktop.set('clock-format', format)}>
		{#snippet visual(option)}
			<span class="text-[19px] font-semibold tabular-nums">{sample(option.value)}</span>
		{/snippet}
	</OptionTiles>
	<OptionTiles title={t('settings-datetime-week-start')} options={starts} value={weekStart.choice} onchange={weekStart.choose}>
		{#snippet visual(option)}
			<span class="flex gap-px text-[10.5px] font-medium">
				{#each week(option.value) as day, index (index)}
					<span class={['grid size-[15px] place-items-center rounded-full', index === 0 && 'first']}>{day}</span>
				{/each}
			</span>
		{/snippet}
	</OptionTiles>
</div>

<style>
	.first {
		background: color-mix(in oklab, currentColor 24%, transparent);
		color: var(--text);
	}
</style>
