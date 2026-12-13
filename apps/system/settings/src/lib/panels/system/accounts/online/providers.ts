import type { Component } from 'svelte';
import Calendar from '@luft/symbols/icons/calendar';
import Cloud from '@luft/symbols/icons/cloud';
import Server from '@luft/symbols/icons/server';
import type { Provider, Service } from '#lib/bindings.js';
import DropboxMark from './marks/DropboxMark.svelte';
import GoogleMark from './marks/GoogleMark.svelte';
import ICloudMark from './marks/ICloudMark.svelte';
import NextcloudMark from './marks/NextcloudMark.svelte';

export type SignInKind = 'browser' | 'apple' | 'nextcloud' | 'password';

export interface ProviderInfo {
	id: Provider;
	name: string;
	description: string;
	icon: Component<{ size?: number }>;
	signIn: SignInKind;
	services: Service[];
	placeholder?: string;
}

export const PROVIDERS: ProviderInfo[] = [
	{ id: 'icloud', name: 'iCloud', description: 'settings-accounts-provider-icloud', icon: ICloudMark, signIn: 'apple', services: ['files', 'calendars'] },
	{ id: 'google', name: 'Google', description: 'settings-accounts-provider-google', icon: GoogleMark, signIn: 'browser', services: ['files', 'calendars'] },
	{ id: 'onedrive', name: 'OneDrive', description: 'settings-accounts-provider-onedrive', icon: Cloud, signIn: 'browser', services: ['files', 'calendars'] },
	{ id: 'dropbox', name: 'Dropbox', description: 'settings-accounts-provider-dropbox', icon: DropboxMark, signIn: 'browser', services: ['files'] },
	{ id: 'nextcloud', name: 'Nextcloud', description: 'settings-accounts-provider-nextcloud', icon: NextcloudMark, signIn: 'nextcloud', services: ['files', 'calendars'] },
	{ id: 'webdav', name: 'WebDAV', description: 'settings-accounts-provider-webdav', icon: Server, signIn: 'password', services: ['files'], placeholder: 'https://dav.example.com/files' },
	{ id: 'caldav', name: 'CalDAV', description: 'settings-accounts-provider-caldav', icon: Calendar, signIn: 'password', services: ['calendars'], placeholder: 'https://caldav.example.com' }
];

export const provider = (id: Provider) => PROVIDERS.find((entry) => entry.id === id)!;
