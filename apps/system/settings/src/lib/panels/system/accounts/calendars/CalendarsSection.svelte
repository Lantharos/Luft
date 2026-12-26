<script lang="ts">
	import { onDestroy } from 'svelte';
	import Link from '@luft/symbols/icons/link';
	import { t } from '@luft/i18n';
	import { Row, Section, Switch } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { CalendarInfo } from '#lib/bindings.js';
	import Group from '#lib/components/cards/Group.svelte';
	import HeadButton from '#lib/components/cards/HeadButton.svelte';
	import CalendarDialog from './CalendarDialog.svelte';
	import { explain, sourceOf, titleOf } from './calendars';
	import NewCalendarDialog from './NewCalendarDialog.svelte';
	import SubscribeDialog from './SubscribeDialog.svelte';

	let calendars = $state<CalendarInfo[] | undefined>();
	let opened = $state<string | null>(null);
	let creating = $state(false);
	let subscribing = $state(false);

	let open = $derived(calendars?.find((calendar) => calendar.id === opened));

	const stop = events.calendarsChanged((next) => (calendars = next));
	onDestroy(stop);

	void commands.calendars().then((next) => (calendars = next), () => (calendars = undefined));
</script>

{#if calendars}
	<Group title={t('settings-calendars')}>
		{#snippet action()}
			<HeadButton label={t('settings-calendars-new-open')} onclick={() => (creating = true)} />
			<HeadButton label={t('settings-calendars-subscribe')} icon={Link} onclick={() => (subscribing = true)} />
		{/snippet}
		<Section>
			{#each calendars as calendar (calendar.id)}
				<Row title={titleOf(calendar)} description={calendar.problem ? explain(calendar.problem) : sourceOf(calendar)} onclick={() => (opened = calendar.id)} truncate>
					<span class="dot" style:background={calendar.color}></span>
					<Switch label={titleOf(calendar)} checked={calendar.shown} onchange={(shown) => commands.calendarsChange({ calendar: calendar.id, change: { shown } })} />
				</Row>
			{/each}
		</Section>
	</Group>
{/if}

{#if open}
	<CalendarDialog calendar={open} onclose={() => (opened = null)} />
{/if}

{#if creating && calendars}
	<NewCalendarDialog {calendars} onclose={() => (creating = false)} />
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
