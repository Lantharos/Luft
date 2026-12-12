<script lang="ts">
	import LogIn from '@luft/symbols/icons/log-in';
	import { t } from '@luft/i18n';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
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
	<NavGrid>
		<NavTile title={t('settings-page-login')} icon={LogIn} tint="system" onclick={() => (app.section = 'login')} />
	</NavGrid>
{/if}
