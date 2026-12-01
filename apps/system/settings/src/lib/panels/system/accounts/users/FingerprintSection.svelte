<script lang="ts">
	import { t } from '@luft/i18n';
	import Fingerprint from '@luft/symbols/icons/fingerprint';
	import Trash from '@luft/symbols/icons/trash';
	import { Dialog, errorText, fingerInSentence, fingerLabel, type Fingerprints, FINGERS, IconButton, Row, Section } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import EnrollDialog from './EnrollDialog.svelte';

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
	{#if prints.enrolled.length}
		<Section title={t('settings-users-fingerprints')}>
			{#each prints.enrolled as finger (finger)}
				<Row title={fingerLabel(finger)} icon={Fingerprint}>
					<IconButton icon={Trash} label={t('settings-users-fingerprint-remove', { finger: fingerLabel(finger) })} onclick={() => (removing = finger)} />
				</Row>
			{/each}
		</Section>
	{/if}
	{#if available.length}
		<Section title={prints.enrolled.length ? undefined : t('settings-users-fingerprints')}>
			{#if managed}
				<Row title={t('settings-users-fingerprint-add')} icon={Fingerprint} locked />
			{:else}
				<Row
					title={t('settings-users-fingerprint-add')}
					icon={Fingerprint}
					description={prints.enrolled.length ? undefined : t('settings-users-fingerprint-add-description')}
					onclick={() => (enrolling = true)}
				/>
			{/if}
		</Section>
	{/if}

	{#if problem}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	{#if enrolling}
		<EnrollDialog fingers={available} swipe={prints.swipe} stages={prints.stages} onclose={finish} />
	{/if}
{/if}

{#if removing}
	{@const finger = removing}
	<Dialog title={t('settings-users-fingerprint-remove-title')} description={t('settings-users-fingerprint-remove-description', { finger: fingerInSentence(finger) })} onclose={() => (removing = null)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (removing = null)}>{t('settings-users-cancel')}</button>
			<button type="button" class="button danger" onclick={() => remove(finger)}>{t('settings-users-remove')}</button>
		{/snippet}
	</Dialog>
{/if}
