import type { AppUpdate, InstalledApp, Job, StoreDetails, StoreUpdate } from '#lib/bindings.js';

export function removeJob(app: InstalledApp): Job {
	if (app.listing) return { kind: 'removeStore', id: app.listing };
	if (app.source === 'flatpak') return { kind: 'removeFlatpak', installation: app.installation!, reference: app.reference! };
	if (app.source === 'debian') return { kind: 'removeDeb', package: app.package! };
	if (app.source === 'system') return { kind: 'removeSystemPackages', packages: [app.id] };
	if (app.source === 'storeTool') return { kind: 'removeStoreTool', name: app.id };
	if (app.source === 'folder') return { kind: 'removeFolder', id: app.id };
	return { kind: 'removeAppImage', id: app.id };
}

export function updateJob(update: AppUpdate): Job {
	if (update.store) return { kind: 'updateStore', id: update.store.id, consent: update.store.consent };
	if (update.source === 'flatpak') return { kind: 'updateFlatpaks', installation: update.installation!, references: [update.reference!] };
	if (update.source === 'system') return { kind: 'updateSystemPackages' };
	if (update.source === 'debian') return { kind: 'updateDebs' };
	if (update.source === 'storeTool') return { kind: 'updateStoreTool', name: update.id };
	return { kind: 'updateAppImage', id: update.id };
}

export function storeJob(store: StoreDetails, fullAccess: boolean): Job | null {
	if (!store.installer || !store.version) return null;
	return { kind: 'installStore', id: store.id, consent: { version: store.version, permissions: store.declared, extension: store.extension, fullAccess } };
}

/** What installing or updating to a release of a store app asks you to agree to. */
export type AskedAccess = Pick<StoreDetails, 'name' | 'installer' | 'declared' | 'extension' | 'access' | 'inShell' | 'size'>;

export function askedByUpdate(update: StoreUpdate): AskedAccess {
	return {
		name: update.replacement ?? update.name,
		installer: update.installer,
		declared: update.consent.permissions,
		extension: update.consent.extension,
		access: update.access,
		inShell: update.inShell,
		size: update.size
	};
}
