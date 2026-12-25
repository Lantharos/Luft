import {
	commands,
	events,
	type Drive,
	type Encryption,
	type EncryptionPolicy,
	type Hardware,
	type InstallerState,
	type Intent,
	type LinuxSystem,
	type MovingBox,
	type Survey,
	type Target,
	type WindowsChoices,
	type WindowsVolume,
} from '#lib/bindings.js';
import { NO_HARDWARE, WAIT_FOR_PERSON } from '#lib/bridge/system.js';
import { organization } from './organization.svelte.js';
import { regional } from './regional.svelte.js';

const NAME_FALLBACK = 'luft';
const SURVEY_TIMEOUT = { timeoutMs: 120_000 };

class InstallState {
	encryption = $state<EncryptionPolicy | null>(null);
	private rules = $derived([this.encryption, organization.joining?.policy.encryption]);
	recoveryRequired = $derived(this.rules.some((rule) => rule?.['trusted-startup-required'] || rule?.['recovery-key-required']));
	encryptionRequired = $derived(this.recoveryRequired || this.rules.some((rule) => rule?.required));
	status = $state<InstallerState | null>(null);
	survey = $state<Survey | null>(null);
	surveyError = $state('');
	surveying = $state(false);
	starting = $state(false);
	startError = $state('');
	user = $state('');
	fullName = $state('');
	hostname = $state('');
	private password = '';
	intent = $state<Intent | null>(null);
	forSomeoneElse = $state(false);
	replacing = $state<LinuxSystem | null>(null);
	movingBox = $state<MovingBox | null>(null);
	target = $state<Target | null>(null);
	recoveryKey = $state('');
	recoveryKeyKept = $state(false);
	windowsChoices = $state<Required<WindowsChoices>>({ fastStartupOff: true, universalClock: true, bluetooth: true });
	private hardware = NO_HARDWARE;

	started = $derived(this.status !== null && this.status.stage !== 'idle');
	failed = $derived(this.status?.stage === 'failed');
	finished = $derived(this.status?.stage === 'finished');
	windowsDrive = $derived(this.survey?.drives.find((drive) => drive.windows && !drive.blocked) ?? null);
	usableDrives = $derived(this.survey?.drives.filter((drive) => !drive.blocked && !drive.removable && !drive.meet) ?? []);
	meet = $derived(this.survey?.meet?.space ? this.survey.meet : null);
	systems = $derived(this.survey?.systems ?? []);
	freeSpaces = $derived(
		this.survey?.drives.filter((drive) => !drive.blocked).flatMap((drive) => drive.free.map((space) => ({ drive, space }))) ?? []
	);

	start(status: InstallerState | null, hardware: Hardware, intent: Intent | null) {
		this.status = status;
		this.hardware = hardware;
		this.intent = intent;
		if (status?.phase === 'live') void this.look();
		return events.installerChanged((status) => (this.status = status));
	}

	async look() {
		this.surveying = true;
		this.surveyError = '';
		try {
			this.survey = await commands.installerSurvey(SURVEY_TIMEOUT);
			regional.suggestFrom(this.survey.hints);
		} catch (error) {
			this.surveyError = String(error);
		} finally {
			this.surveying = false;
		}
	}

	async openBox(code: string) {
		this.movingBox = await commands.installerOpenBox({ code }, WAIT_FOR_PERSON);
	}

	async install(target: Target, encryption: Encryption | null) {
		this.starting = true;
		this.startError = '';
		this.replacing = target.kind === 'replace' ? (this.systems.find((system) => system.id === target.system) ?? null) : null;
		try {
			await this.configure();
			await commands.installerInstall(
				{
					target,
					variant: this.hardware.nvidia ? 'nvidia' : 'default',
					windows: $state.snapshot(this.windowsChoices),
					encryption,
					forSomeoneElse: this.forSomeoneElse,
					organization: organization.joining?.text ?? null
				},
				WAIT_FOR_PERSON
			);
			this.status = await commands.installerState();
			return true;
		} catch (error) {
			this.startError = String(error);
			return false;
		} finally {
			this.starting = false;
		}
	}

	suggestHostname(name: string) {
		const owner = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
		return `${owner || NAME_FALLBACK}-${this.hardware.portable ? 'laptop' : 'computer'}`;
	}

	private regional() {
		return {
			locale: regional.language.locale,
			keyboard: $state.snapshot(regional.keyboard),
			timezone: regional.zone,
			hostname: this.hostname || this.suggestHostname(this.user || this.replacing?.owner?.name || '')
		};
	}

	configure() {
		return commands.installerConfigure(this.regional(), WAIT_FOR_PERSON);
	}

	async createAccount(name: string, fullName: string, password: string, hostname: string, recoveryKey: string) {
		this.user = name;
		this.fullName = fullName;
		this.hostname = hostname;
		if (this.status?.phase === 'unclaimed') {
			this.password = password;
			return;
		}
		await this.configure();
		await commands.installerAccount({ name, fullName, password, recoveryKey }, WAIT_FOR_PERSON);
	}

	claim(recoveryKey: string, passphrase: string) {
		return commands.installerClaim(
			{ regional: this.regional(), account: { name: this.user, fullName: this.fullName, password: this.password, recoveryKey: '' }, recoveryKey, passphrase },
			WAIT_FOR_PERSON
		);
	}

	needsProtectionStep(target: Target) {
		return target.kind === 'replace' && !this.forSomeoneElse && !this.systems.find((system) => system.id === target.system)?.keepsOld;
	}

	/** Every Windows that stays on the computer and can be changed, on any drive. */
	windowsStaying(target: Exclude<Target, { kind: 'replace' }>) {
		return (this.survey?.drives ?? [])
			.filter((drive) => drive.blocked !== 'read-only' && !(target.kind === 'whole' && drive.block === target.drive))
			.map((drive) => drive.windows)
			.filter((windows): windows is WindowsVolume => !!windows && (!windows.blocked || windows.blocked === 'full'));
	}

	drive(block: string): Drive | null {
		return this.survey?.drives.find((drive) => drive.block === block) ?? null;
	}
}

export const install = new InstallState();
