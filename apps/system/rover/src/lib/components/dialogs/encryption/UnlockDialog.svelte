<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, errorText, KeyTouch, PasswordField, Segmented, Select, Spinner } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { PluggedKey, Unlocking } from '#lib/bindings.js';
	import type { UnlockRequest } from '#lib/features/encryption.svelte.js';
	import { settings } from '#lib/state/settings.svelte.js';

	interface Props {
		request: UnlockRequest;
		onclose: () => void;
	}

	type Way = 'password' | 'key' | 'recovery';

	const LOOK_EVERY = 1000;
	const IDLE_CHOICES = [0, 15, 60];

	let { request, onclose }: Props = $props();

	const ways = $derived(request.ways);
	const offered = $derived(
		[
			(ways.password || ways.sharedPassword) && { value: 'password' as Way, label: t('rover-unlock-password') },
			ways.keys.length > 0 && { value: 'key' as Way, label: t('rover-unlock-key') },
			ways.recovery && { value: 'recovery' as Way, label: t('rover-unlock-recovery') }
		].filter((way) => way !== false)
	);

	let way = $state<Way>(untrack(() => offered[0].value));
	let password = $state('');
	let pin = $state('');
	let recovery = $state('');
	let key = $state<PluggedKey | null>(null);
	let busy = $state(false);
	let problem = $state('');
	let field = $state<{ focus: () => void }>();

	let needsPin = $derived(way === 'key' && ways.keys.some((known) => known.pin) && !key?.verifiesByItself);
	let ready = $derived(
		!busy && (way === 'password' ? password.length > 0 : way === 'recovery' ? recovery.trim().length > 0 : !!key && (!needsPin || pin.length > 0))
	);

	$effect(() => {
		void way;
		problem = '';
		field?.focus();
	});

	$effect(() => {
		if (way !== 'key' || busy) return;
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const look = async () => {
			if (stopped || document.hidden) return;
			const found = await commands.encryptionKey().catch(() => null);
			if (stopped) return;
			key = found;
			if (!document.hidden) timer = setTimeout(() => void look(), LOOK_EVERY);
		};
		const onVisibility = () => {
			clearTimeout(timer);
			if (!document.hidden) void look();
		};
		void look();
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			stopped = true;
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	function unlocking(): Unlocking {
		if (way === 'password') return { kind: 'password', password };
		if (way === 'recovery') return { kind: 'recovery', key: recovery };
		return { kind: 'key', pin: needsPin ? pin : null };
	}

	async function unlock() {
		if (!ready) return;
		busy = true;
		problem = '';
		try {
			await request.run(unlocking());
			onclose();
		} catch (caught) {
			problem = errorText(caught);
			pin = '';
		}
		busy = false;
	}

	function close() {
		if (busy && way === 'key') void commands.encryptionCancelKey();
		onclose();
	}

	const enter = (event: KeyboardEvent) => event.key === 'Enter' && void unlock();
	const idleLabel = (minutes: number) => (minutes === 0 ? t('rover-vault-idle-never') : t('rover-vault-idle-after', { minutes }));
</script>

<Dialog title={request.title} onclose={close}>
	{#if offered.length > 1}
		<Segmented label={t('rover-unlock-with')} options={offered} value={way} onchange={(chosen) => (way = chosen)} />
	{/if}
	{#if way === 'password'}
		<PasswordField bind:this={field} label={t('rover-unlock-password')} showLabel bind:value={password} autocomplete="current-password" live onkeydown={enter} />
	{:else if way === 'recovery'}
		<PasswordField bind:this={field} label={t('rover-unlock-recovery')} showLabel bind:value={recovery} placeholder="AGE-SECRET-KEY-PQ-1…" live onkeydown={enter} />
	{:else if busy}
		<KeyTouch label={t('rover-key-touch')} />
	{:else if !key}
		<KeyTouch label={t('rover-key-plug-in')} waiting={false} />
	{:else if needsPin}
		<PasswordField bind:this={field} label={t('rover-key-pin')} showLabel bind:value={pin} live onkeydown={enter} />
	{:else}
		<KeyTouch label={key.name} waiting={false} />
	{/if}
	{#if request.entry.locked === 'vault'}
		<div class="flex items-center justify-between gap-3 px-1 text-[13px] text-[var(--text-soft)]">
			<span>{t('rover-vault-idle')}</span>
			<Select
				label={t('rover-vault-idle')}
				options={IDLE_CHOICES.map((minutes) => ({ value: minutes, label: idleLabel(minutes) }))}
				value={settings.value.vaultIdleMinutes}
				onchange={(minutes) => settings.update((current) => ({ ...current, vaultIdleMinutes: minutes }))}
			/>
		</div>
	{/if}
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={close}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={unlock}>{#if busy}<Spinner />{/if}{request.action}</button>
	{/snippet}
</Dialog>
