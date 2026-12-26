<script lang="ts">
	import { t } from '@luft/i18n';
	import IdCard from '@luft/symbols/icons/id-card';
	import SecurityKey from '@luft/symbols/icons/security-key';
	import KeyRound from '@luft/symbols/icons/key-round';
	import Lock from '@luft/symbols/icons/lock';
	import Trash from '@luft/symbols/icons/trash';
	import { Dialog, IconButton, SecurityKeyDialog, SIGN_IN_WAIT, signInAttempt, Switch } from '@luft/ui';
	import { commands, type KeyStanding, type SignInEnrolled, type SignInMethods, type SignInWay } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import Card from '#lib/components/cards/Card.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import CardDialog from './CardDialog.svelte';
	import SignInEntry from './SignInEntry.svelte';

	type Removing = { kind: 'key' | 'card'; entry: SignInEnrolled };

	const STANDING: Record<Exclude<KeyStanding, 'counts'>, string> = {
		'add-again': 'settings-users-keys-standing-add-again',
		refused: 'settings-users-keys-standing-refused'
	};

	let methods = $state<SignInMethods | null>(null);
	let adding = $state<'key' | 'card' | null>(null);
	let removing = $state<Removing | null>(null);
	let turningOff = $state(false);
	let problem = $state('');

	const signIn = $derived(policy.current?.['sign-in']);
	const allows = (way: SignInWay) => !signIn?.ways || signIn.ways.includes(way);
	const passwordLocked = $derived(signIn?.['password-off'] === false || !allows('password'));

	async function load() {
		methods = await commands.signInMethods().catch(() => null);
	}

	async function change(run: () => ReturnType<typeof commands.signInSetPassword>) {
		problem = (await signInAttempt(run)) ?? '';
		await load();
	}

	async function remove({ kind, entry }: Removing) {
		removing = null;
		await change(() => (kind === 'key' ? commands.signInRemoveKey({ id: entry.id }) : commands.signInRemoveCard({ id: entry.id })));
	}

	async function setLock(id: string, lock: boolean) {
		await change(() => commands.signInSetKeyLock({ id, lock }));
	}

	async function setPassword(allowed: boolean) {
		turningOff = false;
		await change(() => commands.signInSetPassword({ allowed }, { timeoutMs: SIGN_IN_WAIT }));
	}

	function finish() {
		adding = null;
		void load();
	}

	void load();
</script>

{#if methods}
	<Card title={t('settings-users-keys')} icon={SecurityKey} span={3}>
		{#each methods.securityKeys as key (key.id)}
			{#snippet lockSwitch()}
				<label class="flex items-center justify-between gap-4 pl-[42px] text-[12.5px] text-[var(--text-soft)]">
					{t('settings-users-keys-lock')}
					<Switch checked={key.lockOnRemoval} label={t('settings-users-keys-lock')} onchange={(lock) => void setLock(key.id, lock)} />
				</label>
			{/snippet}
			<SignInEntry
				icon={SecurityKey}
				title={key.name || t('settings-users-keys-key')}
				detail={key.standing === 'counts' ? undefined : t(STANDING[key.standing])}
				below={key.standing === 'counts' ? lockSwitch : undefined}
			>
				{#if key.standing === 'add-again'}
					<button type="button" class="button" onclick={() => (adding = 'key')}>{t('settings-users-keys-add-again')}</button>
				{/if}
				<IconButton icon={Trash} label={t('settings-users-keys-remove-key')} onclick={() => (removing = { kind: 'key', entry: key })} />
			</SignInEntry>
		{/each}
		{#each methods.smartCards as card (card.id)}
			<SignInEntry icon={IdCard} title={card.name || t('settings-users-keys-card')}>
				<IconButton icon={Trash} label={t('settings-users-keys-remove-card')} onclick={() => (removing = { kind: 'card', entry: card })} />
			</SignInEntry>
		{/each}
		{#if problem}
			<p class="text-[13px] text-[var(--danger)]">{problem}</p>
		{/if}
		<div class="mt-auto flex flex-wrap gap-2">
			<button type="button" class="button" disabled={!allows('security-key')} onclick={() => (adding = 'key')}>
				{#if !allows('security-key')}<Lock size={13} />{/if}
				{t('settings-users-keys-add-key-open')}
			</button>
			<button type="button" class="button" disabled={!allows('smart-card')} onclick={() => (adding = 'card')}>
				{#if !allows('smart-card')}<Lock size={13} />{/if}
				{t('settings-users-keys-add-card-open')}
			</button>
		</div>
	</Card>

	<ToggleTile
		title={t('settings-users-keys-password')}
		description={methods.password && !methods.canTurnOffPassword ? t('settings-users-keys-password-needs-another') : undefined}
		icon={KeyRound}
		span={6}
		checked={methods.password}
		disabled={methods.password && !methods.canTurnOffPassword}
		locked={passwordLocked}
		onchange={(allowed) => (allowed ? void setPassword(true) : (turningOff = true))}
	/>
{/if}

{#if adding === 'key'}
	<SecurityKeyDialog onclose={finish} />
{:else if adding === 'card'}
	<CardDialog onclose={finish} />
{/if}

{#if removing}
	{const chosen = $derived(removing)}
	<Dialog
		title={chosen.kind === 'key' ? t('settings-users-keys-remove-key-title') : t('settings-users-keys-remove-card-title')}
		description={methods?.password ? undefined : t('settings-users-keys-remove-last')}
		onclose={() => (removing = null)}
	>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (removing = null)}>{t('settings-users-cancel')}</button>
			<button type="button" class="button danger" onclick={() => remove(chosen)}>{t('settings-users-remove')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if turningOff}
	<Dialog title={t('settings-users-keys-password-off-title')} description={t('settings-users-keys-password-off-description')} onclose={() => (turningOff = false)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (turningOff = false)}>{t('settings-users-cancel')}</button>
			<button type="button" class="button primary" onclick={() => setPassword(false)}>{t('settings-users-keys-password-off')}</button>
		{/snippet}
	</Dialog>
{/if}
