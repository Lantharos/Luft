import { commands } from '#lib/bindings.js';
import type { UsbMode } from '#lib/bindings.js';

const WAIT_FOR_PERMISSION = { timeoutMs: 300_000 };

export const hostSecurity = () => commands.securityHost({ timeoutMs: 120_000 });

export const setUsbMode = (mode: UsbMode) => commands.securitySetUsb({ mode }, WAIT_FOR_PERMISSION);
export const allowUsbDevice = (id: string) => commands.securityAllowUsb({ id }, WAIT_FOR_PERMISSION);
export const forgetUsbDevice = (id: string) => commands.securityForgetUsb({ id }, WAIT_FOR_PERMISSION);

export const enrollSigningKey = () => commands.securityEnrollKey(WAIT_FOR_PERMISSION);
export const cancelSigningKey = () => commands.securityCancelEnrollment(WAIT_FOR_PERMISSION);
export const removeOtherKeys = () => commands.securityRemoveOtherKeys(WAIT_FOR_PERMISSION);
export const keepOtherKeys = () => commands.securityKeepOtherKeys(WAIT_FOR_PERMISSION);
export const installSignedStartup = () => commands.securityInstallStartup(WAIT_FOR_PERMISSION);

export const generateRecoveryKey = () => commands.securityGenerateKey();
export const saveRecoveryKey = (key: string) => commands.securitySaveKey({ key }, WAIT_FOR_PERMISSION);
export const printRecoveryKey = (key: string) => commands.securityPrintKey({ key }, WAIT_FOR_PERMISSION);
export const restart = () => commands.securityRestart(WAIT_FOR_PERMISSION);
