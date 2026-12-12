<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import Calendar from '@luft/symbols/icons/calendar';
	import Clock from '@luft/symbols/icons/clock';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import type { SettingsGroup } from '#lib/state/gsettings.svelte.js';
	import type { ClockSettings } from './clockSettings';

	let { desktop, now, hour12 }: { desktop: SettingsGroup<ClockSettings>; now: number; hour12: boolean } = $props();

	let seconds = $derived(desktop.values['clock-show-seconds'] ?? false);
	let weekday = $derived(desktop.values['clock-show-weekday'] ?? false);
	let preview = $derived(
		new Intl.DateTimeFormat(i18n.formats, {
			weekday: weekday ? 'short' : undefined,
			hour: 'numeric',
			minute: '2-digit',
			second: seconds ? '2-digit' : undefined,
			hourCycle: hour12 ? 'h12' : 'h23'
		}).format(now)
	);
</script>

<Group title={t('settings-datetime-clock')}>
	<Dash>
		<div class="taskbar" style:--span={2}>
			<span class="truncate tabular-nums">{preview}</span>
		</div>
		<ToggleTile title={t('settings-datetime-seconds')} icon={Clock} span={2} checked={seconds} onchange={(on) => desktop.set('clock-show-seconds', on)} />
		<ToggleTile title={t('settings-datetime-weekday')} icon={Calendar} span={2} checked={weekday} onchange={(on) => desktop.set('clock-show-weekday', on)} />
	</Dash>
</Group>

<style>
	.taskbar {
		display: flex;
		min-height: 60px;
		align-items: center;
		justify-content: flex-end;
		padding: 0 20px;
		border-radius: 18px;
		background: color-mix(in oklab, var(--ink) 7%, transparent);
		font-size: 14px;
		font-weight: 500;
	}
</style>
