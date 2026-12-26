<script lang="ts">
	import { t } from '@luft/i18n';
	import Fingerprint from '@luft/symbols/icons/fingerprint';
	import Lock from '@luft/symbols/icons/lock';
	import Trash from '@luft/symbols/icons/trash';
	import { Dialog, errorText, fingerInSentence, fingerLabel, type Fingerprints, FINGERS, IconButton } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import EnrollDialog from './EnrollDialog.svelte';
	import SignInEntry from './signIn/SignInEntry.svelte';

	let prints = $state<Fingerprints | null>(null);
	let enrolling = $state(false);
	let removing = $state<string | null>(null);
	let problem = $state('');

	const ways = $derived(policy.current?.['sign-in'].ways);
	const managed = $derived(Boolean(ways && !ways.includes('fingerprint')));
	let available = $derived(prints ? FINGERS.map(([finger]) => finger).filter((finger) => !prints!.enrolled.includes(finger)) : []);

	async function load() {
		prints = await commands.fingerprintList();
	}

	async function remove(finger: string) {
		removing = null;
		problem = '';
		try {
			await commands.fingerprintDelete({ finger }, { timeoutMs: 300_000 });
		} catch (reason) {
			problem = errorText(reason);
		}
		await load();
	}

	function finish() {
		enrolling = false;
		void load();
	}

	void load();
</script>

{#if prints}
	<Card title={t('settings-users-fingerprints')} icon={Fingerprint} span={3}>
		{#each prints.enrolled as finger (finger)}
			<SignInEntry icon={Fingerprint} title={fingerLabel(finger)}>
				<IconButton icon={Trash} label={t('settings-users-fingerprint-remove', { finger: fingerLabel(finger) })} onclick={() => (removing = finger)} />
			</SignInEntry>
		{:else}
			<p class="text-[13px] text-[var(--text-muted)]">{t('settings-users-fingerprint-add-description')}</p>
		{/each}
		{#if problem}
			<p class="text-[13px] text-[var(--danger)]">{problem}</p>
		{/if}
		{#if available.length}
			<button type="button" class="button mt-auto self-start" disabled={managed} onclick={() => (enrolling = true)}>
				{#if managed}<Lock size={13} />{/if}
				{t('settings-users-fingerprint-add-open')}
			</button>
		{/if}
	</Card>

	{#if enrolling}
		<EnrollDialog fingers={available} swipe={prints.swipe} stages={prints.stages} onclose={finish} />
	{/if}
{/if}

{#if removing}
	{const finger = $derived(removing)}
	<Dialog title={t('settings-users-fingerprint-remove-title')} description={t('settings-users-fingerprint-remove-description', { finger: fingerInSentence(finger) })} onclose={() => (removing = null)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (removing = null)}>{t('settings-users-cancel')}</button>
			<button type="button" class="button danger" onclick={() => remove(finger)}>{t('settings-users-remove')}</button>
		{/snippet}
	</Dialog>
{/if}
