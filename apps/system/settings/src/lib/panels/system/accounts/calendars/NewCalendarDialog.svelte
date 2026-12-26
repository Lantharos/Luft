<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, Spinner, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { CalendarInfo } from '#lib/bindings.js';
	import { explain, namedColors, unusedColor } from './calendars';
	import ColorField from './ColorField.svelte';

	interface Props {
		calendars: CalendarInfo[];
		onclose: () => void;
	}

	let { calendars, onclose }: Props = $props();

	let title = $state('');
	let color = $state(untrack(() => unusedColor(calendars)));
	let creating = $state(false);
	let problem = $state('');

	let named = $derived(title.trim().length > 0);

	function focus(field: HTMLElement) {
		requestAnimationFrame(() => field.querySelector('input')?.focus());
	}

	async function create() {
		if (!named || creating) return;
		creating = true;
		problem = '';
		try {
			await commands.calendarsCreate({ title: title.trim(), color });
			onclose();
		} catch (reason) {
			problem = explain(reason);
		}
		creating = false;
	}
</script>

<Dialog title={t('settings-calendars-new')} {onclose}>
	<div {@attach focus}>
		<TextField bind:value={title} label={t('settings-calendars-name')} showLabel onkeydown={(event) => event.key === 'Enter' && void create()} />
	</div>
	<ColorField options={namedColors()} value={color} onchange={(chosen) => (color = chosen)} />
	{#if problem}
		<p class="text-[12.5px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-accounts-cancel')}</button>
		<button type="button" class="button primary" disabled={!named || creating} onclick={create}>{#if creating}<Spinner />{/if}{t('settings-calendars-create')}</button>
	{/snippet}
</Dialog>
