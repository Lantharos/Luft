<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Switch, errorText } from '@luft/ui';
	import { untrack } from 'svelte';
	import { commands, type Machine } from '#lib/bindings.js';
	import Limits from './Limits.svelte';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		machine: Machine;
		onclose: () => void;
	}

	let { machine, onclose }: Props = $props();

	let limits = $state(untrack(() => machine.limits));
	let fresh = $state(untrack(() => machine.fresh));
	let seamless = $state(untrack(() => machine.seamless));
	let busy = $state(false);
	let error = $state('');

	let off = $derived(machine.state === 'off');
	let limitsChanged = $derived(
		limits.processors !== machine.limits.processors || JSON.stringify(limits.memory) !== JSON.stringify(machine.limits.memory)
	);
	let changed = $derived(limitsChanged || fresh !== machine.fresh || seamless !== machine.seamless);

	async function save() {
		busy = true;
		error = '';
		try {
			await commands.change({
				id: machine.id,
				change: {
					limits: limitsChanged ? limits : null,
					fresh: fresh !== machine.fresh ? fresh : null,
					seamless: seamless !== machine.seamless ? seamless : null
				}
			});
			onclose();
		} catch (reason) {
			error = errorText(reason);
			busy = false;
		}
	}
</script>

<Dialog title={t('terrarium-settings-title', { name: machine.name })} {onclose}>
	<div class="flex flex-col">
		<Limits bind:limits memoryFixed={!off} />
		<SettingRow label={t('terrarium-fresh')}>
			<Switch label={t('terrarium-fresh')} checked={fresh} disabled={!off} onchange={(checked) => (fresh = checked)} />
		</SettingRow>
		{#if machine.kind === 'windows'}
			<SettingRow label={t('terrarium-seamless')}>
				<Switch label={t('terrarium-seamless')} checked={seamless} onchange={(checked) => (seamless = checked)} />
			</SettingRow>
			{#if machine.graphics === 'accelerated'}
				<SettingRow label={t('terrarium-graphics')}>
					<span class="text-[var(--text-muted)]">{t('terrarium-graphics-on')}</span>
				</SettingRow>
			{/if}
		{/if}
	</div>
	{#if !off}
		<p class="mt-2 text-[13px] text-[var(--text-muted)]">{t('terrarium-settings-off')}</p>
	{/if}
	{#if error}
		<p class="mt-2 text-[13px] text-[var(--danger)]" data-selectable>{error}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('terrarium-cancel')}</button>
		<button type="button" class="button primary" disabled={!changed || busy} onclick={save}>{t('terrarium-save')}</button>
	{/snippet}
</Dialog>
