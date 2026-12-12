<script lang="ts">
	import Globe from '@luft/symbols/icons/globe';
	import RectangleEllipsis from '@luft/symbols/icons/rectangle-ellipsis';
	import { t } from '@luft/i18n';
	import { commands } from '#lib/bindings.js';
	import type { RemoteLogin, User } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { policy } from '#lib/state/policy.svelte.js';
	import PersonTile from './PersonTile.svelte';
	import type { RemoteLoginState } from './state.svelte';

	interface Props {
		remote: RemoteLoginState;
		current: RemoteLogin;
		busy: boolean;
		run: (change: () => Promise<unknown>) => Promise<void>;
		onwarn: (warning: 'passwords' | 'public') => void;
	}

	let { remote, current, busy, run, onwarn }: Props = $props();

	const WAIT_FOR_PERSON = { timeoutMs: 300_000 };

	const named = (person: User) => person.realName || person.userName;

	const change = (person: User, on: boolean) =>
		run(() => commands.remoteLoginSetAccount({ account: person.userName, allowed: on }, on ? WAIT_FOR_PERSON : undefined));
</script>

<Group title={t('settings-remote-login-safety')}>
	<Dash>
		{#each remote.people as person (person.userName)}
			<PersonTile
				{person}
				label={t('settings-remote-login-account-label', { account: named(person) })}
				checked={current.accounts.includes(person.userName)}
				onchange={(on) => change(person, on)}
			/>
		{/each}
		<ToggleTile
			title={t('settings-remote-login-passwords')}
			icon={RectangleEllipsis}
			span={2}
			checked={current.passwordLogin}
			disabled={busy}
			locked={policy.current?.['remote-login'].passwords === false}
			onchange={(on) => (on ? onwarn('passwords') : run(() => commands.remoteLoginSetPasswords({ on: false })))}
		/>
		<ToggleTile
			title={t('settings-remote-login-public')}
			icon={Globe}
			span={2}
			checked={current.publicNetworks}
			disabled={busy}
			onchange={(on) => (on ? onwarn('public') : run(() => commands.remoteLoginSetPublic({ on: false })))}
		/>
	</Dash>
</Group>
