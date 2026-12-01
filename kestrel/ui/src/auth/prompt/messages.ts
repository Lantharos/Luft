import * as KestrelUi from '../../kestrelUi.js';
import type { Way } from './methodArea.js';

const PASSWORD_QUESTIONS = ['Password:', 'Password: '];
const QUESTIONS: Record<string, string> = {
  'Security key PIN: ': 'auth-prompt-key-pin',
  'Smart card PIN: ': 'auth-prompt-card-pin',
  'Recovery key: ': 'auth-prompt-recovery-key',
};
export const MESSAGES: Record<string, string> = {
  'Plug in your security key': 'auth-prompt-plug-in-key',
  'Touch your security key': 'auth-prompt-touch-key',
  'Insert your smart card': 'auth-prompt-insert-card',
  'Password sign-in is back on': 'auth-prompt-password-back',
  'Password sign-in is turned off': 'auth-prompt-password-off',
  'Wrong PIN': 'auth-prompt-wrong-pin',
  'The PIN is blocked': 'auth-prompt-pin-blocked',
  'This isn\'t set up for this account': 'auth-prompt-not-enrolled',
  'That isn\'t this computer\'s recovery key': 'auth-prompt-wrong-recovery-key',
  'Security keys and smart cards only work at the computer itself': 'auth-prompt-not-here',
};
export const WAITING_ICONS: Record<string, string> = {
  'Plug in your security key': 'security-key-symbolic',
  'Touch your security key': 'security-key-symbolic',
  'Insert your smart card': 'id-card-symbolic',
};
export const FIELD_HINTS: Partial<Record<Way, string>> = {
  'security-key': 'auth-prompt-key-pin',
  'smart-card': 'auth-prompt-card-pin',
  'recovery-key': 'auth-prompt-recovery-key',
};
export const isPasswordQuestion = (question: string) => PASSWORD_QUESTIONS.includes(question);

/** The words for a question the sign-in rules ask, as the field's hint. */
export function questionHint(question: string): string {
  if (isPasswordQuestion(question)) return KestrelUi.t('auth-prompt-password');
  if (question in QUESTIONS) return KestrelUi.t(QUESTIONS[question]);
  return question.replace(/[:：] *$/, '').trim();
}

export const messageText = (text: string) => (text in MESSAGES ? KestrelUi.t(MESSAGES[text]) : text);
