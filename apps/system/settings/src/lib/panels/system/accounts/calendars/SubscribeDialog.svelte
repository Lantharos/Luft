<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Spinner, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { explain } from './calendars';

	interface Props {
		onclose: () => void;
	}

	let { onclose }: Props = $props();

	let url = $state('');
	let title = $state('');
	let subscribing = $state(false);
	let problem = $state('');

	async function subscribe() {
		if (!url.trim()) {
			problem = t('settings-calendars-error-address');
			return;
		}
		subscribing = true;
		problem = '';
		try {
			await commands.calendarsSubscribe({ url: url.trim(), title: title.trim() }, { timeoutMs: 60_000 });
			onclose();
		} catch (reason) {
			problem = explain(reason);
		}
		subscribing = false;
	}

	const submit = (event: KeyboardEvent) => event.key === 'Enter' && void subscribe();
</script>

<Dialog title={t('settings-calendars-subscription')} description={t('settings-calendars-subscription.description')} {onclose}>
	<TextField bind:value={url} label={t('settings-calendars-address')} showLabel placeholder="webcal://example.com/calendar.ics" type="url" inputmode="url" onkeydown={submit} />
	<TextField bind:value={title} label={t('settings-calendars-name')} showLabel placeholder={t('settings-calendars-name-placeholder')} onkeydown={submit} />
	{#if problem}
		<p class="text-[12.5px] leading-relaxed text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-accounts-cancel')}</button>
		<button type="button" class="button primary" disabled={subscribing} onclick={subscribe}>{#if subscribing}<Spinner />{/if}{t('settings-calendars-subscribe-confirm')}</button>
	{/snippet}
</Dialog>
