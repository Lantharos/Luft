<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, Spinner, Switch, TextField } from '@luft/ui';
	import Swatches from '#lib/components/pickers/Swatches.svelte';
	import { commands } from '#lib/bindings.js';
	import type { CalendarChange, CalendarInfo } from '#lib/bindings.js';
	import { colorChoices, sourceOf, titleOf } from './calendars';

	interface Props {
		calendar: CalendarInfo;
		onclose: () => void;
	}

	let { calendar, onclose }: Props = $props();

	let name = $state(untrack(() => titleOf(calendar)));
	let problem = $state('');
	let removing = $state(false);

	let subscription = $derived(calendar.source.kind === 'subscription');
	let colors = $derived(colorChoices(calendar.color));

	async function change(change: CalendarChange) {
		problem = '';
		await commands.calendarsChange({ calendar: calendar.id, change }).catch((reason) => (problem = String(reason)));
	}

	function close() {
		const wanted = name.trim();
		if (wanted && wanted !== titleOf(calendar)) void change({ title: wanted });
		onclose();
	}

	async function unsubscribe() {
		removing = true;
		problem = '';
		try {
			await commands.calendarsRemove({ calendar: calendar.id });
			onclose();
		} catch (reason) {
			problem = String(reason);
		}
		removing = false;
	}
</script>

<Dialog title={titleOf(calendar)} description={sourceOf(calendar)} onclose={close}>
	{#if calendar.problem}
		<p class="text-[13px] leading-relaxed text-[var(--danger)]">{calendar.problem}</p>
	{/if}
	<TextField bind:value={name} label={t('settings-calendars-name')} showLabel onkeydown={(event) => event.key === 'Enter' && close()} />
	<div class="flex flex-col gap-2.5">
		<span class="text-[13px] text-[var(--text-muted)]">{t('settings-calendars-color')}</span>
		<Swatches
			label={t('settings-calendars-color')}
			options={colors}
			value={calendar.color}
			onchange={(color) => change({ color })}
		/>
	</div>
	<div class="flex items-center justify-between gap-4">
		<span class="text-[14px]">{t('settings-calendars-show')}</span>
		<Switch label={t('settings-calendars-show')} checked={calendar.shown} onchange={(shown) => change({ shown })} />
	</div>
	{#if problem}
		<p class="text-[12.5px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		{#if subscription}
			<button type="button" class="button danger mr-auto" disabled={removing} onclick={unsubscribe}>
				{#if removing}<Spinner />{/if}{t('settings-calendars-unsubscribe')}
			</button>
		{/if}
		<button type="button" class="button primary" onclick={close}>{t('settings-more-done')}</button>
	{/snippet}
</Dialog>
