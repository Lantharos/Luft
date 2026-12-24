<script lang="ts">
	import Lock from '@luft/symbols/icons/lock';
	import LockKeyhole from '@luft/symbols/icons/lock-keyhole';
	import { t } from '@luft/i18n';
	import { errorText } from '@luft/ui';
	import type { Disk } from '#lib/bindings.js';
	import Meter from '#lib/components/cards/Meter.svelte';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import { cancelEncryption, restart } from '../api';
	import { encryptionSummary } from './describe';
	import TurnOnDialog from './TurnOnDialog.svelte';

	let { disk, withoutKey }: { disk: Disk; withoutKey: boolean } = $props();

	let required = $derived(policy.current?.encryption.required || policy.current?.encryption['recovery-key-required'] || policy.current?.encryption['trusted-startup-required']);
	let turningOn = $state(false);
	let progress = $derived.by(() => {
		if (disk.encrypting === 'encrypting' || disk.encrypting === 'waiting') return disk.progress;
		if (disk.newKey === 'underway') return disk.newKeyProgress;
		return null;
	});
	let busy = $state(false);
	let error = $state('');

	async function attempt(action: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await action();
		} catch (reason) {
			error = errorText(reason);
		}
		busy = false;
	}
</script>

<StateHero title={t('settings-encryption')} detail={encryptionSummary(disk, withoutKey)} icon={LockKeyhole} tint="protection">
	{#snippet trailing()}
		{#if required && disk.encrypted}
			<span class="flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]"><Lock size={12} />{disk.encryptionCompliant ? t('ui-row-managed') : t('settings-encryption-pending')}</span>
		{:else if disk.encrypting === 'after-restart'}
			{#if !required}
				<button type="button" class="button" disabled={busy} onclick={() => attempt(cancelEncryption)}>{t('settings-encryption-dont-encrypt')}</button>
			{/if}
			<button type="button" class="button primary" disabled={busy} onclick={() => attempt(restart)}>{t('settings-protection-restart')}</button>
		{:else if disk.encrypting === 'no' && !disk.encrypted && disk.canEncrypt}
			<button type="button" class="button primary" onclick={() => (turningOn = true)}>{t('settings-encryption-turn-on')}</button>
		{/if}
	{/snippet}
	{#if progress !== null}
		<Meter level={progress} />
	{/if}
</StateHero>

{#if error}
	<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{error}</p>
{/if}

{#if turningOn}
	<TurnOnDialog {disk} onclose={() => (turningOn = false)} />
{/if}
