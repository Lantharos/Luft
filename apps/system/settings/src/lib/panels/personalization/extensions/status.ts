import { t } from '@luft/i18n';
import type { Extension } from '#lib/bindings.js';
import { policy } from '#lib/state/policy.svelte.js';
import { extensions } from './extensions.svelte';

import { ORIGINS } from '../../../../../../schelf/adler/extensions/labels';
export { PERMISSIONS } from '../../../../../../schelf/adler/extensions/labels';

const PROBLEMS: Record<string, string> = {
	failed: 'settings-extensions-failed',
	crashed: 'settings-extensions-crashed',
	invalid: 'settings-extensions-invalid',
	'store-only': 'settings-extensions-store-only'
};

const UNREVIEWED: Record<string, { inside: string; sandboxed: string }> = {
	copy: { inside: 'settings-extensions-unreviewed-copy', sandboxed: 'settings-extensions-unreviewed-copy-sandboxed' },
	folder: { inside: 'settings-extensions-unreviewed-folder', sandboxed: 'settings-extensions-unreviewed-folder-sandboxed' }
};

function detail(extension: Extension, unreviewed: boolean): string {
	if (extension.state === 'needs-newer-luft') return t('settings-extensions-needs-newer-luft', { version: extension.luft });
	if (unreviewed && extension.state === 'store-only') return t('settings-extensions-store-only-unreviewed');
	const problem = PROBLEMS[extension.state];
	return problem ? t(problem) : extension.description;
}

const REVIEWED = ['store', 'store-sandboxed', 'development'];

export function unreviewedNote(extension: Extension): string | null {
	if (policy.current?.extensions.unreviewed === false && !REVIEWED.includes(extension.origin)) return t('settings-extensions-unreviewed-managed');
	const note = UNREVIEWED[extension.origin];
	return note ? t(extensions.developerTools ? note.inside : note.sandboxed) : null;
}

export function summary(extension: Extension): string {
	const note = unreviewedNote(extension);
	const rest = detail(extension, !!note);
	if (!note || !rest) return note ?? rest;
	return t('settings-extensions-unreviewed-summary', { note, rest });
}

export const origin = (extension: Extension) => t(ORIGINS[extension.origin] ?? ORIGINS.own);
