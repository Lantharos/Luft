<script lang="ts">
	import { onDestroy } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, errorText, KeyTouch, PasswordField } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { PluggedKey, SecurityKey } from '#lib/bindings.js';
	import { KEY_WAIT } from '#lib/features/encryption.svelte.js';

	interface Props {
		onadded: (key: SecurityKey) => void;
		onclose: () => void;
	}

	const LOOK_EVERY = 1000;
	const SHORTEST_PIN = 4;

	let { onadded, onclose }: Props = $props();

	let key = $state<PluggedKey | null>(null);
	let pin = $state('');
	let confirmation = $state('');
	let touch = $state(0);
	let busy = $state(false);
	let problem = $state('');
	let field = $state<PasswordField>();

	let choosing = $derived(!!key && !key.hasPin && !key.verifiesByItself);
	let asking = $derived(!!key && (key.hasPin || choosing));
	let mismatch = $derived(choosing && confirmation.length >= pin.length && confirmation !== pin ? t('rover-key-pin-mismatch') : '');
	let ready = $derived(!busy && !!key && (!asking || (pin.length >= SHORTEST_PIN && (!choosing || confirmation === pin))));

	$effect(() => field?.focus());

	$effect(() => {
		if (busy) return;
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

	onDestroy(events.roverEncryptionTouch((step) => (touch = step)));

	async function add() {
		if (!ready) return;
		busy = true;
		problem = '';
		touch = 0;
		try {
			onadded(await commands.encryptionEnroll({ pin: asking ? pin : null }, KEY_WAIT));
		} catch (caught) {
			problem = errorText(caught);
		}
		busy = false;
		pin = '';
		confirmation = '';
	}

	function close() {
		if (busy) void commands.encryptionCancelKey();
		onclose();
	}

	const enter = (event: KeyboardEvent) => event.key === 'Enter' && void add();
</script>

<Dialog title={t('rover-key-add-title')} onclose={close}>
	{#if busy}
		<KeyTouch label={touch === 2 ? t('rover-key-touch-again') : t('rover-key-touch')} waiting={touch > 0} />
	{:else if !key}
		<KeyTouch label={t('rover-key-plug-in')} waiting={false} />
	{:else}
		{#if asking}
			<PasswordField bind:this={field} label={choosing ? t('rover-key-choose-pin') : t('rover-key-pin')} showLabel bind:value={pin} live onkeydown={enter} />
		{/if}
		{#if choosing}
			<PasswordField label={t('rover-key-confirm-pin')} showLabel bind:value={confirmation} error={mismatch} live onkeydown={enter} />
		{/if}
		{#if !asking}
			<KeyTouch label={key.name} waiting={false} />
		{/if}
	{/if}
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={close}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={add}>{t('rover-key-add')}</button>
	{/snippet}
</Dialog>
