<script lang="ts">
	import { t } from '@luft/i18n';
	import Globe from '@luft/symbols/icons/globe';
	import { Switch } from '@luft/ui';
	import type { Clock, Zone } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import TimeZoneDialog from './TimeZoneDialog.svelte';
	import { city, country, offsetLabel, offsetMinutes } from './zones';

	interface Props {
		clock: Clock;
		zones: Zone[];
		now: number;
		hour12: boolean;
	}

	let { clock, zones, now, hour12 }: Props = $props();

	const datetime = useSettings<{ 'automatic-timezone': boolean }>('org.gnome.desktop.datetime', ['automatic-timezone']);
	const location = useSettings<{ enabled: boolean }>('org.gnome.system.location', ['enabled']);

	let choosing = $state(false);

	let zone = $derived(clock.timezone);
	let managed = $derived(policy.current?.region['time-zone'] != null);
	let automatic = $derived(datetime.values['automatic-timezone'] ?? false);
	let minute = $derived(Math.floor(now / 60000) * 60000);
	let offset = $derived(offsetLabel(offsetMinutes(zone, minute)));
	let place = $derived(country(zones.find((entry) => entry.id === zone)?.country ?? null));
</script>

<Card title={t('settings-datetime-zone')} icon={Globe} span={2} onclick={automatic || managed ? undefined : () => (choosing = true)}>
	<div class="flex min-w-0 flex-col">
		<BigValue value={city(zone)} size="medium" />
		<span class="truncate text-[13px] text-[var(--text-muted)]">{place ? t('settings-datetime-zone-description', { place, offset }) : offset}</span>
	</div>
	<label class="mt-auto flex items-center gap-2.5 text-[13px] text-[var(--text-soft)]">
		<Switch label={t('settings-datetime-automatic-zone')} checked={automatic} disabled={managed} onchange={(on) => datetime.set('automatic-timezone', on)} />
		<span class="truncate">{automatic && !location.values.enabled ? t('settings-datetime-automatic-zone-location-off') : t('settings-datetime-follow-location')}</span>
	</label>
</Card>

{#if choosing}
	<TimeZoneDialog {zones} current={zone} {minute} {hour12} onclose={() => (choosing = false)} />
{/if}
