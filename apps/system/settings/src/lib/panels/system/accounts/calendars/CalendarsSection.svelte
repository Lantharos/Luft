<script lang="ts">
	import { onDestroy } from 'svelte';
	import Link from '@luft/symbols/icons/link';
	import { t } from '@luft/i18n';
	import { ActionRow, Row, Section, Switch } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { CalendarInfo } from '#lib/bindings.js';
	import CalendarDialog from './CalendarDialog.svelte';
	import { sourceOf, titleOf } from './calendars';
	import SubscribeDialog from './SubscribeDialog.svelte';

	let calendars = $state<CalendarInfo[] | undefined>();
	let opened = $state<string | null>(null);
	let subscribing = $state(false);

	let open = $derived(calendars?.find((calendar) => calendar.id === opened));

	const stop = events.calendarsChanged((next) => (calendars = next));
	onDestroy(stop);

	void commands.calendars().then((next) => (calendars = next), () => (calendars = undefined));
</script>

{#if calendars}
	<Section title={t('settings-calendars')}>
		{#each calendars as calendar (calendar.id)}
			<Row title={titleOf(calendar)} description={calendar.problem ?? sourceOf(calendar)} onclick={() => (opened = calendar.id)} truncate>
				<span class="dot" style:background={calendar.color}></span>
				<Switch label={titleOf(calendar)} checked={calendar.shown} onchange={(shown) => commands.calendarsChange({ calendar: calendar.id, change: { shown } })} />
			</Row>
		{/each}
		<ActionRow title={t('settings-calendars-subscribe')} icon={Link} onclick={() => (subscribing = true)} />
	</Section>
{/if}

{#if open}
	<CalendarDialog calendar={open} onclose={() => (opened = null)} />
{/if}

{#if subscribing}
	<SubscribeDialog onclose={() => (subscribing = false)} />
{/if}

<style>
	.dot {
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 999px;
	}
</style>
