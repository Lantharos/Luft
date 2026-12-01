import { t } from '@luft/i18n';
import type { SignInChange, SignInRefusal } from '../bindings/securityKeys';
import { errorText } from '../text/errors';

export type { SignInChange, SignInRefusal } from '../bindings/securityKeys';

const REFUSALS: Record<SignInRefusal, string> = {
	'not-authorized': 'ui-sign-in-not-authorized',
	'no-key': 'ui-sign-in-no-key',
	'no-card': 'ui-sign-in-no-card',
	'wrong-pin': 'ui-sign-in-wrong-pin',
	blocked: 'ui-sign-in-blocked',
	'pin-too-simple': 'ui-sign-in-pin-too-simple',
	'timed-out': 'ui-sign-in-timed-out',
	'already-enrolled': 'ui-sign-in-already-added',
	'nothing-else': 'ui-sign-in-nothing-else',
	'key-not-allowed': 'ui-sign-in-key-not-allowed',
	'key-unverified': 'ui-sign-in-key-unverified',
	'key-compromised': 'ui-sign-in-key-compromised',
	managed: 'ui-sign-in-managed',
	failed: 'ui-sign-in-failed'
};

export const SIGN_IN_WAIT = 300_000;

/** What went wrong, in words for the page, or nothing when the change went through. */
export async function signInAttempt(change: () => Promise<SignInChange>): Promise<string | null> {
	try {
		const done = await change();
		return done.outcome === 'done' ? null : t(REFUSALS[done.refusal]);
	} catch (reason) {
		return errorText(reason);
	}
}
