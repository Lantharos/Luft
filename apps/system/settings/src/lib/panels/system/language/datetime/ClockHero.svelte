<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import { Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Clock } from '#lib/bindings.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import AnalogClock from './AnalogClock.svelte';
	import DateTimeDialog from './DateTimeDialog.svelte';
	import { useWeekStart } from './weekStart.svelte';

	interface Props {
		clock: Clock;
		now: number;
		hour12: boolean;
		seconds: boolean;
	}

	let { clock, now, hour12, seconds }: Props = $props();

	const weekStart = useWeekStart();

	let setting = $state(false);
	let on = $derived(clock.automatic);
	let timeFormat = $derived(
		new Intl.DateTimeFormat(i18n.formats, { timeZone: clock.timezone, hour: 'numeric', minute: '2-digit', second: seconds ? '2-digit' : undefined, hourCycle: hour12 ? 'h12' : 'h23' })
	);
	let dateFormat = $derived(new Intl.DateTimeFormat(i18n.formats, { timeZone: clock.timezone, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }));

	async function toggle(enabled: boolean) {
		on = enabled;
		await commands.datetimeSetAutomatic({ enabled }).catch(() => (on = !enabled));
	}
</script>

<Hero class="flex items-center gap-6 px-6! py-[22px]! [--span:4]">
	<AnalogClock zone={clock.timezone} {now} />
	<div class="flex min-w-0 flex-1 flex-col items-start gap-0.5">
		<span class="max-w-full truncate text-[44px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{timeFormat.format(now)}</span>
		<span class="max-w-full truncate text-[14px] text-[var(--text-muted)]">{dateFormat.format(now)}</span>
		<div class="mt-3 flex flex-wrap items-center gap-3">
			{#if clock.canAutomatic}
				<label class="flex items-center gap-2.5 text-[13px] text-[var(--text-soft)]">
					<Switch label={t('settings-datetime-automatic')} checked={on} onchange={toggle} />
					{t('settings-datetime-automatic')}
				</label>
			{/if}
			{#if !on}
				<button type="button" class="button" onclick={() => (setting = true)}>{t('settings-datetime-set-title')}</button>
			{/if}
		</div>
	</div>
</Hero>

{#if setting}
	<DateTimeDialog zone={clock.timezone} {hour12} firstWeekday={weekStart.firstDay} onclose={() => (setting = false)} />
{/if}
