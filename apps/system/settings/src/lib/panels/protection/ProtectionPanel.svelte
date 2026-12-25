<script lang="ts">
	import { onDestroy } from 'svelte';
	import { app } from '#lib/state/app.svelte.js';
	import Overview, { type Page } from './Overview.svelte';
	import SharingPage from './privacy/sharing/SharingPage.svelte';
	import EncryptionPage from './security/encryption/EncryptionPage.svelte';
	import UnlockDialog from './security/encryption/unlocking/UnlockDialog.svelte';
	import { unlockPrompt } from './security/encryption/unlocking/unlock.svelte';
	import KeyringPage from './security/keyring/KeyringPage.svelte';
	import { KeyringState } from './security/keyring/state.svelte';
	import ProtectionsPage from './security/protections/ProtectionsPage.svelte';
	import RemoteLoginPage from './security/remote/RemoteLoginPage.svelte';
	import { RemoteLoginState } from './security/remote/state.svelte';
	import SecureBootPage from './security/secureboot/SecureBootPage.svelte';
	import { SecurityState } from './security/state.svelte';

	const security = new SecurityState();
	const keyring = new KeyringState();
	const remote = new RemoteLoginState();

	const close = () => (app.section = null);
	const open = (page: Page) => (app.section = page);

	void security.start();
	void security.loadHost();
	void keyring.load();
	void remote.load();
	onDestroy(() => {
		security.stop();
		keyring.stop();
		remote.stop();
	});
</script>

{#if security.trust && app.section === 'encryption'}
	<EncryptionPage trust={security.trust} onclose={close} />
{:else if security.trust && app.section === 'secure-boot'}
	<SecureBootPage trust={security.trust} onclose={close} />
{:else if app.section === 'keyring'}
	<KeyringPage {keyring} fingerprintReader={security.fingerprintReader} onclose={close} />
{:else if remote.current && app.section === 'remote-login'}
	<RemoteLoginPage {remote} current={remote.current} privateHomes={security.trust?.disk.privateHomes} onclose={close} />
{:else if app.section === 'sharing'}
	<SharingPage onclose={close} />
{:else if app.section === 'protections'}
	<ProtectionsPage {security} onsecureboot={() => open('secure-boot')} onclose={close} />
{:else}
	<Overview {security} {keyring} {remote} onopen={open} />
{/if}

{#if unlockPrompt.request}
	<UnlockDialog rejected={unlockPrompt.request.rejected} />
{/if}
