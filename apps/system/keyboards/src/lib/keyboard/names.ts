import { resolved, t } from '@luft/i18n';

export type KeyName =
	| 'ctrl'
	| 'super'
	| 'alt'
	| 'altGr'
	| 'menu'
	| 'back'
	| 'backspace'
	| 'tab'
	| 'enter'
	| 'capsLock'
	| 'shift'
	| 'space'
	| 'escape'
	| 'compose'
	| 'leftAlt'
	| 'rightAlt'
	| 'rightCtrl'
	| 'rightSuper'
	| 'scrollLock'
	| 'printScreen'
	| 'shiftLock'
	| 'muhenkan'
	| 'henkan'
	| 'kana';

export const keyNames = resolved(
	(): Record<KeyName, string> => ({
		ctrl: t('keyboards-key-ctrl'),
		super: t('keyboards-key-super'),
		alt: t('keyboards-key-alt'),
		altGr: t('keyboards-key-altgr'),
		menu: t('keyboards-key-menu'),
		back: t('keyboards-key-back'),
		backspace: t('keyboards-key-backspace'),
		tab: t('keyboards-key-tab'),
		enter: t('keyboards-key-enter'),
		capsLock: t('keyboards-key-caps-lock'),
		shift: t('keyboards-key-shift'),
		space: t('keyboards-key-space'),
		escape: t('keyboards-key-escape'),
		compose: t('keyboards-key-compose'),
		leftAlt: t('keyboards-key-left-alt'),
		rightAlt: t('keyboards-key-right-alt'),
		rightCtrl: t('keyboards-key-right-ctrl'),
		rightSuper: t('keyboards-key-right-super'),
		scrollLock: t('keyboards-key-scroll-lock'),
		printScreen: t('keyboards-key-print-screen'),
		shiftLock: t('keyboards-key-shift-lock'),
		muhenkan: '無変換',
		henkan: '変換',
		kana: 'かな'
	})
);

export const levelNames = resolved(() => [t('keyboards-level-alone'), t('keyboards-level-shift'), t('keyboards-level-altgr'), t('keyboards-level-shift-altgr')]);

export const levelShortNames = resolved(() => [t('keyboards-level-short-alone'), t('keyboards-level-short-shift'), t('keyboards-level-short-altgr'), t('keyboards-level-short-shift-altgr')]);
