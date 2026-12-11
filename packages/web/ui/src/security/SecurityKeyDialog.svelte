<script lang="ts">
	import { t } from '@luft/i18n';
	import SecurityKey from '@luft/symbols/icons/security-key';
	import { onDestroy } from 'svelte';
	import Dialog from '../dialogs/Dialog.svelte';
	import KeyTouch from './KeyTouch.svelte';
	import PasswordField from '../controls/PasswordField.svelte';
	import Spinner from '../notices/Spinner.svelte';
	import { commands, events, type FoundSecurityKey } from '../bindings/securityKeys';
	import { signInAttempt, SIGN_IN_WAIT } from './signIn';

	interface Props {
		onclose: (added: boolean) => void;
	}

	const LOOK_EVERY = 1000;
	const SHORTEST_PIN = 4;

	let { onclose }: Props = $props();

	let key = $state<FoundSecurityKey | null>(null);
	let pin = $state('');
	let confirmation = $state('');
	let touch = $state(0);
	let busy = $state(false);
	let done = $state(false);
	let problem = $state('');
	let field = $state<PasswordField>();

	$effect(() => field?.focus());

	let choosing = $derived(!!key && !key.hasPin && !key.checksFingerprints);
	let mismatch = $derived(choosing && confirmation.length >= pin.length && confirmation !== pin ? t('ui-security-key-pin-mismatch') : '');
	let ready = $derived(!busy && !!key && (key.checksFingerprints && !key.hasPin ? true : pin.length >= SHORTEST_PIN && (!choosing || confirmation === pin)));

	$effect(() => {
		if (key || done) return;
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const look = async () => {
			if (stopped || document.hidden) return;
			const found = await commands.securityKeyFind().catch(() => null);
			if (stopped) return;
			if (found?.found) {
				key = found;
				return;
			}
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

	onDestroy(events.securityKeyTouch((step) => (touch = step)));

	async function add() {
		if (!ready) return;
		busy = true;
		problem = '';
		touch = 0;
		problem = (await signInAttempt(() => commands.securityKeyAdd({ pin }, { timeoutMs: SIGN_IN_WAIT }))) ?? '';
		done = !problem;
		busy = false;
		pin = '';
		confirmation = '';
	}

	function enter(event: KeyboardEvent) {
		if (event.key === 'Enter') void add();
	}
</script>

<Dialog title={t('ui-security-key-add-title')} onclose={() => onclose(done)}>
	{#if busy}
		<KeyTouch label={touch === 2 ? t('ui-security-key-touch-again') : touch === 1 ? t('ui-security-key-touch') : t('ui-security-key-waiting')} waiting={touch > 0} />
	{:else}
		<div class="flex items-center gap-3 text-[13px] text-[var(--text-soft)]">
			<SecurityKey size={20} />
			<span>
				{#if done}
					{t('ui-security-key-added')}
				{:else if !key}
					{t('ui-security-key-plug-in')}
				{:else if choosing}
					{t('ui-security-key-choose-pin')}
				{:else if key.hasPin}
					{t('ui-security-key-enter-pin')}
				{:else}
					{t('ui-security-key-ready')}
				{/if}
			</span>
		</div>
	{/if}
	{#if key && !done && !busy && (key.hasPin || choosing)}
		<PasswordField bind:this={field} label={t('ui-sign-in-pin')} showLabel bind:value={pin} live onkeydown={enter} />
		{#if choosing}
			<PasswordField label={t('ui-security-key-pin-confirm')} showLabel bind:value={confirmation} error={mismatch} live onkeydown={enter} />
		{/if}
	{/if}
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		{#if done}
			<button type="button" class="button primary" onclick={() => onclose(true)}>{t('ui-dialog-done')}</button>
		{:else}
			<button type="button" class="button" onclick={() => onclose(false)}>{t('ui-dialog-cancel')}</button>
			<button type="button" class="button primary" disabled={!ready} onclick={add}>{#if busy}<Spinner />{/if}{t('ui-sign-in-add')}</button>
		{/if}
	{/snippet}
</Dialog>
