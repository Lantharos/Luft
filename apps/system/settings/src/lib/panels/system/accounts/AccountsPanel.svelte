<script lang="ts">
	import LogIn from '@luft/symbols/icons/log-in';
	import { t } from '@luft/i18n';
	import { ActionRow, Section } from '@luft/ui';
	import { app } from '#lib/state/app.svelte.js';
	import CalendarsSection from './calendars/CalendarsSection.svelte';
	import LoginPage from './login/LoginPage.svelte';
	import OnlineAccounts from './online/OnlineAccounts.svelte';
	import UserSections from './users/UserSections.svelte';
</script>

{#if app.section === 'login'}
	<LoginPage onclose={() => (app.section = null)} />
{:else}
	<UserSections />
	<OnlineAccounts />
	<CalendarsSection />
	<Section>
		<ActionRow title={t('settings-page-login')} icon={LogIn} onclick={() => (app.section = 'login')} />
	</Section>
{/if}
