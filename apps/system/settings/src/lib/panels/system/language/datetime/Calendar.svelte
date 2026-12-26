<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import ChevronLeft from '@luft/symbols/icons/chevron-left';
	import ChevronRight from '@luft/symbols/icons/chevron-right';

	import { weekdayName } from './weekStart.svelte';

	interface Props {
		firstWeekday: number;
		year: number;
		month: number;
		day: number;
		onselect: (year: number, month: number, day: number) => void;
	}

	let { firstWeekday, year, month, day, onselect }: Props = $props();

	let monthTitle = $derived(new Intl.DateTimeFormat(i18n.formats, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
	let weekdays = $derived(Array.from({ length: 7 }, (_, index) => weekdayName((firstWeekday + index) % 7, 'narrow')));

	let shift = $state(0);

	let shown = $derived.by(() => {
		const index = year * 12 + month - 1 + shift;
		return { year: Math.floor(index / 12), month: (index % 12) + 1 };
	});
	let leading = $derived((new Date(Date.UTC(shown.year, shown.month - 1, 1)).getUTCDay() - firstWeekday + 7) % 7);
	let length = $derived(new Date(Date.UTC(shown.year, shown.month, 0)).getUTCDate());

	function select(chosen: number) {
		shift = 0;
		onselect(shown.year, shown.month, chosen);
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center justify-between">
		<button type="button" class="plain-button nav" aria-label={t('settings-datetime-previous-month')} onclick={() => (shift -= 1)}>
			<ChevronLeft size={18} />
		</button>
		<span class="text-[14px] font-semibold">{monthTitle.format(Date.UTC(shown.year, shown.month - 1, 1))}</span>
		<button type="button" class="plain-button nav" aria-label={t('settings-datetime-next-month')} onclick={() => (shift += 1)}>
			<ChevronRight size={18} />
		</button>
	</div>
	<div class="grid grid-cols-7 gap-1 text-center">
		{#each weekdays as weekday, index (index)}
			<span class="py-1 text-[12px] font-medium text-[var(--text-muted)]">{weekday}</span>
		{/each}
		{#each { length: leading }, index (index)}
			<span></span>
		{/each}
		{#each { length }, index (index)}
			{const date = $derived(index + 1)}
			<button
				type="button"
				class={['date', { selected: shown.year === year && shown.month === month && date === day }]}
				onclick={() => select(date)}
			>
				{date}
			</button>
		{/each}
	</div>
</div>

<style>
	.nav {
		min-height: 32px;
		width: 32px;
		padding: 0;
	}

	.date {
		height: 36px;
		border-radius: var(--radius-pill);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate), color var(--motion-tap) var(--ease-decelerate);
	}

	.date:hover {
		background: var(--surface-hover);
		color: var(--text);
	}

	.date.selected {
		background: var(--accent);
		color: var(--accent-text);
		font-weight: 600;
	}
</style>
