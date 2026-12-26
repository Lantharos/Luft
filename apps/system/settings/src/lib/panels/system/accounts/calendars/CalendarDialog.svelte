<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, Dialog, Spinner, Switch, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { CalendarChange, CalendarInfo } from '#lib/bindings.js';
	import { colorChoices, deletable, explain, sourceOf, titleOf } from './calendars';
	import ColorField from './ColorField.svelte';

	interface Props {
		calendar: CalendarInfo;
		onclose: () => void;
	}

	let { calendar, onclose }: Props = $props();

	let name = $state(untrack(() => titleOf(calendar)));
	let problem = $state('');
	let removing = $state(false);
	let deleting = $state(false);

	let subscription = $derived(calendar.source.kind === 'subscription');

	async function change(change: CalendarChange) {
		problem = '';
		await commands.calendarsChange({ calendar: calendar.id, change }).catch((reason) => (problem = explain(reason)));
	}

	function close() {
		const wanted = name.trim();
		if (wanted && wanted !== titleOf(calendar)) void change({ title: wanted });
		onclose();
	}

	async function remove() {
		await commands.calendarsRemove({ calendar: calendar.id });
		onclose();
	}

	async function unsubscribe() {
		removing = true;
		problem = '';
		try {
			await remove();
		} catch (reason) {
			problem = explain(reason);
		}
		removing = false;
	}
</script>

<Dialog title={titleOf(calendar)} description={sourceOf(calendar)} onclose={close}>
	{#if calendar.problem}
		<p class="text-[13px] leading-relaxed text-[var(--danger)]">{explain(calendar.problem)}</p>
	{/if}
	<TextField bind:value={name} label={t('settings-calendars-name')} showLabel onkeydown={(event) => event.key === 'Enter' && close()} />
	<ColorField options={colorChoices(calendar.color)} value={calendar.color} onchange={(color) => change({ color })} />
	<div class="flex items-center justify-between gap-4 pl-1">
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
		{:else if deletable(calendar)}
			<button type="button" class="button danger mr-auto" onclick={() => (deleting = true)}>{t('settings-calendars-delete')}</button>
		{/if}
		<button type="button" class="button primary" onclick={close}>{t('settings-more-done')}</button>
	{/snippet}
</Dialog>

{#if deleting}
	<ConfirmDialog
		title={t('settings-calendars-delete-title', { name: titleOf(calendar) })}
		description={t('settings-calendars-delete-description')}
		action={t('settings-calendars-delete')}
		danger
		run={remove}
		onclose={() => (deleting = false)}
	/>
{/if}
