<script lang="ts">
	import KeyRound from '@luft/symbols/icons/key-round';
	import Microchip from '@luft/symbols/icons/microchip';
	import RectangleEllipsis from '@luft/symbols/icons/rectangle-ellipsis';
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText, RecoveryKeyDialog } from '@luft/ui';
	import type { Trust } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { withoutKeySentence } from '../../secureboot/describe';
	import { acceptSecureBootChange, printRecoveryKey, removeTpmUnlock, replaceRecoveryKey, saveRecoveryKey, setUpTpmUnlock, showRecoveryKey } from '../../api';
	import CheckKeyDialog from './CheckKeyDialog.svelte';
	import TpmDialog, { type TpmMode } from './TpmDialog.svelte';
	import { withUnlock } from './unlock.svelte';

	type Open = { kind: 'removeTpm' | 'removePin' | 'replaceKey' | 'checkKey' } | { kind: 'tpm'; mode: TpmMode } | { kind: 'key'; key: string; fresh: boolean; description?: string };

	let { trust }: { trust: Trust } = $props();

	let open = $state<Open | null>(null);
	let busy = $state(false);
	let error = $state('');

	let disk = $derived(trust.disk);
	let tpmUnlocks = $derived(disk.unlock.includes('tpm'));
	let pinSet = $derived(disk.unlock.includes('pin'));

	let chipDetail = $derived.by(() => {
		if (tpmUnlocks) return t('settings-encryption-chip-unlock-on');
		if (trust.secureBoot !== 'on') return t('settings-encryption-chip-needs-secure-boot');
		return t('settings-encryption-chip-unlock-off');
	});

	let alert = $derived.by(() => {
		if (!tpmUnlocks) return null;
		if (trust.startup.withoutKey)
			return {
				title: t('settings-security-secure-boot-unfinished'),
				description: withoutKeySentence(disk),
				action: t('settings-protection-set-up'),
				run: () => (app.section = 'secure-boot')
			};
		if (disk.secureBootChanged)
			return {
				title: t('settings-encryption-starts-differently'),
				description: t('settings-encryption-starts-differently-description'),
				action: t('settings-encryption-confirm'),
				run: () => attempt(acceptSecureBootChange)
			};
		if (disk.tpmRefused)
			return {
				title: t('settings-encryption-asked-recovery-key'),
				description: t('settings-encryption-relink-description'),
				action: t('settings-encryption-relink'),
				run: relink
			};
		return null;
	});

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

	const close = () => (open = null);

	function closeTpm(recoveryKey?: string) {
		open = recoveryKey ? { kind: 'key', key: recoveryKey, fresh: true, description: t('settings-encryption-new-key-description') } : null;
	}

	function relink() {
		if (pinSet) open = { kind: 'tpm', mode: 'relink' };
		else void attempt(() => withUnlock(setUpTpmUnlock('')).then((outcome) => outcome?.done && closeTpm(outcome.done)));
	}

	const showKey = () => attempt(async () => (open = { kind: 'key', key: await showRecoveryKey(), fresh: false }));

	async function replaceKey() {
		const outcome = await withUnlock(replaceRecoveryKey);
		if (outcome) open = { kind: 'key', key: outcome.done, fresh: true };
		return false;
	}
</script>

{#if alert}
	<Card title={alert.title} icon={ShieldAlert} span={6} alert>
		<div class="flex items-center gap-4">
			<span class="flex-1 text-[13.5px] text-[var(--text-soft)]">{alert.description}</span>
			<button type="button" class="button" disabled={busy} onclick={alert.run}>{alert.action}</button>
		</div>
	</Card>
{/if}

{#if tpmUnlocks || trust.tpm.usable}
	<ToggleTile
		title={t('settings-encryption-chip-unlock')}
		description={chipDetail}
		icon={Microchip}
		span={3}
		checked={tpmUnlocks}
		disabled={busy || (!tpmUnlocks && trust.secureBoot !== 'on')}
		onchange={(on) => (open = on ? { kind: 'tpm', mode: 'setup' } : { kind: 'removeTpm' })}
	/>
{/if}

{#if tpmUnlocks}
	<Card title={pinSet ? t('settings-encryption-pin') : t('settings-encryption-add-pin-row')} icon={RectangleEllipsis} span={3}>
		{#if pinSet}
			<div class="mt-auto flex gap-2">
				<button type="button" class="button" onclick={() => (open = { kind: 'tpm', mode: 'change' })}>{t('settings-encryption-change')}</button>
				<button type="button" class="button" onclick={() => (open = { kind: 'removePin' })}>{t('settings-protection-remove')}</button>
			</div>
		{:else}
			<span class="text-[13.5px] text-[var(--text-soft)]">{t('settings-encryption-add-pin-row-description')}</span>
			<div class="mt-auto flex">
				<button type="button" class="button" onclick={() => (open = { kind: 'tpm', mode: 'add' })}>{t('settings-encryption-add-pin')}</button>
			</div>
		{/if}
	</Card>
{/if}

<Card title={t('settings-recovery-title')} icon={KeyRound} span={4} alert={disk.olderRecoveryKey}>
	<span class="text-[13.5px] text-[var(--text-soft)]">{disk.olderRecoveryKey ? t('settings-recovery-older-description') : t('settings-recovery-description')}</span>
	<div class="mt-auto flex flex-wrap gap-2">
		{#if disk.recoveryKeyStored}
			<button type="button" class="button" disabled={busy} onclick={showKey}>{t('settings-recovery-show')}</button>
		{/if}
		<button type="button" class="button" disabled={busy} onclick={() => (open = { kind: 'replaceKey' })}>{t('settings-recovery-replace')}</button>
		<button type="button" class="button" disabled={busy} onclick={() => (open = { kind: 'checkKey' })}>{t('settings-recovery-check')}</button>
	</div>
</Card>

{#if error}
	<p class="px-2 text-[13px] text-[var(--danger)]" style:--span={6}>{error}</p>
{/if}

{#if open?.kind === 'tpm'}
	<TpmDialog mode={open.mode} onclose={closeTpm} />
{:else if open?.kind === 'removeTpm'}
	<ConfirmDialog
		title={t('settings-encryption-stop-chip-title')}
		description={disk.unlock.includes('passphrase') ? t('settings-encryption-stop-chip-passphrase') : t('settings-encryption-stop-chip-recovery-key')}
		action={t('settings-encryption-stop-chip')}
		danger
		run={async () => Boolean(await withUnlock(removeTpmUnlock))}
		onclose={close}
	/>
{:else if open?.kind === 'removePin'}
	<ConfirmDialog
		title={t('settings-encryption-remove-pin-title')}
		description={t('settings-encryption-remove-pin-description')}
		action={t('settings-encryption-remove-pin')}
		run={async () => Boolean(await withUnlock(setUpTpmUnlock('')))}
		onclose={close}
	/>
{:else if open?.kind === 'replaceKey'}
	<ConfirmDialog
		title={t('settings-recovery-replace-title')}
		description={t('settings-recovery-replace-description')}
		action={t('settings-recovery-replace-key')}
		run={replaceKey}
		onclose={close}
	/>
{:else if open?.kind === 'checkKey'}
	<CheckKeyDialog stored={disk.recoveryKeyStored} onclose={close} onreplace={() => (open = { kind: 'replaceKey' })} />
{:else if open?.kind === 'key'}
	{const { key, fresh } = $derived(open)}
	<RecoveryKeyDialog
		{key}
		{fresh}
		title={fresh ? t('settings-recovery-fresh-title') : t('settings-recovery-shown-title')}
		description={open.description ?? (fresh ? t('settings-recovery-fresh-description') : t('settings-recovery-shown-description'))}
		onsave={() => saveRecoveryKey(key)}
		onprint={() => printRecoveryKey(key)}
		onclose={close}
	/>
{/if}
