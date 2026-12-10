<script lang="ts">
	import { t } from '@luft/i18n';
	import IdCard from '@luft/symbols/icons/id-card';
	import SecurityKey from '@luft/symbols/icons/security-key';
	import Trash from '@luft/symbols/icons/trash';
	import { Dialog, IconButton, Row, SecurityKeyDialog, Section, SIGN_IN_WAIT, signInAttempt, Switch } from '@luft/ui';
	import { commands, type KeyStanding, type SignInEnrolled, type SignInMethods, type SignInWay } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import CardDialog from './CardDialog.svelte';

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
	{#if methods.securityKeys.length || methods.smartCards.length}
		<Section title={t('settings-users-keys')}>
			{#each methods.securityKeys as key (key.id)}
				{#snippet lockSwitch()}
					<div class="flex items-center justify-between gap-4 pl-[34px]">
						<span class="text-[13px] text-[var(--text-soft)]">{t('settings-users-keys-lock')}</span>
						<Switch checked={key.lockOnRemoval} label={t('settings-users-keys-lock')} onchange={(lock) => void setLock(key.id, lock)} />
					</div>
				{/snippet}
				<Row
					title={key.name || t('settings-users-keys-key')}
					description={key.standing === 'counts' ? undefined : t(STANDING[key.standing])}
					icon={SecurityKey}
					below={key.standing === 'counts' ? lockSwitch : undefined}
				>
					{#if key.standing === 'add-again'}
						<button type="button" class="button" onclick={() => (adding = 'key')}>{t('settings-users-keys-add-again')}</button>
					{/if}
					<IconButton icon={Trash} label={t('settings-users-keys-remove-key')} onclick={() => (removing = { kind: 'key', entry: key })} />
				</Row>
			{/each}
			{#each methods.smartCards as card (card.id)}
				<Row title={card.name || t('settings-users-keys-card')} icon={IdCard}>
					<IconButton icon={Trash} label={t('settings-users-keys-remove-card')} onclick={() => (removing = { kind: 'card', entry: card })} />
				</Row>
			{/each}
		</Section>
	{/if}

	<Section title={methods.securityKeys.length || methods.smartCards.length ? undefined : t('settings-users-keys')}>
		{#if allows('security-key')}
			<Row title={t('ui-security-key-add-title')} icon={SecurityKey} onclick={() => (adding = 'key')} />
		{:else}
			<Row title={t('ui-security-key-add-title')} icon={SecurityKey} locked />
		{/if}
		{#if allows('smart-card')}
			<Row title={t('settings-users-keys-add-card')} icon={IdCard} onclick={() => (adding = 'card')} />
		{:else}
			<Row title={t('settings-users-keys-add-card')} icon={IdCard} locked />
		{/if}
	</Section>

	<Section>
		<Row
			title={t('settings-users-keys-password')}
			description={methods.password && !methods.canTurnOffPassword ? t('settings-users-keys-password-needs-another') : undefined}
			locked={passwordLocked}
		>
			<Switch
				checked={methods.password}
				label={t('settings-users-keys-password')}
				disabled={methods.password && !methods.canTurnOffPassword}
				onchange={(allowed) => (allowed ? void setPassword(true) : (turningOff = true))}
			/>
		</Row>
	</Section>

	{#if problem}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
{/if}

{#if adding === 'key'}
	<SecurityKeyDialog onclose={finish} />
{:else if adding === 'card'}
	<CardDialog onclose={finish} />
{/if}

{#if removing}
	{@const chosen = removing}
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
