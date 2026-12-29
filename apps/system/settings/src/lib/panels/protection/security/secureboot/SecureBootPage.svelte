<script lang="ts">
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import ShieldCheck from '@luft/symbols/icons/shield-check';
	import { t } from '@luft/i18n';
	import { errorText, Spinner } from '@luft/ui';
	import type { Trust } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { cancelSigningKey, enrollSigningKey, restart } from '../api';
	import CodeCard from './CodeCard.svelte';
	import { withoutKeySentence } from './describe';
	import ShimSteps from './ShimSteps.svelte';

	let { trust, onclose }: { trust: Trust; onclose: () => void } = $props();

	let code = $state('');
	let busy = $state(false);
	let fetching = $state(false);
	let error = $state('');

	let key = $derived(trust.signingKey);
	let on = $derived(trust.secureBoot === 'on');
	let trusted = $derived(key.state === 'enrolled');
	let asked = $derived(trusted && key.nextKey ? key.nextKey : key.state);
	let ready = $derived(asked === 'enrolled');
	let pending = $derived(asked === 'pending');

	let status = $derived.by(() => {
		if (!on) return { title: t('settings-secure-boot-off'), description: t('settings-secure-boot-off-description') };
		if (ready) return { title: t('settings-secure-boot-ready'), description: t('settings-security-secure-boot-description') };
		if (pending)
			return {
				title: t('settings-secure-boot-pending-title'),
				description: t(key.missed ? 'settings-secure-boot-missed-description' : 'settings-secure-boot-pending-description')
			};
		return {
			title: t(trusted ? 'settings-secure-boot-next-title' : 'settings-secure-boot-none-title'),
			description: key.available ? t(key.missed ? 'settings-secure-boot-gave-up-description' : 'settings-secure-boot-none-description') : undefined
		};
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

	async function showCode() {
		fetching = true;
		await attempt(async () => (code = await enrollSigningKey()));
		fetching = false;
	}
	const cancel = () => attempt(async () => {
		await cancelSigningKey();
		code = '';
	});
</script>

<SubPage title={t('settings-security-secure-boot')} {onclose}>
	<StateHero title={status.title} detail={status.description} icon={trusted ? ShieldCheck : ShieldAlert} tint="protection">
		{#snippet trailing()}
			{#if on && pending}
				<button type="button" class="button" disabled={busy} onclick={cancel}>{t('settings-protection-cancel')}</button>
				<button type="button" class="button primary" disabled={busy} onclick={() => attempt(restart)}>{t('settings-security-restart-now')}</button>
			{:else if on && !ready && key.available}
				<button type="button" class="button primary" disabled={busy} onclick={showCode}>
					{#if fetching}<Spinner />{/if}{t(key.missed ? 'settings-security-try-again' : 'settings-protection-set-up')}
				</button>
			{/if}
		{/snippet}
		{#if on && !ready && trust.startup.withoutKey}
			<p class="text-[13px] text-[var(--text-muted)]">{withoutKeySentence(trust.disk)}</p>
		{/if}
	</StateHero>

	{#if error}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{error}</p>
	{/if}

	{#if on && (pending || code)}
		<Dash>
			<CodeCard {code} {busy} {fetching} onshow={showCode} />
			<Card title={t('settings-secure-boot-steps')} span={4}>
				<span class="text-[13px] text-[var(--text-muted)]">{t('settings-secure-boot-steps-description')}</span>
				<ShimSteps />
			</Card>
		</Dash>
		<p class="-mt-4 px-2 text-[12.5px] text-[var(--text-muted)]">{t(trust.disk.trusted ? 'settings-secure-boot-missed-note-trusted' : 'settings-secure-boot-missed-note')}</p>
	{/if}
</SubPage>
