// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Does what a page offers as `plan`, and gives the number of the work. */
export const run = (plan: string, title: string) => command<number>("run", { plan, title });

/** Starts these updates as one piece of work, as long as they're from the last look. */
export const startUpdates = (revision: number, updates: string[], title: string) => command<void>("start_updates", { revision, updates, title });

/** Says how far a piece of work has come, until it's done. */
export const followOperation = (id: number, progress: (value: Progress) => void) => command<void>("follow_operation", { id, progress });

/** Stops a piece of work, or forgets one that failed. */
export const stopOperation = (id: number) => command<void>("stop_operation", { id });

/** Looks for updates of everything that's installed. */
export const checkUpdates = () => command<Found>("check_updates");

/** What the first page shows, going by what's installed. */
export const discover = () => command<Front>("discover");

/** The apps of a section, or what a search in the whole store finds. */
export const browse = (section: string, query?: string | null, limit?: number | null) => command<Listed>("browse", { section, query, limit });

/**
 * Fetches what was pulled from the store, and its listings too if asked, and says whether there
 * are new listings.
 */
export const refreshCatalog = (listings: boolean) => command<boolean>("refresh_catalog", { listings });

/** An app's page, from the store that lists it. */
export const product = (id: string) => command<Product>("product", { id });

/** Gets an app's releases from another channel from now on. */
export const followChannel = (id: string, channel: string) => command<void>("follow_channel", { id, channel });

/** Looks at what's installed, which arrives as the inventory. */
export const refreshInventory = () => command<void>("refresh_inventory");

/** Starts an app, and says why when it closes again right away. */
export const openApp = (key: string) => command<Failure | null>("open_app", { key });

/** Closes an app and starts it again. */
export const restartApp = (key: string) => command<void>("restart_app", { key });

/** Reads the file at `path`, which the plan `file/local` installs from then on. */
export const readFile = (path: string) => command<Opened>("read_file", { path });

/** The same app from a store that keeps it up to date, if there is one. */
export const offeredElsewhere = (listing: string) => command<Product | null>("offered_elsewhere", { listing });

/** Starts the program that was opened. */
export const runProgram = () => command<void>("run_program");

/**
 * The sources of system packages that were added, each of which the plan `source/` and its file
 * removes.
 */
export const listSources = () => command<AddedSource[]>("list_sources");

/** Reads the source at an address. */
export const checkSource = (address: string) => command<Checked>("check_source", { address });

/** Adds the source that was read as `revision`. */
export const trustSource = (revision: number) => command<void>("trust_source", { revision });

/** What the app with this menu entry goes by. */
export const launcherOptions = (desktop: string) => command<Launcher>("launcher_options", { desktop });

/** Gives an app another name, or its own again when that's empty. */
export const renameLauncher = (desktop: string, name: string) => command<Launcher>("rename_launcher", { desktop, name });

/** Gives an app another icon, or another symbolic one. */
export const setLauncherIcon = (desktop: string, symbolic: boolean, picture: string) => command<Launcher>("set_launcher_icon", { desktop, symbolic, picture });

/** Goes back to the app's own icons. */
export const resetLauncherIcons = (desktop: string) => command<Launcher>("reset_launcher_icons", { desktop });

/** The drives and folders an app was given. */
export const places = (key: string) => command<Places>("places", { key });

/** Gives an app a drive that's plugged in. */
export const giveDrive = (key: string, uuid: string, drive: string, readOnly: boolean) => command<Places>("give_drive", { key, uuid, drive, read_only: readOnly });

/** Takes a drive away from an app. */
export const takeDrive = (key: string, uuid: string, drive: string) => command<Places>("take_drive", { key, uuid, drive });

/** Gives an app a folder. */
export const addFolder = (key: string, path: string) => command<Places>("add_folder", { key, path });

/** Takes a folder away from an app. */
export const removeFolder = (key: string, path: string) => command<Places>("remove_folder", { key, path });

/** Follows the drives that are plugged in, or stops to. */
export const watchDrives = (on: boolean) => command<void>("watch_drives", { on });

/** Turns a service of a system package on or off. */
export const setService = (key: string, unit: string, on: boolean) => command<void>("set_service", { key, unit, on });

/** How the app with this menu entry may notify. */
export const alerts = (desktop: string) => command<Alerts>("alerts", { desktop });

export const setAlerts = (desktop: string, alerts: Alerts) => command<Alerts>("set_alerts", { desktop, alerts });

/** How the app with this menu entry is set up on the desktop. */
export const desktopOptions = (desktop: string) => command<DesktopOptions>("desktop_options", { desktop });

export const setDesktopOption = (desktop: string, option: DesktopOption, on: boolean) => command<DesktopOptions>("set_desktop_option", { desktop, option, on });

/** What an installed app may use. */
export const sandbox = (key: string) => command<Sandbox>("sandbox", { key });

export const setSandbox = (key: string, switch_: SandboxSwitch, on: boolean) => command<Sandbox>("set_sandbox", { key, switch: switch_, on });

/** Asks the store about the account again. */
export const refreshAccount = () => command<void>("refresh_account");

/** Forgets what there was to tell about the account. */
export const dismissNotices = () => command<void>("dismiss_notices");

/** Signs in on a page in the browser, which `approval` names, and waits until that's decided. */
export const signIn = (approval: (value: SignInCode) => void) => command<SignedIn>("sign_in", { approval });

/** Stops waiting for the browser. */
export const cancelSignIn = () => command<void>("cancel_sign_in");

/** Signs out of schelf.store. */
export const signOut = () => command<void>("sign_out");

/** Keeps the list of extensions up to date, or stops to. */
export const watchExtensions = (on: boolean) => command<void>("watch_extensions", { on });

/** What an extension shows on its page. */
export const extensionPage = (id: string) => command<PageSection[]>("extension_page", { id });

/** Changes what's where on the taskbar. */
export const arrangeTaskbar = (arrangement: ([string, string[]])[]) => command<void>("arrange_taskbar", { arrangement });

/** Turns an extension on or off, starts it again or removes it. */
export const changeExtension = (id: string, change: ExtensionChange) => command<void>("change_extension", { id, change });

/** Changes one of an extension's settings. */
export const setExtension = (id: string, key: string, value: ExtensionSettingValue) => command<void>("set_extension", { id, key, value });

/** Tells an extension that someone used something on its page. */
export const actOnExtension = (id: string, action: string, value: ExtensionSettingValue) => command<void>("act_on_extension", { id, action, value });

/** Has the extension in this folder run inside Luft, from a copy only the system can change. */
export const copyExtension = (id: string, path: string) => command<void>("copy_extension", { id, path });

/** Has the extension in this folder run inside Luft, as the folder changes. */
export const runExtensionFromFolder = (id: string, path: string) => command<void>("run_extension_from_folder", { id, path });

/** Has an extension no store reviewed run inside Luft no longer. */
export const stopUnreviewed = (id: string) => command<void>("stop_unreviewed", { id });

/** Downloads a picture of the store, or finds it where it was kept. */
export const picture = (url: string) => command<Picture | null>("picture", { url });

/** The hue an icon is mostly painted in, or nothing for one that's black, white or grey. */
export const tint = (icon: string) => command<number | null>("tint", { icon });

/** Plays one of the store's videos instead of the one that's on, or none. */
export const playClip = (url?: string | null) => command<void>("play_clip", { url });

/** The publishers the person who is signed in belongs to. */
export const publishers = () => command<Answer<Publisher[]>>("publishers");

/** What a publisher has in the store. */
export const projects = (publisher: string) => command<Answer<ListedProject[]>>("projects", { publisher });

export const members = (publisher: string) => command<Answer<Members>>("members", { publisher });

/** The commands a publisher's projects install. */
export const tools = (publisher: string) => command<Answer<Tool[]>>("tools", { publisher });

export const verification = (publisher: string) => command<Answer<Verification>>("verification", { publisher });

export const namespaces = (publisher: string) => command<Answer<Namespace[]>>("namespaces", { publisher });

/** The domain a publisher's downloads are served from, unless it's the store's. */
export const publisherDomain = (publisher: string) => command<Answer<Domain | null>>("publisher_domain", { publisher });

export const project = (project: string) => command<Answer<Project>>("project", { project });

/** How often a project was installed in the last days. */
export const stats = (project: string, days: number) => command<Answer<Stats>>("stats", { project, days });

export const releases = (project: string) => command<Answer<ReleaseSummary[]>>("releases", { project });

export const release = (project: string, release: string) => command<Answer<Release>>("release", { project, release });

/** Who was invited to a channel, and the tokens that download from it. */
export const people = (project: string, channel: string) => command<Answer<ChannelAccess>>("people", { project, channel });

/** Has the store look again at whether a publisher's domain is set up. */
export const checkPublisherDomain = (publisher: string) => command<Answer<null>>("check_publisher_domain", { publisher });

/** Has the store look again at whether a project's domain is set up. */
export const checkProjectDomain = (project: string) => command<Answer<null>>("check_project_domain", { project });

/** Takes back an invitation to a publisher. */
export const takeBackInvite = (publisher: string, invite: string) => command<Answer<null>>("take_back_invite", { publisher, invite });

/** Takes someone off a channel that needs an invitation. */
export const uninvite = (project: string, channel: string, invite: string) => command<Answer<null>>("uninvite", { project, channel, invite });

/** Ends what a token can download. */
export const revokeToken = (project: string, channel: string, token: string) => command<Answer<null>>("revoke_token", { project, channel, token });

/** Publishes a release on another channel too. */
export const promote = (project: string, release: string, channel: string) => command<Answer<null>>("promote", { project, release, channel });

export const changeRollout = (project: string, release: string, change: RolloutChange) => command<Answer<null>>("change_rollout", { project, release, change });

/** Asks for something to be approved, on the page the answer names. */
export const askApproval = (action: ApprovalAction) => command<Answer<Approval>>("ask_approval", { action });

/** How an approval stands. */
export const approval = (id: string) => command<Answer<Approval>>("approval", { id });

/** Takes back an approval nobody decided yet. */
export const cancelApproval = (id: string) => command<Answer<Approval>>("cancel_approval", { id });

/** Whether this Schelf only shows things, as it does where settings are kept in memory. */
export const preview = topicFromSetup<boolean>("preview");

/** The file this window is for, unless it's the store's. */
export const file = topicFromSetup<Installing | null>("file");

export const policy = topicFromSetup<Rules>("policy");

/** Everything being installed, updated or removed, and what failed to be. */
export const operations = topicFromSetup<Operation[]>("operations");

/** Everything that's installed, once it was asked for. */
export const inventory = topic<Entry[]>("inventory");

/** Why system packages can't be changed here, if they can't. */
export const unavailable = topicFromSetup<string | null>("unavailable");

/** Who is signed in to schelf.store, and what they were invited to. Empty until it's known. */
export const profile = topicFromSetup<AccountState | null>("profile");

/** The extensions, while they're watched. */
export const extensions = topic<Roster>("extensions");

/** What's where on the taskbar, while extensions are watched. */
export const taskbarArrangement = topic<([string, string[]])[]>("taskbarArrangement");

/** The address of the video that plays, from its first frame on. */
export const clip = topicFromSetup<string | null>("clip");

export const onFinished = event<Finished>("finished");

/** A drive was plugged in or taken out. */
export const onDrivesChanged = event<null>("drivesChanged");

/** The page of the extension with this id shows something else now. */
export const onExtensionPageChanged = event<string>("extensionPageChanged");

declare module "@lantharos/adler" {
  interface AppMessages {
    "access-title": {};
    "account-approve-description": {};
    "account-approve-title": {};
    "account-cancel": {};
    "account-close": {};
    "account-declined": {};
    "account-done": {};
    "account-ended": {};
    "account-ended-description": {};
    "account-expired": {};
    "account-lost": { "name": MessageValue; "channel": MessageValue };
    "account-lost-description": {};
    "account-lost-several": {};
    "account-no-invitations": {};
    "account-not-now": {};
    "account-open-page": {};
    "account-sign-in": {};
    "account-sign-in-again": {};
    "account-sign-in-description": {};
    "account-sign-in-title": {};
    "account-sign-out": {};
    "account-try-again": {};
    "app-abilities": {};
    "app-abilities-inside-luft": {};
    "app-channel": {};
    "app-channel-beta": {};
    "app-channel-ended": { "ended": MessageValue; "channel": MessageValue };
    "app-channel-invited": { "developer": MessageValue };
    "app-channel-invited-anyone": {};
    "app-channel-keep-ended": { "channel": MessageValue };
    "app-channel-keep-stable": {};
    "app-channel-luft": { "channel": MessageValue };
    "app-channel-newest": { "channel": MessageValue };
    "app-channel-nightly": {};
    "app-channel-with-luft": {};
    "app-commands": {};
    "app-consent-approved": { "name": MessageValue };
    "app-consent-extension-sandboxed": { "name": MessageValue };
    "app-consent-full-declared": { "name": MessageValue; "reason": MessageValue };
    "app-consent-full-declared-file": { "name": MessageValue; "reason": MessageValue };
    "app-consent-full-unsandboxed": { "name": MessageValue };
    "app-consent-full-unsandboxed-file": { "name": MessageValue };
    "app-consent-inside-confirm": {};
    "app-consent-inside-description": { "name": MessageValue };
    "app-consent-inside-title": { "name": MessageValue };
    "app-consent-install": {};
    "app-consent-install-full": {};
    "app-consent-install-full-title": { "name": MessageValue };
    "app-consent-install-title": { "name": MessageValue };
    "app-consent-replace": {};
    "app-consent-replace-full": {};
    "app-consent-replace-full-title": { "name": MessageValue; "replacement": MessageValue };
    "app-consent-replace-title": { "name": MessageValue; "replacement": MessageValue };
    "app-consent-sandboxed": { "name": MessageValue };
    "app-consent-size": { "size": MessageValue };
    "app-consent-update": {};
    "app-consent-update-description": { "name": MessageValue };
    "app-consent-update-full": {};
    "app-consent-update-full-title": { "name": MessageValue };
    "app-consent-update-title": { "name": MessageValue };
    "app-details": {};
    "app-download": {};
    "app-download-size": {};
    "app-from-fedora": {};
    "app-from-flathub": {};
    "app-full-access": {};
    "app-full-access-consent-confirm": {};
    "app-full-access-consent-title": { "name": MessageValue };
    "app-full-access-declared": { "reason": MessageValue };
    "app-icon": {};
    "app-icon-reset-title": {};
    "app-install": {};
    "app-license": {};
    "app-license-proprietary": {};
    "app-made-by": { "developer": MessageValue };
    "app-name": {};
    "app-name-and-icon": {};
    "app-needs-luft": { "version": MessageValue };
    "app-needs-review": {};
    "app-needs-review-lacks": { "needs": MessageValue };
    "app-newest-needs-luft": { "version": MessageValue };
    "app-notifications": {};
    "app-notifications-allow": {};
    "app-notifications-banners": {};
    "app-notifications-dnd": {};
    "app-notifications-dnd-always": {};
    "app-notifications-dnd-description": {};
    "app-notifications-dnd-never": {};
    "app-notifications-dnd-urgent": {};
    "app-notifications-keep": {};
    "app-notifications-lock-screen": {};
    "app-notifications-lock-screen-content": {};
    "app-notifications-lock-screen-hidden": {};
    "app-notifications-sound": {};
    "app-notifications-sound-app": {};
    "app-notifications-sound-automatic": {};
    "app-notifications-sound-description": {};
    "app-notifications-sound-luft": {};
    "app-notifications-sound-none": {};
    "app-open": {};
    "app-options-failed": {};
    "app-places": {};
    "app-places-add-folder": {};
    "app-places-choose-folder": {};
    "app-places-drive-unnamed": { "size": MessageValue };
    "app-places-drives": {};
    "app-places-folders": {};
    "app-places-give-drive": {};
    "app-places-give-title": { "name": MessageValue };
    "app-places-no-drives": {};
    "app-places-read-only": {};
    "app-places-read-only-switch": {};
    "app-places-stop-sharing": { "place": MessageValue };
    "app-places-unplugged": {};
    "app-provenance-built": {};
    "app-provenance-built-commit": { "repository": MessageValue; "commit": MessageValue };
    "app-provenance-built-description": {};
    "app-provenance-built-repository": { "repository": MessageValue };
    "app-provenance-run": {};
    "app-provenance-source": {};
    "app-provenance-uploaded": {};
    "app-provenance-uploaded-description": {};
    "app-pulled": { "name": MessageValue };
    "app-pulled-description": { "reason": MessageValue };
    "app-remove": {};
    "app-rename-confirm": {};
    "app-replaced": { "name": MessageValue };
    "app-replaced-open": { "name": MessageValue };
    "app-restart-named": { "name": MessageValue };
    "app-runs-on-luft": { "version": MessageValue };
    "app-sandbox-camera": {};
    "app-sandbox-downloads": {};
    "app-sandbox-microphone": {};
    "app-sandbox-title": { "name": MessageValue };
    "app-sandbox-x11": {};
    "app-services": {};
    "app-services-title": { "name": MessageValue };
    "app-size": {};
    "app-size-download": { "size": MessageValue };
    "app-size-on-disk": { "size": MessageValue };
    "app-source": {};
    "app-source-for-everyone": { "source": MessageValue };
    "app-source-for-you": { "source": MessageValue };
    "app-symbolic-icon": {};
    "app-version": {};
    "app-visit": {};
    "app-warning": { "name": MessageValue };
    "app-website": {};
    "app-whats-new": { "version": MessageValue };
    "app-withdrawn": {};
    "browse-failed": {};
    "category-audiovideo": {};
    "category-development": {};
    "category-education": {};
    "category-game": {};
    "category-graphics": {};
    "category-network": {};
    "category-office": {};
    "category-science": {};
    "category-system": {};
    "category-utility": {};
    "developer-approval-browser": {};
    "developer-approval-cancelled": {};
    "developer-approval-done": {};
    "developer-approval-expired": {};
    "developer-approval-failed": {};
    "developer-approval-open-again": {};
    "developer-approval-passkey": {};
    "developer-back-to-store": {};
    "developer-channels-facts": { "gradual": MessageValue; "keep": MessageValue; "ended": MessageValue; "endedInto": MessageValue };
    "developer-check-attestation": {};
    "developer-check-diff": {};
    "developer-check-extension": {};
    "developer-check-files": {};
    "developer-check-impersonation": {};
    "developer-check-inspection": {};
    "developer-check-licence": {};
    "developer-check-listing": {};
    "developer-check-malware": {};
    "developer-check-namespace": {};
    "developer-check-other": {};
    "developer-check-permissions": {};
    "developer-check-platforms": {};
    "developer-check-version": {};
    "developer-checks-all-passed": { "count": MessageValue };
    "developer-checks-more-passed": { "count": MessageValue };
    "developer-checks-of": { "version": MessageValue };
    "developer-checks-title": {};
    "developer-copy-link": {};
    "developer-domain-active": {};
    "developer-domain-check-again": {};
    "developer-domain-checked": { "when": MessageValue };
    "developer-domain-checked-again": {};
    "developer-domain-connecting": {};
    "developer-domain-continue": {};
    "developer-domain-copy-value": {};
    "developer-domain-default": {};
    "developer-domain-dialog-description": {};
    "developer-domain-dialog-title": {};
    "developer-domain-field": {};
    "developer-domain-paused": {};
    "developer-domain-placeholder": {};
    "developer-domain-proving": {};
    "developer-domain-record": { "type": MessageValue; "name": MessageValue };
    "developer-domain-serve": { "domain": MessageValue };
    "developer-domain-stop": {};
    "developer-domain-stop-serving": {};
    "developer-domain-stop-using": { "domain": MessageValue };
    "developer-domain-use": {};
    "developer-files-feed": {};
    "developer-files-feed-part": { "part": MessageValue };
    "developer-files-installs": { "tool": MessageValue };
    "developer-files-json": {};
    "developer-files-links": {};
    "developer-files-newest": {};
    "developer-files-part": { "files": MessageValue; "systems": MessageValue };
    "developer-files-parts": {};
    "developer-files-systems": {};
    "developer-fix-attestation": {};
    "developer-fix-files": {};
    "developer-fix-impersonation": {};
    "developer-fix-licence": {};
    "developer-fix-listing": {};
    "developer-fix-namespace": {};
    "developer-fix-permissions": {};
    "developer-fix-platforms": {};
    "developer-fix-version": {};
    "developer-invite": {};
    "developer-invite-only": {};
    "developer-invite-send": {};
    "developer-members-invite-approval": { "who": MessageValue };
    "developer-members-invite-facts": { "role": MessageValue; "date": MessageValue };
    "developer-members-invite-facts-by": { "role": MessageValue; "date": MessageValue; "by": MessageValue };
    "developer-members-invite-title": { "publisher": MessageValue };
    "developer-members-make": { "role": MessageValue };
    "developer-members-make-approval": { "role": MessageValue; "name": MessageValue };
    "developer-members-remove": {};
    "developer-members-remove-approval": { "name": MessageValue };
    "developer-members-role": {};
    "developer-members-since": { "email": MessageValue; "date": MessageValue };
    "developer-members-take-back": {};
    "developer-members-take-back-description": {};
    "developer-members-take-back-title": { "who": MessageValue };
    "developer-members-who": {};
    "developer-members-who-placeholder": {};
    "developer-not-proven": {};
    "developer-nothing-yet": {};
    "developer-offline-cached": {};
    "developer-overview-channel-empty": {};
    "developer-overview-channel-ended": { "channel": MessageValue };
    "developer-overview-channel-live": { "version": MessageValue; "rollout": MessageValue };
    "developer-overview-each-channel": {};
    "developer-overview-installs-week": {};
    "developer-overview-latest": {};
    "developer-overview-latest-on": { "version": MessageValue; "channel": MessageValue };
    "developer-overview-licence": {};
    "developer-overview-listed": {};
    "developer-overview-open": {};
    "developer-overview-page": {};
    "developer-overview-privacy": {};
    "developer-overview-privacy-facts": { "telemetry": MessageValue; "ads": MessageValue; "ai": MessageValue };
    "developer-overview-project": {};
    "developer-overview-published": { "date": MessageValue };
    "developer-overview-publishes-from": {};
    "developer-overview-source": {};
    "developer-overview-unlisted": {};
    "developer-overview-visibility": {};
    "developer-overview-visit": {};
    "developer-overview-workflow": { "repository": MessageValue; "workflow": MessageValue };
    "developer-overview-workflow-environment": { "repository": MessageValue; "workflow": MessageValue; "environment": MessageValue };
    "developer-page-domain": {};
    "developer-page-members": {};
    "developer-page-tools": {};
    "developer-page-verification": {};
    "developer-people-email": {};
    "developer-people-email-placeholder": {};
    "developer-people-invite-approval": { "email": MessageValue };
    "developer-people-invite-description": {};
    "developer-people-invite-title": { "channel": MessageValue };
    "developer-people-invited-by": { "by": MessageValue; "date": MessageValue };
    "developer-people-last-used": { "date": MessageValue };
    "developer-people-nobody": {};
    "developer-people-not-used": {};
    "developer-people-remove": {};
    "developer-people-remove-description": {};
    "developer-people-remove-title": { "name": MessageValue };
    "developer-people-revoke": {};
    "developer-people-revoke-description": {};
    "developer-people-revoke-title": { "name": MessageValue };
    "developer-people-tokens": {};
    "developer-platform-android": {};
    "developer-platform-any": {};
    "developer-platform-linux": {};
    "developer-platform-linux-arm": {};
    "developer-platform-luft": {};
    "developer-platform-luft-arm": {};
    "developer-platform-macos": {};
    "developer-platform-macos-apple": {};
    "developer-platform-macos-intel": {};
    "developer-platform-windows": {};
    "developer-platform-windows-arm": {};
    "developer-problem-offline": {};
    "developer-problem-signed-out": {};
    "developer-release-ask": {};
    "developer-release-built": {};
    "developer-release-by-hand": {};
    "developer-release-commit": { "commit": MessageValue };
    "developer-release-file": { "platform": MessageValue; "size": MessageValue };
    "developer-release-file-part": { "part": MessageValue; "platform": MessageValue; "size": MessageValue };
    "developer-release-files": {};
    "developer-release-inside-luft": {};
    "developer-release-inside-luft-approval": { "version": MessageValue };
    "developer-release-notes": {};
    "developer-release-on": { "channel": MessageValue };
    "developer-release-published-approved": { "date": MessageValue; "by": MessageValue };
    "developer-release-reviewed": { "decision": MessageValue };
    "developer-release-rollout": {};
    "developer-release-see-build": {};
    "developer-release-waiting": {};
    "developer-release-why-review": {};
    "developer-releases-empty": {};
    "developer-releases-every-channel": {};
    "developer-releases-facts": { "promoted": MessageValue; "channel": MessageValue; "date": MessageValue };
    "developer-role-admin": {};
    "developer-role-developer": {};
    "developer-role-owner": {};
    "developer-rollout-dialog-description": {};
    "developer-rollout-dialog-title": {};
    "developer-rollout-everyone": {};
    "developer-rollout-everyone-button": {};
    "developer-rollout-everyone-description": {};
    "developer-rollout-everyone-title": { "version": MessageValue };
    "developer-rollout-pause": {};
    "developer-rollout-paused": { "percent": MessageValue };
    "developer-rollout-percentage": {};
    "developer-rollout-progress": {};
    "developer-rollout-resume": {};
    "developer-rollout-roll-back": {};
    "developer-rollout-roll-back-to": { "version": MessageValue };
    "developer-rollout-set": {};
    "developer-rollout-share": { "percent": MessageValue };
    "developer-rollout-stops": { "version": MessageValue };
    "developer-source-app": {};
    "developer-source-cli": {};
    "developer-source-other": {};
    "developer-source-sabine": {};
    "developer-stats-busiest": {};
    "developer-stats-by-source": {};
    "developer-stats-by-system": {};
    "developer-stats-by-version": {};
    "developer-stats-chart": { "downloads": MessageValue };
    "developer-stats-chart-day": { "downloads": MessageValue; "date": MessageValue; "installs": MessageValue; "updates": MessageValue };
    "developer-stats-days": { "count": MessageValue };
    "developer-stats-downloads": {};
    "developer-stats-installs": {};
    "developer-stats-measure": {};
    "developer-stats-period": {};
    "developer-stats-updates": {};
    "developer-status-changes-requested": {};
    "developer-status-checking": {};
    "developer-status-failed": {};
    "developer-status-in-review": {};
    "developer-status-live": {};
    "developer-status-pulled": {};
    "developer-status-rejected": {};
    "developer-status-rolling-out": {};
    "developer-status-uploading": {};
    "developer-status-withdrawn": {};
    "developer-tab-channels": {};
    "developer-tab-files": {};
    "developer-tab-overview": {};
    "developer-tab-people": {};
    "developer-tab-releases": {};
    "developer-tab-stats": {};
    "developer-tabs-label": {};
    "developer-tools-copy-install": {};
    "developer-tools-copy-schelf": {};
    "developer-tools-empty": {};
    "developer-tools-facts": { "address": MessageValue; "short": MessageValue };
    "developer-tools-part": { "project": MessageValue; "part": MessageValue };
    "developer-tools-short-free": {};
    "developer-tools-short-paused": {};
    "developer-tools-short-reserved": {};
    "developer-tools-short-resolves": {};
    "developer-tools-short-taken": {};
    "developer-try-again": {};
    "developer-verification-approved": {};
    "developer-verification-continue-browser": {};
    "developer-verification-decided": { "status": MessageValue; "date": MessageValue };
    "developer-verification-draft": {};
    "developer-verification-gives": {};
    "developer-verification-gives-domain": {};
    "developer-verification-gives-extensions": {};
    "developer-verification-gives-mark": {};
    "developer-verification-gives-short": {};
    "developer-verification-legal-name": {};
    "developer-verification-more-requested": {};
    "developer-verification-namespaces": {};
    "developer-verification-open": {};
    "developer-verification-open-browser": {};
    "developer-verification-proven": {};
    "developer-verification-proven-by": { "proof": MessageValue };
    "developer-verification-proven-on": { "date": MessageValue };
    "developer-verification-reason": {};
    "developer-verification-rejected": {};
    "developer-verification-revoked": {};
    "developer-verification-start-browser": {};
    "developer-verification-unverified": { "publisher": MessageValue };
    "developer-verification-verified": { "publisher": MessageValue };
    "developer-verification-would-give": {};
    "discover-desktop": {};
    "discover-offline": {};
    "discover-show": {};
    "discover-suggested": {};
    "extension-access-audio-levels": {};
    "extension-access-audio-levels.needs": {};
    "extension-access-basics": {};
    "extension-access-calendar": {};
    "extension-access-calendar.needs": {};
    "extension-access-calls": {};
    "extension-access-calls.needs": {};
    "extension-access-clipboard": {};
    "extension-access-clipboard.needs": {};
    "extension-access-devices": {};
    "extension-access-do-not-disturb": {};
    "extension-access-do-not-disturb.needs": {};
    "extension-access-file-actions": {};
    "extension-access-file-actions.needs": {};
    "extension-access-helper": {};
    "extension-access-input-sounds": {};
    "extension-access-input-sounds.needs": {};
    "extension-access-internet": {};
    "extension-access-listen": { "count": MessageValue; "ports": MessageValue };
    "extension-access-listen.needs": {};
    "extension-access-location": {};
    "extension-access-location.needs": {};
    "extension-access-locked-sounds": {};
    "extension-access-locked-sounds.needs": {};
    "extension-access-media": {};
    "extension-access-media.needs": {};
    "extension-access-network": { "hosts": MessageValue };
    "extension-access-notifications": {};
    "extension-access-notifications.needs": {};
    "extension-access-popups": {};
    "extension-access-popups.needs": {};
    "extension-access-ports": { "count": MessageValue; "ports": MessageValue };
    "extension-access-quick-settings": {};
    "extension-access-quick-settings.needs": {};
    "extension-access-screen-effects": {};
    "extension-access-screen-effects.needs": {};
    "extension-access-search": {};
    "extension-access-search.needs": {};
    "extension-access-sounds": {};
    "extension-access-sounds.needs": {};
    "extension-access-taskbar": {};
    "extension-access-taskbar.needs": {};
    "extension-access-typing": {};
    "extension-access-typing.needs": {};
    "extension-access-wallpaper": {};
    "extension-access-wallpaper.needs": {};
    "extension-access-weather": {};
    "extension-access-weather.needs": {};
    "extension-inside-luft-anything": {};
    "extension-inside-luft-input": {};
    "file-add-and-install": {};
    "file-administrator-fact": {};
    "file-file": {};
    "file-for-everyone-fact": {};
    "file-full-access-confirm": {};
    "file-install-anyway": {};
    "file-installs-to": {};
    "file-installs-to-ubuntu": {};
    "file-license": {};
    "file-needs": {};
    "file-source": {};
    "file-source-added": {};
    "file-source-adds": {};
    "file-source-unusable": {};
    "file-system": {};
    "file-unverified-description": {};
    "file-unverified-title": { "name": MessageValue };
    "file-updates-from": {};
    "file-your-account": {};
    "full-access-clipboard": {};
    "full-access-devices": {};
    "full-access-files": {};
    "full-access-keyring": {};
    "full-access-programs": {};
    "install-add-source": {};
    "install-adds-flatpak-source": { "host": MessageValue };
    "install-adds-source": { "source": MessageValue };
    "install-asks-full-access": {};
    "install-asks-more": {};
    "install-byline": { "publisher": MessageValue; "version": MessageValue };
    "install-details": {};
    "install-done": { "app": MessageValue };
    "install-done-source": {};
    "install-file": {};
    "install-file-size": { "file": MessageValue; "size": MessageValue };
    "install-folder-replaces": {};
    "install-for-everyone": {};
    "install-for-you": {};
    "install-from-flathub": {};
    "install-from-source": { "source": MessageValue };
    "install-from-store": {};
    "install-install": {};
    "install-installed": {};
    "install-installed-newer": { "version": MessageValue };
    "install-installed-older": { "version": MessageValue };
    "install-installed-same": {};
    "install-installs-from": { "host": MessageValue };
    "install-listed": { "source": MessageValue };
    "install-listed-installed": { "source": MessageValue };
    "install-listed-newer": { "source": MessageValue; "version": MessageValue };
    "install-listed-older": { "source": MessageValue; "version": MessageValue };
    "install-listed-same": { "source": MessageValue };
    "install-program-from": { "host": MessageValue };
    "install-program-no-origin": {};
    "install-program-terminal": {};
    "install-program-unsandboxed": {};
    "install-reinstall": {};
    "install-run": {};
    "install-sandboxed": {};
    "install-sensitive": { "count": MessageValue };
    "install-signed": {};
    "install-source-flathub": {};
    "install-source-store": {};
    "install-source-unusable": {};
    "install-try-again": {};
    "install-ubuntu": {};
    "install-unsigned": {};
    "install-update": {};
    "install-updates-by-file": {};
    "install-updates-from": { "host": MessageValue };
    "install-version": { "version": MessageValue };
    "install-wrong-computer": {};
    "installed-apps": {};
    "installed-count-apps": { "count": MessageValue };
    "installed-count-apps-size": { "count": MessageValue; "size": MessageValue };
    "installed-count-extensions": { "count": MessageValue };
    "installed-count-extensions-size": { "count": MessageValue; "size": MessageValue };
    "installed-count-packages": { "count": MessageValue };
    "installed-count-packages-size": { "count": MessageValue; "size": MessageValue };
    "installed-details": {};
    "installed-empty": {};
    "installed-empty-packages": {};
    "installed-extensions": {};
    "installed-extensions-failed": {};
    "installed-kind": {};
    "installed-kind-any": {};
    "installed-kind-folder": {};
    "installed-kind-store": {};
    "installed-more": { "name": MessageValue };
    "installed-open": {};
    "installed-packages": {};
    "installed-remove": {};
    "installed-runs": { "services": MessageValue };
    "installed-show": {};
    "installed-sources": {};
    "open-failed-add": { "name": MessageValue };
    "open-failed-closed": {};
    "open-failed-crashed": {};
    "open-failed-missing": { "needed": MessageValue };
    "open-failed-missing-package": { "needed": MessageValue; "package": MessageValue };
    "open-failed-need": { "kind": MessageValue; "name": MessageValue };
    "open-failed-title": { "name": MessageValue };
    "operation-downloading": {};
    "operation-downloading.named": { "name": MessageValue };
    "operation-installing": {};
    "operation-installing.named": { "name": MessageValue };
    "operation-more-waiting": { "count": MessageValue };
    "operation-position": { "index": MessageValue; "total": MessageValue };
    "operation-preparing": {};
    "operation-preparing.named": { "name": MessageValue };
    "operation-removing": {};
    "operation-removing.named": { "name": MessageValue };
    "operation-transferred": { "done": MessageValue; "total": MessageValue };
    "operation-updating": {};
    "operation-updating.named": { "name": MessageValue };
    "operation-waiting-install": {};
    "operation-waiting-install.named": { "name": MessageValue };
    "operation-waiting-remove": {};
    "operation-waiting-remove.named": { "name": MessageValue };
    "operation-waiting-update": {};
    "operation-waiting-update.named": { "name": MessageValue };
    "permission-all-devices": {};
    "permission-all-devices-description": {};
    "permission-all-files": {};
    "permission-camera": {};
    "permission-camera-description": {};
    "permission-files-read-only": {};
    "permission-files-read-write": {};
    "permission-folder-desktop": {};
    "permission-folder-documents": {};
    "permission-folder-downloads": {};
    "permission-folder-music": {};
    "permission-folder-pictures": {};
    "permission-folder-public": {};
    "permission-folder-templates": {};
    "permission-folder-videos": {};
    "permission-home": {};
    "permission-input": {};
    "permission-input-description": {};
    "permission-internet": {};
    "permission-internet-description": {};
    "permission-keys": {};
    "permission-keys-description": {};
    "permission-microphone": {};
    "permission-microphone-description": {};
    "permission-none": {};
    "permission-none-description": {};
    "permission-other-folders": {};
    "permission-outside-sandbox": {};
    "permission-outside-sandbox-description": {};
    "permission-playback-description": {};
    "permission-printers": {};
    "permission-printers-description": {};
    "permission-pulseaudio-description": {};
    "permission-secrets": {};
    "permission-secrets-description": {};
    "permission-serial": {};
    "permission-serial-description": {};
    "permission-session-bus": {};
    "permission-session-bus-description": { "count": MessageValue };
    "permission-sound": {};
    "permission-usb": {};
    "permission-usb-description": {};
    "permission-windows": {};
    "permission-windows-description": {};
    "permission-x11": {};
    "permission-x11-description": {};
    "product-change-channel": {};
    "product-failed": {};
    "product-unavailable": {};
    "product-unavailable-channel": { "channel": MessageValue };
    "progress-cancel": {};
    "remove-app": {};
    "remove-appimage": { "folder": MessageValue };
    "remove-cancel": {};
    "remove-confirm": {};
    "remove-extension": { "name": MessageValue };
    "remove-flatpak": { "name": MessageValue };
    "remove-folder": {};
    "remove-system": { "name": MessageValue };
    "remove-title": { "name": MessageValue };
    "schelf-managed": {};
    "schelf-managed-downloaded": {};
    "screenshots-next": {};
    "screenshots-numbered": { "number": MessageValue };
    "screenshots-one": {};
    "screenshots-previous": {};
    "search-apps": {};
    "search-apps-unavailable": {};
    "search-nothing": { "query": MessageValue };
    "search-store": {};
    "settings-about-built": { "date": MessageValue };
    "settings-about-cancel": {};
    "settings-about-desktop": {};
    "settings-about-done": {};
    "settings-about-graphics": {};
    "settings-about-hostname": {};
    "settings-about-join": {};
    "settings-about-join-code": {};
    "settings-about-join-confirm": {};
    "settings-about-join-continue": {};
    "settings-about-join-decides": { "organization": MessageValue };
    "settings-about-join-description": {};
    "settings-about-join-nothing": { "organization": MessageValue };
    "settings-about-join-open": {};
    "settings-about-join-title": { "organization": MessageValue };
    "settings-about-kernel": {};
    "settings-about-leave": { "organization": MessageValue };
    "settings-about-leave-choose": { "organization": MessageValue };
    "settings-about-leave-files": {};
    "settings-about-manage-drives": {};
    "settings-about-managed": { "organization": MessageValue };
    "settings-about-managed-nothing": {};
    "settings-about-managed-title": { "organization": MessageValue };
    "settings-about-managed-title-unnamed": {};
    "settings-about-managed-unnamed": {};
    "settings-about-memory": {};
    "settings-about-mount-internal": {};
    "settings-about-other-system": { "size": MessageValue };
    "settings-about-problem-emergency": { "when": MessageValue };
    "settings-about-problem-firmware": {};
    "settings-about-problem-forced": { "when": MessageValue };
    "settings-about-problem-gpu": {};
    "settings-about-problem-graceful": { "when": MessageValue };
    "settings-about-problem-help": {};
    "settings-about-problem-log": {};
    "settings-about-problem-summary": { "when": MessageValue };
    "settings-about-problem-what": {};
    "settings-about-problems": {};
    "settings-about-processor": {};
    "settings-about-remove": {};
    "settings-about-rename": {};
    "settings-about-rename-title": {};
    "settings-about-report": {};
    "settings-about-report-description": {};
    "settings-about-report-open": {};
    "settings-about-software": {};
    "settings-about-storage": {};
    "settings-about-system": {};
    "settings-about-version": { "system": MessageValue; "version": MessageValue };
    "settings-accessibility-bounce-keys": {};
    "settings-accessibility-bounce-keys-delay": {};
    "settings-accessibility-cursor-size": {};
    "settings-accessibility-dwell": {};
    "settings-accessibility-dwell-time": {};
    "settings-accessibility-flash": {};
    "settings-accessibility-flash-screen": {};
    "settings-accessibility-flash-type": {};
    "settings-accessibility-flash-window": {};
    "settings-accessibility-hearing": {};
    "settings-accessibility-high-contrast": {};
    "settings-accessibility-hold": {};
    "settings-accessibility-hold-time": {};
    "settings-accessibility-large-text": {};
    "settings-accessibility-locate-pointer": {};
    "settings-accessibility-motion": {};
    "settings-accessibility-motion-full": {};
    "settings-accessibility-motion-off": {};
    "settings-accessibility-motion-reduced": {};
    "settings-accessibility-mouse-keys": {};
    "settings-accessibility-osk": {};
    "settings-accessibility-pointing": {};
    "settings-accessibility-screen-reader": {};
    "settings-accessibility-seeing": {};
    "settings-accessibility-shake-pointer": {};
    "settings-accessibility-slow-keys": {};
    "settings-accessibility-slow-keys-delay": {};
    "settings-accessibility-sticky-keys": {};
    "settings-accessibility-typing-assist": {};
    "settings-accessibility-zoom": {};
    "settings-accessibility-zoom-factor": { "factor": MessageValue };
    "settings-accessibility-zoom-level": {};
    "settings-accounts-app-password": {};
    "settings-accounts-app-specific-password": {};
    "settings-accounts-apple-account": {};
    "settings-accounts-apple-note": {};
    "settings-accounts-approve": {};
    "settings-accounts-back": {};
    "settings-accounts-browser": { "provider": MessageValue };
    "settings-accounts-cancel": {};
    "settings-accounts-choose-phone": {};
    "settings-accounts-choose-phone.description": {};
    "settings-accounts-code": {};
    "settings-accounts-code.placeholder": {};
    "settings-accounts-connecting": {};
    "settings-accounts-continue": {};
    "settings-accounts-continue-in-browser": {};
    "settings-accounts-copied": {};
    "settings-accounts-copy-link": {};
    "settings-accounts-empty": {};
    "settings-accounts-error-app-specific-password": {};
    "settings-accounts-error-apple-account": {};
    "settings-accounts-error-password": {};
    "settings-accounts-error-server": {};
    "settings-accounts-error-user": {};
    "settings-accounts-failed": {};
    "settings-accounts-finish-in-browser": { "provider": MessageValue };
    "settings-accounts-folder": {};
    "settings-accounts-icloud-calendars": {};
    "settings-accounts-icloud-calendars.description": {};
    "settings-accounts-keep": {};
    "settings-accounts-kept": { "count": MessageValue };
    "settings-accounts-name": {};
    "settings-accounts-nextcloud-browser": {};
    "settings-accounts-no-browser": {};
    "settings-accounts-not-connected": {};
    "settings-accounts-offline": {};
    "settings-accounts-offline-kept": {};
    "settings-accounts-on-demand": {};
    "settings-accounts-on-device": {};
    "settings-accounts-online": {};
    "settings-accounts-open-again": {};
    "settings-accounts-password": {};
    "settings-accounts-password-for": { "user": MessageValue };
    "settings-accounts-paused-battery": {};
    "settings-accounts-paused-metered": {};
    "settings-accounts-provider-caldav": {};
    "settings-accounts-provider-dropbox": {};
    "settings-accounts-provider-google": {};
    "settings-accounts-provider-icloud": {};
    "settings-accounts-provider-nextcloud": {};
    "settings-accounts-provider-webdav": {};
    "settings-accounts-refused": {};
    "settings-accounts-refused.description": {};
    "settings-accounts-remove": {};
    "settings-accounts-remove-calendars-note": { "provider": MessageValue };
    "settings-accounts-remove-confirm": {};
    "settings-accounts-remove-note": { "provider": MessageValue };
    "settings-accounts-removing": {};
    "settings-accounts-server": {};
    "settings-accounts-sign-in": {};
    "settings-accounts-sign-in-again": {};
    "settings-accounts-sign-in-again-needed": {};
    "settings-accounts-sign-in-again-title": { "account": MessageValue };
    "settings-accounts-storage": {};
    "settings-accounts-storage-used": { "used": MessageValue; "total": MessageValue };
    "settings-accounts-syncing": { "count": MessageValue };
    "settings-accounts-text-me": {};
    "settings-accounts-try-again": {};
    "settings-accounts-unavailable": {};
    "settings-accounts-unavailable.description": {};
    "settings-accounts-unsynced-description": { "name": MessageValue };
    "settings-accounts-unsynced-remove": {};
    "settings-accounts-unsynced-title": {};
    "settings-accounts-use-app-password": {};
    "settings-accounts-use-calendars": {};
    "settings-accounts-use-files": {};
    "settings-accounts-use-for": {};
    "settings-accounts-user": {};
    "settings-accounts-working": { "provider": MessageValue };
    "settings-allowed": {};
    "settings-appearance-accent": {};
    "settings-appearance-accent-custom": {};
    "settings-appearance-accent-wallpaper": {};
    "settings-appearance-accent-white": {};
    "settings-appearance-corners": {};
    "settings-appearance-corners-rounded": {};
    "settings-appearance-corners-square": {};
    "settings-appearance-dark-from": {};
    "settings-appearance-desktop": {};
    "settings-appearance-glass": {};
    "settings-appearance-glass-blurs": {};
    "settings-appearance-glass-frost": {};
    "settings-appearance-glass-luca": {};
    "settings-appearance-glass-maris": {};
    "settings-appearance-glass-material": {};
    "settings-appearance-glass-power-saver": {};
    "settings-appearance-glass-rina": {};
    "settings-appearance-glass-window-frost": {};
    "settings-appearance-icons": {};
    "settings-appearance-icons-clear": {};
    "settings-appearance-icons-monochrome": {};
    "settings-appearance-icons-original": {};
    "settings-appearance-icons-tinted": {};
    "settings-appearance-light-from": {};
    "settings-appearance-pure-black": {};
    "settings-appearance-schedule": {};
    "settings-appearance-schedule-custom": {};
    "settings-appearance-schedule-sunset": {};
    "settings-appearance-style": {};
    "settings-appearance-style-auto": {};
    "settings-appearance-style-dark": {};
    "settings-appearance-style-light": {};
    "settings-appearance-text": {};
    "settings-appearance-text-size": {};
    "settings-appearance-theme-apps": {};
    "settings-appearance-tint": {};
    "settings-appearance-tint-blue": {};
    "settings-appearance-tint-description": {};
    "settings-appearance-tint-green": {};
    "settings-appearance-tint-orange": {};
    "settings-appearance-tint-pink": {};
    "settings-appearance-tint-purple": {};
    "settings-appearance-tint-red": {};
    "settings-appearance-tint-slate": {};
    "settings-appearance-tint-teal": {};
    "settings-appearance-tint-yellow": {};
    "settings-appearance-wallpaper-add": {};
    "settings-appearance-wallpaper-battery": {};
    "settings-appearance-wallpaper-battery-description": {};
    "settings-appearance-wallpaper-center": {};
    "settings-appearance-wallpaper-count": { "count": MessageValue };
    "settings-appearance-wallpaper-current": {};
    "settings-appearance-wallpaper-drag": {};
    "settings-appearance-wallpaper-empty": {};
    "settings-appearance-wallpaper-fill": {};
    "settings-appearance-wallpaper-fit": {};
    "settings-appearance-wallpaper-fit-description": {};
    "settings-appearance-wallpaper-fit-title": {};
    "settings-appearance-wallpaper-folder": {};
    "settings-appearance-wallpaper-folder-description": {};
    "settings-appearance-wallpaper-position": {};
    "settings-appearance-wallpaper-shuffle": {};
    "settings-appearance-wallpaper-shuffle-description": {};
    "settings-appearance-wallpaper-shuffle-every": {};
    "settings-appearance-wallpaper-shuffle-hours": { "hours": MessageValue };
    "settings-appearance-wallpaper-shuffle-minutes": { "minutes": MessageValue };
    "settings-appearance-wallpaper-shuffle-next": {};
    "settings-appearance-wallpaper-shuffle-off": {};
    "settings-appearance-wallpaper-span": {};
    "settings-appearance-wallpaper-stretch": {};
    "settings-appearance-wallpaper-tile": {};
    "settings-appearance-wallpaper-video": { "name": MessageValue };
    "settings-appearance-wallpaper-yours": {};
    "settings-apps-all": {};
    "settings-apps-archives": {};
    "settings-apps-browser": {};
    "settings-apps-calendar": {};
    "settings-apps-camera": {};
    "settings-apps-camera-hint": {};
    "settings-apps-cancel": {};
    "settings-apps-choose": {};
    "settings-apps-clipboard": {};
    "settings-apps-defaults": {};
    "settings-apps-downloads": {};
    "settings-apps-downloads-hint": {};
    "settings-apps-drive-give": {};
    "settings-apps-drive-give-title": { "app": MessageValue };
    "settings-apps-drive-none": {};
    "settings-apps-drive-read-only": {};
    "settings-apps-drive-remove-app": { "drive": MessageValue };
    "settings-apps-drive-unnamed": { "size": MessageValue };
    "settings-apps-drive-unplugged": {};
    "settings-apps-drives": {};
    "settings-apps-drives-count": { "count": MessageValue };
    "settings-apps-drives-hint": {};
    "settings-apps-email": {};
    "settings-apps-files": {};
    "settings-apps-folder-add": {};
    "settings-apps-folder-read-only": {};
    "settings-apps-folder-remove": {};
    "settings-apps-folder-remove-app": { "folder": MessageValue };
    "settings-apps-folder-title": {};
    "settings-apps-folders": {};
    "settings-apps-folders-count": { "count": MessageValue };
    "settings-apps-folders-hint": {};
    "settings-apps-full-access": {};
    "settings-apps-full-access-give": {};
    "settings-apps-full-access-hint": {};
    "settings-apps-full-access-off": {};
    "settings-apps-full-access-remove": {};
    "settings-apps-full-access-remove-app": { "app": MessageValue };
    "settings-apps-internet": {};
    "settings-apps-internet-hint": {};
    "settings-apps-location": {};
    "settings-apps-microphone": {};
    "settings-apps-microphone-hint": {};
    "settings-apps-music": {};
    "settings-apps-no-match": {};
    "settings-apps-passwords": {};
    "settings-apps-passwords-forget": {};
    "settings-apps-passwords-forget-app": { "app": MessageValue };
    "settings-apps-permissions": {};
    "settings-apps-permissions-allowed": { "allowed": MessageValue; "total": MessageValue };
    "settings-apps-photos": {};
    "settings-apps-places": {};
    "settings-apps-reopen": {};
    "settings-apps-reopen-description": {};
    "settings-apps-sandbox": {};
    "settings-apps-sandbox-only": {};
    "settings-apps-search": {};
    "settings-apps-serial": {};
    "settings-apps-serial-hint": {};
    "settings-apps-service-hint": {};
    "settings-apps-service-remove": {};
    "settings-apps-service-remove-app": { "service": MessageValue };
    "settings-apps-services-count": { "count": MessageValue };
    "settings-apps-startup": {};
    "settings-apps-startup-add": {};
    "settings-apps-startup-add-title": {};
    "settings-apps-startup-app": { "app": MessageValue };
    "settings-apps-startup-list": {};
    "settings-apps-startup-remove": { "app": MessageValue };
    "settings-apps-text-editor": {};
    "settings-apps-usb": {};
    "settings-apps-usb-hint": {};
    "settings-apps-videos": {};
    "settings-apps-x11": {};
    "settings-apps-x11-hint": {};
    "settings-audio-unavailable": {};
    "settings-bluetooth-address": {};
    "settings-bluetooth-allow": {};
    "settings-bluetooth-autoconnect": {};
    "settings-bluetooth-autoconnect.description": {};
    "settings-bluetooth-battery": {};
    "settings-bluetooth-blocked": {};
    "settings-bluetooth-blocked.description": {};
    "settings-bluetooth-cancel": {};
    "settings-bluetooth-connect": {};
    "settings-bluetooth-connected": {};
    "settings-bluetooth-connected-battery": { "battery": MessageValue };
    "settings-bluetooth-connecting": {};
    "settings-bluetooth-details": {};
    "settings-bluetooth-disconnect": {};
    "settings-bluetooth-done": {};
    "settings-bluetooth-forget": {};
    "settings-bluetooth-forget-confirm": { "name": MessageValue };
    "settings-bluetooth-forget-confirm.description": {};
    "settings-bluetooth-hardware-off": {};
    "settings-bluetooth-kind-camera": {};
    "settings-bluetooth-kind-computer": {};
    "settings-bluetooth-kind-display": {};
    "settings-bluetooth-kind-gamepad": {};
    "settings-bluetooth-kind-headphones": {};
    "settings-bluetooth-kind-keyboard": {};
    "settings-bluetooth-kind-mouse": {};
    "settings-bluetooth-kind-other": {};
    "settings-bluetooth-kind-phone": {};
    "settings-bluetooth-kind-printer": {};
    "settings-bluetooth-kind-speaker": {};
    "settings-bluetooth-kind-tablet": {};
    "settings-bluetooth-missing": {};
    "settings-bluetooth-more": {};
    "settings-bluetooth-nearby": {};
    "settings-bluetooth-pair": {};
    "settings-bluetooth-paired": {};
    "settings-bluetooth-pairing": {};
    "settings-bluetooth-power-off-failed": {};
    "settings-bluetooth-power-on-failed": {};
    "settings-bluetooth-request-authorize": { "name": MessageValue };
    "settings-bluetooth-request-authorize.description": { "name": MessageValue };
    "settings-bluetooth-request-confirm": { "name": MessageValue };
    "settings-bluetooth-request-confirm.description": { "name": MessageValue };
    "settings-bluetooth-request-display": { "name": MessageValue };
    "settings-bluetooth-request-display.description": { "name": MessageValue };
    "settings-bluetooth-request-passkey": { "name": MessageValue };
    "settings-bluetooth-request-passkey.description": {};
    "settings-bluetooth-request-pin": { "name": MessageValue };
    "settings-bluetooth-request-pin.description": {};
    "settings-bluetooth-request-unnamed": {};
    "settings-bluetooth-searching": {};
    "settings-bluetooth-searching.description": {};
    "settings-bluetooth-type": {};
    "settings-bluetooth-visible": {};
    "settings-bluetooth-visible-as": { "name": MessageValue };
    "settings-bluetooth-visible-duration": {};
    "settings-bluetooth-visible-failed": {};
    "settings-bluetooth-visible-for": { "minutes": MessageValue };
    "settings-bluetooth-visible-until-off": {};
    "settings-bluetooth-visible.description": {};
    "settings-bluetooth-windows": {};
    "settings-bluetooth-windows-more": { "count": MessageValue };
    "settings-bluetooth-windows.description": { "count": MessageValue; "devices": MessageValue };
    "settings-board": {};
    "settings-board-description": {};
    "settings-calendars": {};
    "settings-calendars-address": {};
    "settings-calendars-color": {};
    "settings-calendars-color-amber": {};
    "settings-calendars-color-blue": {};
    "settings-calendars-color-brown": {};
    "settings-calendars-color-green": {};
    "settings-calendars-color-own": {};
    "settings-calendars-color-pink": {};
    "settings-calendars-color-purple": {};
    "settings-calendars-color-red": {};
    "settings-calendars-color-teal": {};
    "settings-calendars-create": {};
    "settings-calendars-delete": {};
    "settings-calendars-delete-description": {};
    "settings-calendars-delete-title": { "name": MessageValue };
    "settings-calendars-edit": { "name": MessageValue };
    "settings-calendars-name": {};
    "settings-calendars-new": {};
    "settings-calendars-new-open": {};
    "settings-calendars-on-this-computer": {};
    "settings-calendars-personal": {};
    "settings-calendars-problem-failed": {};
    "settings-calendars-problem-gone": {};
    "settings-calendars-problem-not-calendar": {};
    "settings-calendars-problem-offline": {};
    "settings-calendars-problem-refused": {};
    "settings-calendars-problem-sign-in": {};
    "settings-calendars-problem-unavailable": {};
    "settings-calendars-problem-unprotected": {};
    "settings-calendars-problem-unreadable": {};
    "settings-calendars-show": {};
    "settings-calendars-subscribe": {};
    "settings-calendars-subscribe-confirm": {};
    "settings-calendars-subscription": {};
    "settings-calendars-subscription.description": {};
    "settings-calendars-unsubscribe": {};
    "settings-change-failed": {};
    "settings-chips-more": { "count": MessageValue };
    "settings-color": {};
    "settings-copy-label": { "text": MessageValue };
    "settings-crash-reports": {};
    "settings-crash-reports-always": {};
    "settings-crash-reports-ask": {};
    "settings-crash-reports-close": {};
    "settings-crash-reports-contents": {};
    "settings-crash-reports-description": {};
    "settings-crash-reports-holds-failure": {};
    "settings-crash-reports-holds-install": {};
    "settings-crash-reports-holds-program": {};
    "settings-crash-reports-holds-stack": {};
    "settings-crash-reports-holds-system": {};
    "settings-crash-reports-install": {};
    "settings-crash-reports-install-hint": {};
    "settings-crash-reports-never": {};
    "settings-crash-reports-never-holds": {};
    "settings-crash-reports-reset": {};
    "settings-crash-reports-reset-description": {};
    "settings-crash-reports-reset-title": {};
    "settings-crash-reports-send": {};
    "settings-crash-reports-unavailable": {};
    "settings-cursors-all": {};
    "settings-cursors-cancel": {};
    "settings-cursors-choose-download": { "name": MessageValue };
    "settings-cursors-downloads": { "count": MessageValue; "downloads": MessageValue };
    "settings-cursors-empty": {};
    "settings-cursors-folder": {};
    "settings-cursors-folder-description": {};
    "settings-cursors-get": {};
    "settings-cursors-get-more": {};
    "settings-cursors-get-more-description": {};
    "settings-cursors-in-use": {};
    "settings-cursors-installing": { "name": MessageValue };
    "settings-cursors-load-failed": {};
    "settings-cursors-next": {};
    "settings-cursors-no-match": { "query": MessageValue };
    "settings-cursors-no-match-description": {};
    "settings-cursors-order": {};
    "settings-cursors-order-newest": {};
    "settings-cursors-order-popular": {};
    "settings-cursors-order-rating": {};
    "settings-cursors-page": { "page": MessageValue; "pages": MessageValue };
    "settings-cursors-previous": {};
    "settings-cursors-remove": {};
    "settings-cursors-remove-description": {};
    "settings-cursors-remove-theme": { "theme": MessageValue };
    "settings-cursors-remove-title": { "theme": MessageValue };
    "settings-cursors-search": {};
    "settings-cursors-size": {};
    "settings-cursors-size-default": {};
    "settings-cursors-size-label": {};
    "settings-cursors-size-large": {};
    "settings-cursors-size-larger": {};
    "settings-cursors-size-largest": {};
    "settings-cursors-size-medium": {};
    "settings-cursors-store": {};
    "settings-cursors-store-description": {};
    "settings-cursors-theme": {};
    "settings-cursors-try-again": {};
    "settings-cursors-use": {};
    "settings-cursors-view-online": {};
    "settings-datetime-automatic": {};
    "settings-datetime-automatic-zone": {};
    "settings-datetime-automatic-zone-location-off": {};
    "settings-datetime-clock": {};
    "settings-datetime-day-period": {};
    "settings-datetime-format-12h": {};
    "settings-datetime-format-24h": {};
    "settings-datetime-hour": {};
    "settings-datetime-minute": {};
    "settings-datetime-next-month": {};
    "settings-datetime-previous-month": {};
    "settings-datetime-seconds": {};
    "settings-datetime-set": {};
    "settings-datetime-set-failed": {};
    "settings-datetime-set-title": {};
    "settings-datetime-time-format": {};
    "settings-datetime-utc": {};
    "settings-datetime-week-start": {};
    "settings-datetime-week-start-automatic": {};
    "settings-datetime-week-start-monday": {};
    "settings-datetime-week-start-sunday": {};
    "settings-datetime-weekday": {};
    "settings-datetime-zone": {};
    "settings-datetime-zone-description": { "place": MessageValue; "offset": MessageValue };
    "settings-defaults-empty": {};
    "settings-denied": {};
    "settings-desktop-arrangement": {};
    "settings-desktop-arrangement-free": {};
    "settings-desktop-arrangement-free-description": {};
    "settings-desktop-arrangement-grid": {};
    "settings-desktop-arrangement-grid-description": {};
    "settings-desktop-drives": {};
    "settings-desktop-home": {};
    "settings-desktop-icons": {};
    "settings-desktop-icons-description": {};
    "settings-desktop-network": {};
    "settings-desktop-shown": {};
    "settings-desktop-size": {};
    "settings-desktop-size-large": {};
    "settings-desktop-size-medium": {};
    "settings-desktop-size-small": {};
    "settings-desktop-sort": {};
    "settings-desktop-sort-kind": {};
    "settings-desktop-sort-modified": {};
    "settings-desktop-sort-name": {};
    "settings-desktop-trash": {};
    "settings-developer-tools": {};
    "settings-developer-tools-description": {};
    "settings-developer-tools-title": {};
    "settings-developer-tools-warning": {};
    "settings-dictation-credit": { "credit": MessageValue; "licence": MessageValue };
    "settings-dictation-credits": {};
    "settings-dictation-engine": {};
    "settings-dictation-engine-automatic": {};
    "settings-dictation-language": {};
    "settings-dictation-language-automatic-current": { "language": MessageValue };
    "settings-dictation-language-unavailable": { "language": MessageValue };
    "settings-dictation-learn-more": {};
    "settings-dictation-model-cancel": {};
    "settings-dictation-model-download": {};
    "settings-dictation-model-downloading": { "received": MessageValue; "total": MessageValue };
    "settings-dictation-model-failed": { "reason": MessageValue };
    "settings-dictation-model-installed": { "size": MessageValue };
    "settings-dictation-model-partial": { "received": MessageValue; "total": MessageValue };
    "settings-dictation-model-remove": {};
    "settings-dictation-model-resume": {};
    "settings-dictation-model-retry": {};
    "settings-dictation-model-size": { "size": MessageValue };
    "settings-dictation-models": {};
    "settings-dictation-not-installed": {};
    "settings-dictation-shortcut": {};
    "settings-dictation-shortcut-another": {};
    "settings-dictation-shortcut-off": {};
    "settings-dictation-title": {};
    "settings-dim": {};
    "settings-display-apply": {};
    "settings-display-arrangement-main": { "name": MessageValue };
    "settings-display-brightness": {};
    "settings-display-brightness-external": {};
    "settings-display-brightness-label": { "name": MessageValue };
    "settings-display-brightness-missing-tool": {};
    "settings-display-brightness-needs-restart": {};
    "settings-display-brightness-no-access": {};
    "settings-display-brightness-unresponsive": {};
    "settings-display-brightness-unsupported": {};
    "settings-display-main": {};
    "settings-display-mirror": {};
    "settings-display-mirrored": {};
    "settings-display-night-light": {};
    "settings-display-night-light-automatic": {};
    "settings-display-night-light-custom": {};
    "settings-display-night-light-description": {};
    "settings-display-night-light-from": {};
    "settings-display-night-light-schedule": {};
    "settings-display-night-light-to": {};
    "settings-display-night-light-warmth": {};
    "settings-display-number": { "number": MessageValue };
    "settings-display-orientation": {};
    "settings-display-orientation-landscape": {};
    "settings-display-orientation-landscape-flipped": {};
    "settings-display-orientation-portrait-left": {};
    "settings-display-orientation-portrait-right": {};
    "settings-display-refresh-rate": { "rate": MessageValue };
    "settings-display-refresh-rate-title": {};
    "settings-display-reset": {};
    "settings-display-resolution": { "width": MessageValue; "height": MessageValue };
    "settings-display-resolution-title": {};
    "settings-display-scale": {};
    "settings-display-touch-taskbar": {};
    "settings-display-use": {};
    "settings-display-variable-refresh": {};
    "settings-display-variable-refresh-description": {};
    "settings-display-variable-refresh-fullscreen": {};
    "settings-display-variable-refresh-games": {};
    "settings-display-variable-refresh-off": {};
    "settings-edge": {};
    "settings-encryption": {};
    "settings-encryption-drive-decrypting": { "percent": MessageValue };
    "settings-encryption-drive-decrypting-paused": { "percent": MessageValue };
    "settings-encryption-drive-encrypting": { "percent": MessageValue };
    "settings-encryption-drive-encrypting-paused": { "percent": MessageValue };
    "settings-encryption-drives": {};
    "settings-encryption-drives-auto-unlock": { "count": MessageValue };
    "settings-encryption-pending": {};
    "settings-encryption-starts-differently": {};
    "settings-erase": {};
    "settings-erase-confirm": {};
    "settings-erase-description": {};
    "settings-erase-explanation": {};
    "settings-erase-open": {};
    "settings-erase-title": {};
    "settings-extensions-copy": {};
    "settings-extensions-copy-description": {};
    "settings-extensions-copy-explained": {};
    "settings-extensions-copy-title": { "name": MessageValue };
    "settings-extensions-crashed": {};
    "settings-extensions-custom-color": {};
    "settings-extensions-enabled": {};
    "settings-extensions-failed": {};
    "settings-extensions-folder": {};
    "settings-extensions-folder-description": {};
    "settings-extensions-folder-explained": {};
    "settings-extensions-folder-only-yours": {};
    "settings-extensions-folder-title": { "name": MessageValue };
    "settings-extensions-forget": {};
    "settings-extensions-forget-action": {};
    "settings-extensions-forget-description": {};
    "settings-extensions-from-copy": {};
    "settings-extensions-from-development": {};
    "settings-extensions-from-folder": {};
    "settings-extensions-from-own": {};
    "settings-extensions-from-store": {};
    "settings-extensions-from-store-sandboxed": {};
    "settings-extensions-ignored": { "count": MessageValue };
    "settings-extensions-inside": {};
    "settings-extensions-inside-description": {};
    "settings-extensions-inside-needs-volume": {};
    "settings-extensions-installed": { "version": MessageValue };
    "settings-extensions-invalid": {};
    "settings-extensions-needs-newer-luft": { "version": MessageValue };
    "settings-extensions-needs-volume": {};
    "settings-extensions-none": {};
    "settings-extensions-on": { "name": MessageValue };
    "settings-extensions-permission-audio-levels": {};
    "settings-extensions-permission-calendar": {};
    "settings-extensions-permission-calls": {};
    "settings-extensions-permission-clipboard": {};
    "settings-extensions-permission-do-not-disturb": {};
    "settings-extensions-permission-file-actions": {};
    "settings-extensions-permission-input-sounds": {};
    "settings-extensions-permission-listen": { "count": MessageValue; "ports": MessageValue };
    "settings-extensions-permission-location": {};
    "settings-extensions-permission-locked-sounds": {};
    "settings-extensions-permission-media": {};
    "settings-extensions-permission-network": { "hosts": MessageValue };
    "settings-extensions-permission-notifications": {};
    "settings-extensions-permission-popups": {};
    "settings-extensions-permission-quick-settings": {};
    "settings-extensions-permission-screen-effects": {};
    "settings-extensions-permission-search": {};
    "settings-extensions-permission-sounds": {};
    "settings-extensions-permission-taskbar": {};
    "settings-extensions-permission-typing": {};
    "settings-extensions-permission-wallpaper": {};
    "settings-extensions-permission-weather": {};
    "settings-extensions-permissions": {};
    "settings-extensions-place": {};
    "settings-extensions-place-after-apps": {};
    "settings-extensions-place-before-apps": {};
    "settings-extensions-place-beside-tray": {};
    "settings-extensions-place-elsewhere": {};
    "settings-extensions-place-end": {};
    "settings-extensions-place-start": {};
    "settings-extensions-problem": {};
    "settings-extensions-reload": {};
    "settings-extensions-reload-action": {};
    "settings-extensions-reload-description": {};
    "settings-extensions-remove": {};
    "settings-extensions-remove-description": {};
    "settings-extensions-remove-title": { "name": MessageValue };
    "settings-extensions-settings": {};
    "settings-extensions-stop": {};
    "settings-extensions-stop-copy-description": {};
    "settings-extensions-stop-folder-description": {};
    "settings-extensions-stop-inside": {};
    "settings-extensions-store-only": {};
    "settings-extensions-store-only-unreviewed": {};
    "settings-extensions-unavailable": {};
    "settings-extensions-unreviewed-copy": {};
    "settings-extensions-unreviewed-copy-sandboxed": {};
    "settings-extensions-unreviewed-folder": {};
    "settings-extensions-unreviewed-folder-sandboxed": {};
    "settings-extensions-unreviewed-managed": {};
    "settings-extensions-unreviewed-summary": { "note": MessageValue; "rest": MessageValue };
    "settings-extensions-unreviewed-warning": { "name": MessageValue };
    "settings-finish-key": {};
    "settings-firewall-unavailable": {};
    "settings-firmware-confirm": { "name": MessageValue };
    "settings-firmware-power": {};
    "settings-floating": {};
    "settings-fonts": {};
    "settings-fonts-all": {};
    "settings-fonts-all-description": {};
    "settings-fonts-default": {};
    "settings-fonts-interface": {};
    "settings-fonts-interface-description": {};
    "settings-fonts-interface-label": {};
    "settings-fonts-monospace": {};
    "settings-fonts-monospace-description": {};
    "settings-fonts-monospace-label": {};
    "settings-fonts-more": {};
    "settings-fonts-more-for": { "family": MessageValue };
    "settings-fonts-no-match": {};
    "settings-fonts-open": { "family": MessageValue };
    "settings-fonts-remove": {};
    "settings-fonts-sample": {};
    "settings-fonts-search": {};
    "settings-fonts-styles": { "count": MessageValue };
    "settings-fonts-use-interface": {};
    "settings-fonts-use-monospace": {};
    "settings-gust-button": {};
    "settings-gust-look": {};
    "settings-gust-look-grid-description": {};
    "settings-gust-look-palette": {};
    "settings-gust-look-panel": {};
    "settings-gust-look-pinned-description": {};
    "settings-gust-pin-new-apps": {};
    "settings-gust-web": {};
    "settings-home-could-be-safer": {};
    "settings-home-dark": {};
    "settings-home-displays": { "count": MessageValue };
    "settings-home-do-not-disturb": {};
    "settings-home-encrypted": {};
    "settings-home-free": { "free": MessageValue };
    "settings-home-light": {};
    "settings-home-muted": {};
    "settings-home-never-checked": {};
    "settings-home-not-encrypted": {};
    "settings-home-protected": {};
    "settings-home-rates": { "down": MessageValue; "up": MessageValue };
    "settings-home-signal": { "quality": MessageValue };
    "settings-home-total": { "total": MessageValue };
    "settings-home-up-to-date": {};
    "settings-home-update-ready": {};
    "settings-home-volume": { "volume": MessageValue };
    "settings-homes-add": {};
    "settings-homes-add-open": {};
    "settings-homes-allow-fingerprint": {};
    "settings-homes-archive": { "user": MessageValue };
    "settings-homes-backup": { "user": MessageValue };
    "settings-homes-check": {};
    "settings-homes-choose-password": { "user": MessageValue };
    "settings-homes-continue": {};
    "settings-homes-create": {};
    "settings-homes-create-open": {};
    "settings-homes-enable": {};
    "settings-homes-enable-open": {};
    "settings-homes-erase": {};
    "settings-homes-erase-open": {};
    "settings-homes-erase-warning": { "user": MessageValue };
    "settings-homes-fingerprint": {};
    "settings-homes-fingerprint-help": {};
    "settings-homes-fingerprint-open": {};
    "settings-homes-forget-fingerprint": {};
    "settings-homes-handover": {};
    "settings-homes-kept": { "size": MessageValue };
    "settings-homes-key": {};
    "settings-homes-lockout": {};
    "settings-homes-missing": { "users": MessageValue };
    "settings-homes-name": {};
    "settings-homes-need-key": {};
    "settings-homes-password": {};
    "settings-homes-password-unlock": {};
    "settings-homes-remove": {};
    "settings-homes-remove-open": {};
    "settings-homes-remove-warning": {};
    "settings-homes-replace": {};
    "settings-homes-replace-open": {};
    "settings-homes-request": {};
    "settings-homes-request-help": {};
    "settings-homes-request-open": {};
    "settings-homes-requested": {};
    "settings-homes-reseal": {};
    "settings-homes-reseal-open": {};
    "settings-homes-reset": {};
    "settings-homes-reset-open": {};
    "settings-homes-reset-warning": { "user": MessageValue };
    "settings-homes-restore": {};
    "settings-homes-restore-help": { "user": MessageValue };
    "settings-homes-restore-open": {};
    "settings-homes-retire": {};
    "settings-homes-retire-delete": {};
    "settings-homes-retire-open": {};
    "settings-homes-signed-in": {};
    "settings-homes-their-password": { "user": MessageValue };
    "settings-homes-title": {};
    "settings-homes-trusted": {};
    "settings-homes-trusted-on": {};
    "settings-homes-user-key": { "user": MessageValue };
    "settings-hot-corners": {};
    "settings-hot-corners-description": {};
    "settings-key-back": {};
    "settings-keyboard-add-source": {};
    "settings-keyboard-add-source-button": {};
    "settings-keyboard-caps-lock": {};
    "settings-keyboard-caps-lock-escape": {};
    "settings-keyboard-caps-lock-nothing": {};
    "settings-keyboard-caps-lock-swap-escape": {};
    "settings-keyboard-copilot": {};
    "settings-keyboard-copilot-app": {};
    "settings-keyboard-copilot-hold": {};
    "settings-keyboard-copilot-nothing": {};
    "settings-keyboard-copilot-open-app": {};
    "settings-keyboard-copilot-open-gust": {};
    "settings-keyboard-copilot-press": {};
    "settings-keyboard-dictation-off": {};
    "settings-keyboard-dictation-on": {};
    "settings-keyboard-lock-notices": {};
    "settings-keyboard-own": {};
    "settings-keyboard-own-layout": {};
    "settings-keyboard-own-layout-description": {};
    "settings-keyboard-own-method": {};
    "settings-keyboard-own-method-description": {};
    "settings-keyboard-own-open": {};
    "settings-keyboard-own-open-description": {};
    "settings-keyboard-repeat": {};
    "settings-keyboard-repeat-delay": {};
    "settings-keyboard-repeat-speed": {};
    "settings-keyboard-source-down": {};
    "settings-keyboard-source-edit": {};
    "settings-keyboard-source-remove": {};
    "settings-keyboard-source-up": {};
    "settings-keyboard-sources": {};
    "settings-keyboard-switch-source": {};
    "settings-keyboard-typing": {};
    "settings-keys-alt": {};
    "settings-keys-backspace": {};
    "settings-keys-brightness-down": {};
    "settings-keys-brightness-up": {};
    "settings-keys-browser": {};
    "settings-keys-calculator": {};
    "settings-keys-caps-lock": {};
    "settings-keys-ctrl": {};
    "settings-keys-delete": {};
    "settings-keys-eject": {};
    "settings-keys-end": {};
    "settings-keys-enter": {};
    "settings-keys-escape": {};
    "settings-keys-files": {};
    "settings-keys-home": {};
    "settings-keys-home-page": {};
    "settings-keys-hyper": {};
    "settings-keys-insert": {};
    "settings-keys-keypad": { "key": MessageValue };
    "settings-keys-lock": {};
    "settings-keys-mail": {};
    "settings-keys-media-pause": {};
    "settings-keys-menu": {};
    "settings-keys-meta": {};
    "settings-keys-microphone-mute": {};
    "settings-keys-mute": {};
    "settings-keys-next-track": {};
    "settings-keys-page-down": {};
    "settings-keys-page-up": {};
    "settings-keys-pause": {};
    "settings-keys-play": {};
    "settings-keys-power": {};
    "settings-keys-previous-track": {};
    "settings-keys-print-screen": {};
    "settings-keys-scroll-lock": {};
    "settings-keys-search": {};
    "settings-keys-shift": {};
    "settings-keys-space": {};
    "settings-keys-stop": {};
    "settings-keys-super": {};
    "settings-keys-tab": {};
    "settings-keys-volume-down": {};
    "settings-keys-volume-up": {};
    "settings-listen-port": {};
    "settings-lock-add": {};
    "settings-lock-add-open": {};
    "settings-lock-analog-clock": {};
    "settings-lock-auto": {};
    "settings-lock-battery": {};
    "settings-lock-bottom-center": {};
    "settings-lock-bottom-start": {};
    "settings-lock-centered": {};
    "settings-lock-clear": {};
    "settings-lock-clock": {};
    "settings-lock-color": {};
    "settings-lock-custom": {};
    "settings-lock-date": {};
    "settings-lock-date-above": {};
    "settings-lock-date-below": {};
    "settings-lock-digital-clock": {};
    "settings-lock-fade": {};
    "settings-lock-fluted": {};
    "settings-lock-folder": {};
    "settings-lock-frosted": {};
    "settings-lock-heavy": {};
    "settings-lock-layout": {};
    "settings-lock-left": { "widget": MessageValue };
    "settings-lock-material": {};
    "settings-lock-middle-center": {};
    "settings-lock-middle-start": {};
    "settings-lock-monument": {};
    "settings-lock-moon-phase": {};
    "settings-lock-notifications": {};
    "settings-lock-photo": {};
    "settings-lock-picture": {};
    "settings-lock-remove": { "widget": MessageValue };
    "settings-lock-right": { "widget": MessageValue };
    "settings-lock-serif": {};
    "settings-lock-show-content": {};
    "settings-lock-show-notifications": {};
    "settings-lock-sign-in": {};
    "settings-lock-size": {};
    "settings-lock-slide": {};
    "settings-lock-stacked": {};
    "settings-lock-style": {};
    "settings-lock-sun-arc": {};
    "settings-lock-thin": {};
    "settings-lock-top-center": {};
    "settings-lock-top-end": {};
    "settings-lock-top-start": {};
    "settings-lock-transition": {};
    "settings-lock-wallpaper": {};
    "settings-lock-weather": {};
    "settings-lock-widgets": {};
    "settings-lock-world-clocks": {};
    "settings-login-people": {};
    "settings-login-picture": {};
    "settings-login-session": {};
    "settings-login-session-automatic": {};
    "settings-login-show-people": {};
    "settings-login-show-people-off": {};
    "settings-login-show-people-on": {};
    "settings-login-show-person": { "name": MessageValue };
    "settings-login-unavailable": {};
    "settings-login-wallpaper": {};
    "settings-login-wallpaper-label": {};
    "settings-login-wallpaper-own": {};
    "settings-login-wallpaper-own-description": {};
    "settings-login-wallpaper-shared": {};
    "settings-login-wallpaper-shared-description": {};
    "settings-more": {};
    "settings-more-show": { "count": MessageValue };
    "settings-mouse-acceleration": {};
    "settings-mouse-faster": {};
    "settings-mouse-mouse": {};
    "settings-mouse-natural-scrolling": {};
    "settings-mouse-primary-button": {};
    "settings-mouse-primary-button-left": {};
    "settings-mouse-primary-button-right": {};
    "settings-mouse-slower": {};
    "settings-mouse-speed": {};
    "settings-mouse-touchpad": {};
    "settings-mouse-touchpad-click-corner": {};
    "settings-mouse-touchpad-disable-typing": {};
    "settings-mouse-touchpad-scroll-edge": {};
    "settings-mouse-touchpad-scroll-speed": {};
    "settings-mouse-touchpad-scroll-with": {};
    "settings-mouse-touchpad-secondary-click": {};
    "settings-mouse-touchpad-tap": {};
    "settings-mouse-touchpad-two-fingers": {};
    "settings-mouse-touchpad-use": {};
    "settings-navigate-back": {};
    "settings-network-advanced": {};
    "settings-network-airplane": {};
    "settings-network-airplane-hardware": {};
    "settings-network-all-users": {};
    "settings-network-all-users.description": {};
    "settings-network-anonymous-identity": {};
    "settings-network-anonymous-identity.description": {};
    "settings-network-autoconnect": {};
    "settings-network-autoconnect-other": {};
    "settings-network-autoconnect-vpn": {};
    "settings-network-autoconnect-wifi": {};
    "settings-network-autoconnect-wired": {};
    "settings-network-automatic": {};
    "settings-network-band-channel": { "channel": MessageValue };
    "settings-network-ca": {};
    "settings-network-ca-another-file": {};
    "settings-network-ca-file": {};
    "settings-network-ca-none": {};
    "settings-network-ca-system": {};
    "settings-network-ca.description": {};
    "settings-network-cancel": {};
    "settings-network-choose-file": {};
    "settings-network-client-certificate": {};
    "settings-network-connect": {};
    "settings-network-connect-failed": {};
    "settings-network-connection-settings": {};
    "settings-network-detail-access-point": {};
    "settings-network-detail-band": {};
    "settings-network-detail-dns": {};
    "settings-network-detail-ipv4": {};
    "settings-network-detail-ipv6": {};
    "settings-network-detail-mac": {};
    "settings-network-detail-router": {};
    "settings-network-detail-signal": {};
    "settings-network-detail-speed": {};
    "settings-network-details": {};
    "settings-network-disconnect": {};
    "settings-network-dns-servers": {};
    "settings-network-down": {};
    "settings-network-eap": {};
    "settings-network-eap-inner": {};
    "settings-network-eap-peap": {};
    "settings-network-eap-tls": {};
    "settings-network-eap-ttls": {};
    "settings-network-edit": {};
    "settings-network-empty": {};
    "settings-network-empty.description": {};
    "settings-network-error-address": { "example": MessageValue };
    "settings-network-error-certificate": {};
    "settings-network-error-dns": { "address": MessageValue };
    "settings-network-error-domain": {};
    "settings-network-error-mac": {};
    "settings-network-error-mtu": { "lowest": MessageValue; "highest": MessageValue };
    "settings-network-error-name": {};
    "settings-network-error-no-addresses": {};
    "settings-network-error-password": {};
    "settings-network-error-password-length": { "count": MessageValue };
    "settings-network-error-priority": {};
    "settings-network-error-private-key": {};
    "settings-network-error-route": { "example": MessageValue };
    "settings-network-error-router": { "example": MessageValue };
    "settings-network-error-search-domain": { "domain": MessageValue };
    "settings-network-error-username": {};
    "settings-network-ethernet": {};
    "settings-network-ethernet-named": { "name": MessageValue };
    "settings-network-firewall": {};
    "settings-network-firewall-access-anywhere": {};
    "settings-network-firewall-access-blocked": {};
    "settings-network-firewall-access-home": {};
    "settings-network-firewall-access-label": { "app": MessageValue };
    "settings-network-firewall-apps": {};
    "settings-network-firewall-apps-none": {};
    "settings-network-firewall-close-port": {};
    "settings-network-firewall-error-port": {};
    "settings-network-firewall-extension-ports": { "count": MessageValue; "ports": MessageValue };
    "settings-network-firewall-extensions": {};
    "settings-network-firewall-forget": { "app": MessageValue };
    "settings-network-firewall-home": {};
    "settings-network-firewall-how": {};
    "settings-network-firewall-how-apps": {};
    "settings-network-firewall-how-apps.description": {};
    "settings-network-firewall-how-done": {};
    "settings-network-firewall-how-extensions": {};
    "settings-network-firewall-how-extensions.description": {};
    "settings-network-firewall-how-networks": {};
    "settings-network-firewall-how-networks.description": {};
    "settings-network-firewall-how-post": {};
    "settings-network-firewall-how-post.description": {};
    "settings-network-firewall-how-services": {};
    "settings-network-firewall-how-services.description": {};
    "settings-network-firewall-offline": {};
    "settings-network-firewall-open": {};
    "settings-network-firewall-open-port": {};
    "settings-network-firewall-open-port-open": {};
    "settings-network-firewall-open-port.description": {};
    "settings-network-firewall-opening": {};
    "settings-network-firewall-port-number": {};
    "settings-network-firewall-post": {};
    "settings-network-firewall-post-closed": {};
    "settings-network-firewall-post-open": {};
    "settings-network-firewall-program": {};
    "settings-network-firewall-protocol": {};
    "settings-network-firewall-public": {};
    "settings-network-firewall-services": {};
    "settings-network-firewall-summary-home": { "network": MessageValue };
    "settings-network-firewall-summary-public": { "network": MessageValue };
    "settings-network-firewall-tcp": {};
    "settings-network-firewall-udp": {};
    "settings-network-firewall-unchosen": {};
    "settings-network-firewall.description": {};
    "settings-network-forget": {};
    "settings-network-forget-description": {};
    "settings-network-forget-title": { "network": MessageValue };
    "settings-network-forget.button": {};
    "settings-network-general": {};
    "settings-network-hardware-address": {};
    "settings-network-hidden": {};
    "settings-network-hidden-name": {};
    "settings-network-hidden-open": {};
    "settings-network-ip-add-address": {};
    "settings-network-ip-add-route": {};
    "settings-network-ip-address": { "number": MessageValue };
    "settings-network-ip-addresses": {};
    "settings-network-ip-addresses.description": { "example": MessageValue };
    "settings-network-ip-automatic-dns": {};
    "settings-network-ip-automatic-dns.description": {};
    "settings-network-ip-automatic-routes": {};
    "settings-network-ip-automatic-routes.description": {};
    "settings-network-ip-dhcp": {};
    "settings-network-ip-disabled": {};
    "settings-network-ip-dns-first": {};
    "settings-network-ip-dns-separate": {};
    "settings-network-ip-dns-servers": { "family": MessageValue };
    "settings-network-ip-edit": { "family": MessageValue };
    "settings-network-ip-ignore": {};
    "settings-network-ip-link-local": {};
    "settings-network-ip-manual": {};
    "settings-network-ip-method": {};
    "settings-network-ip-method.label": { "family": MessageValue };
    "settings-network-ip-remove-address": {};
    "settings-network-ip-router": { "family": MessageValue };
    "settings-network-ip-routes": {};
    "settings-network-ip-routes.description": {};
    "settings-network-ip-search-domains": {};
    "settings-network-ip-search-domains.description": {};
    "settings-network-ip-search-domains.label": { "family": MessageValue };
    "settings-network-ip-shared": {};
    "settings-network-join": { "network": MessageValue };
    "settings-network-join-enterprise": {};
    "settings-network-join-failed": {};
    "settings-network-join-password": {};
    "settings-network-join-sign-in-failed": {};
    "settings-network-join-wrong-password": {};
    "settings-network-known": {};
    "settings-network-known-count": { "count": MessageValue };
    "settings-network-known-in-range": {};
    "settings-network-link-connected": {};
    "settings-network-link-connecting": {};
    "settings-network-link-disconnected": {};
    "settings-network-link-unplugged": {};
    "settings-network-mac-builtin": {};
    "settings-network-mac-custom": {};
    "settings-network-mac-private-off": {};
    "settings-network-mac-random": {};
    "settings-network-mac-stable": {};
    "settings-network-metered": {};
    "settings-network-metered-automatic": {};
    "settings-network-metered-no": {};
    "settings-network-metered-yes": {};
    "settings-network-more": {};
    "settings-network-mtu": {};
    "settings-network-mtu.description": {};
    "settings-network-mtu.label": {};
    "settings-network-name": {};
    "settings-network-not-connected": {};
    "settings-network-optional": {};
    "settings-network-password": {};
    "settings-network-password-saved": {};
    "settings-network-phone": {};
    "settings-network-private-address": {};
    "settings-network-private-key": {};
    "settings-network-private-key-password": {};
    "settings-network-private-key-password.placeholder": {};
    "settings-network-proxy": {};
    "settings-network-proxy-error-host": {};
    "settings-network-proxy-error-port": {};
    "settings-network-proxy-error-url": {};
    "settings-network-proxy-http": {};
    "settings-network-proxy-https": {};
    "settings-network-proxy-manual": {};
    "settings-network-proxy-off": {};
    "settings-network-proxy-port": {};
    "settings-network-proxy-port.label": { "protocol": MessageValue };
    "settings-network-proxy-save-failed": {};
    "settings-network-proxy-server": {};
    "settings-network-proxy-server.label": { "protocol": MessageValue };
    "settings-network-proxy-skip": {};
    "settings-network-proxy-socks": {};
    "settings-network-proxy-url": {};
    "settings-network-proxy.description": {};
    "settings-network-radio-band": { "band": MessageValue };
    "settings-network-remove-action": {};
    "settings-network-remove-connection": {};
    "settings-network-remove-description": {};
    "settings-network-remove-title": { "name": MessageValue };
    "settings-network-remove-vpn": {};
    "settings-network-route-network": {};
    "settings-network-route-priority": {};
    "settings-network-route-remove": {};
    "settings-network-router": {};
    "settings-network-save": {};
    "settings-network-saving": {};
    "settings-network-security": {};
    "settings-network-security-enterprise": {};
    "settings-network-security-open": {};
    "settings-network-security-owe": {};
    "settings-network-security-psk": {};
    "settings-network-security-sae": {};
    "settings-network-security-type": {};
    "settings-network-security-wep": {};
    "settings-network-server-domain": {};
    "settings-network-server-domain.description": {};
    "settings-network-signal-excellent": {};
    "settings-network-signal-fair": {};
    "settings-network-signal-good": {};
    "settings-network-signal-weak": {};
    "settings-network-this-computer": {};
    "settings-network-traffic": {};
    "settings-network-unavailable": {};
    "settings-network-unverified": {};
    "settings-network-up": {};
    "settings-network-username": {};
    "settings-network-vpn": {};
    "settings-network-vpn-add": {};
    "settings-network-vpn-import": {};
    "settings-network-vpn-import.description": {};
    "settings-network-vpn-importing": {};
    "settings-network-vpn-none": {};
    "settings-network-vpn-off": {};
    "settings-network-wifi": {};
    "settings-network-wifi-connect-failed": {};
    "settings-network-wifi-connected": { "network": MessageValue };
    "settings-network-wifi-enterprise": {};
    "settings-network-wifi-hardware-off": {};
    "settings-network-wifi-off": {};
    "settings-network-wifi-others": {};
    "settings-network-wifi-saved": {};
    "settings-network-wifi-saved-password-failed": {};
    "settings-network-wifi-searching": {};
    "settings-network-wifi-settings": {};
    "settings-network-wired-connected": { "speed": MessageValue };
    "settings-network-wireguard": {};
    "settings-network-wireguard-add": {};
    "settings-network-wireguard-add-preshared-key": {};
    "settings-network-wireguard-adding": {};
    "settings-network-wireguard-addresses": {};
    "settings-network-wireguard-allowed-ips": {};
    "settings-network-wireguard-allowed-ips.description": {};
    "settings-network-wireguard-copied": {};
    "settings-network-wireguard-copy": {};
    "settings-network-wireguard-dialog": {};
    "settings-network-wireguard-endpoint": {};
    "settings-network-wireguard-error-addresses": {};
    "settings-network-wireguard-error-allowed-ips": {};
    "settings-network-wireguard-error-endpoint": {};
    "settings-network-wireguard-error-keepalive": {};
    "settings-network-wireguard-error-preshared-key": {};
    "settings-network-wireguard-error-private-key": {};
    "settings-network-wireguard-error-server-key": {};
    "settings-network-wireguard-generate": {};
    "settings-network-wireguard-keepalive": {};
    "settings-network-wireguard-keepalive.description": {};
    "settings-network-wireguard-keepalive.placeholder": {};
    "settings-network-wireguard-name-example": {};
    "settings-network-wireguard-no-preshared-key": {};
    "settings-network-wireguard-no-preshared-key.description": {};
    "settings-network-wireguard-open": {};
    "settings-network-wireguard-open.description": {};
    "settings-network-wireguard-preshared-key": {};
    "settings-network-wireguard-preshared-key-dialog": {};
    "settings-network-wireguard-preshared-key.description": {};
    "settings-network-wireguard-public-key": { "key": MessageValue };
    "settings-network-wireguard-public-key-pending": {};
    "settings-network-wireguard-server-key": {};
    "settings-no-systems": {};
    "settings-other-systems": {};
    "settings-page-devices": {};
    "settings-page-home": {};
    "settings-page-privacy-security": {};
    "settings-passphrase-length": {};
    "settings-passwords-apps": {};
    "settings-passwords-apps-allowed": {};
    "settings-passwords-apps-allowed-hint": {};
    "settings-passwords-apps-description": {};
    "settings-passwords-apps-locked": {};
    "settings-passwords-contents": { "count": MessageValue };
    "settings-passwords-fingerprint": {};
    "settings-passwords-fingerprint-description": {};
    "settings-passwords-fingerprint-on": {};
    "settings-passwords-fingerprint-on-description": {};
    "settings-passwords-forget": {};
    "settings-passwords-forget-description": { "app": MessageValue };
    "settings-passwords-forget-for": { "app": MessageValue };
    "settings-passwords-forget-title": { "app": MessageValue };
    "settings-passwords-history": {};
    "settings-passwords-history-clear": {};
    "settings-passwords-history-clear-button": {};
    "settings-passwords-history-clear-confirm": {};
    "settings-passwords-history-clear-title": {};
    "settings-passwords-history-deleted": { "app": MessageValue; "item": MessageValue };
    "settings-passwords-history-deleted-unnamed": { "app": MessageValue };
    "settings-passwords-history-denied": { "app": MessageValue; "item": MessageValue };
    "settings-passwords-history-denied-unnamed": { "app": MessageValue };
    "settings-passwords-history-read": { "app": MessageValue; "item": MessageValue };
    "settings-passwords-history-read-unnamed": { "app": MessageValue };
    "settings-passwords-history-saved": { "app": MessageValue; "item": MessageValue };
    "settings-passwords-history-saved-unnamed": { "app": MessageValue };
    "settings-passwords-history-signed": { "app": MessageValue; "item": MessageValue };
    "settings-passwords-history-signed-unnamed": { "app": MessageValue };
    "settings-passwords-lock": {};
    "settings-passwords-lock-with-screen": {};
    "settings-passwords-locked": {};
    "settings-passwords-not-running": {};
    "settings-passwords-pin": {};
    "settings-passwords-pin-description": {};
    "settings-passwords-pin-locked": {};
    "settings-passwords-protected": {};
    "settings-passwords-protected-chip": {};
    "settings-passwords-seal": {};
    "settings-passwords-seal-description": {};
    "settings-passwords-seal-title": {};
    "settings-passwords-ssh": {};
    "settings-passwords-ssh-add": {};
    "settings-passwords-ssh-add-description": {};
    "settings-passwords-ssh-add-row": {};
    "settings-passwords-ssh-add-title": {};
    "settings-passwords-ssh-added": { "when": MessageValue };
    "settings-passwords-ssh-chip": {};
    "settings-passwords-ssh-chip-description": {};
    "settings-passwords-ssh-chip-unsupported": {};
    "settings-passwords-ssh-confirm": {};
    "settings-passwords-ssh-confirm-label": { "name": MessageValue };
    "settings-passwords-ssh-copy-public": {};
    "settings-passwords-ssh-in-chip": {};
    "settings-passwords-ssh-load": {};
    "settings-passwords-ssh-more": { "name": MessageValue };
    "settings-passwords-ssh-name": {};
    "settings-passwords-ssh-name-placeholder": {};
    "settings-passwords-ssh-put-away": {};
    "settings-passwords-ssh-remove-chip": {};
    "settings-passwords-ssh-remove-description": {};
    "settings-passwords-ssh-remove-title": { "name": MessageValue };
    "settings-passwords-ssh-type": {};
    "settings-passwords-ssh-type-hybrid": {};
    "settings-passwords-ssh-unnamed": {};
    "settings-passwords-stores": {};
    "settings-passwords-stores-count": { "count": MessageValue };
    "settings-passwords-title": {};
    "settings-passwords-unlock": {};
    "settings-pen-action-back": {};
    "settings-pen-action-description": {};
    "settings-pen-action-eraser": {};
    "settings-pen-action-forward": {};
    "settings-pen-action-gust": {};
    "settings-pen-action-keys": {};
    "settings-pen-action-keys-unset": {};
    "settings-pen-action-middle": {};
    "settings-pen-action-notes": {};
    "settings-pen-action-nothing": {};
    "settings-pen-action-right": {};
    "settings-pen-action-screenshot": {};
    "settings-pen-action-switch-monitor": {};
    "settings-pen-battery": {};
    "settings-pen-battery-charging": {};
    "settings-pen-buttons": {};
    "settings-pen-cancel": {};
    "settings-pen-clear": {};
    "settings-pen-eraser": {};
    "settings-pen-eraser-erases": {};
    "settings-pen-eraser-feel": {};
    "settings-pen-feel-firm": {};
    "settings-pen-feel-soft": {};
    "settings-pen-hand": {};
    "settings-pen-keys-description": {};
    "settings-pen-lower-button": {};
    "settings-pen-tablet-all-displays": {};
    "settings-pen-tablet-display": {};
    "settings-pen-tablet-proportions": {};
    "settings-pen-tablet-proportions-description": {};
    "settings-pen-test": {};
    "settings-pen-tip-feel": {};
    "settings-pen-upper-button": {};
    "settings-permissions-empty": {};
    "settings-permissions-unavailable": {};
    "settings-pinned": {};
    "settings-post-add-open": {};
    "settings-post-choose-folder": {};
    "settings-post-copy-picture": {};
    "settings-post-copy-text": {};
    "settings-post-devices": {};
    "settings-post-folder": {};
    "settings-post-folder-default": {};
    "settings-post-folder-downloads": {};
    "settings-post-localsend": {};
    "settings-post-localsend-link": {};
    "settings-post-make-home": {};
    "settings-post-name": {};
    "settings-post-name.description": {};
    "settings-post-pair": {};
    "settings-post-pair-waiting": {};
    "settings-post-pair.description": { "name": MessageValue };
    "settings-post-public": { "network": MessageValue };
    "settings-post-public.description": {};
    "settings-post-remove": { "device": MessageValue };
    "settings-post-visibility": {};
    "settings-post-visibility-everyone": {};
    "settings-post-visibility-no-one": {};
    "settings-post-visibility-your-devices": {};
    "settings-power-backlight": {};
    "settings-power-backlight-high": {};
    "settings-power-backlight-low": {};
    "settings-power-backlight-medium": {};
    "settings-power-backlight-off": {};
    "settings-power-button": {};
    "settings-power-button-ask": {};
    "settings-power-button-nothing": {};
    "settings-power-button-suspend": {};
    "settings-power-capacity": { "full": MessageValue; "design": MessageValue };
    "settings-power-charging": {};
    "settings-power-charging-at": { "power": MessageValue };
    "settings-power-charging-at-until-full": { "power": MessageValue; "time": MessageValue };
    "settings-power-charging-until-full": { "time": MessageValue };
    "settings-power-cycles": { "count": MessageValue; "cycles": MessageValue };
    "settings-power-device-controller": {};
    "settings-power-device-headphones": {};
    "settings-power-device-keyboard": {};
    "settings-power-device-mouse": {};
    "settings-power-device-other": {};
    "settings-power-device-pen": {};
    "settings-power-device-phone": {};
    "settings-power-device-speaker": {};
    "settings-power-device-tablet": {};
    "settings-power-device-touchpad": {};
    "settings-power-devices": {};
    "settings-power-dim": {};
    "settings-power-duration-hours": { "hours": MessageValue };
    "settings-power-duration-hours-minutes": { "hours": MessageValue; "minutes": MessageValue };
    "settings-power-duration-minutes": { "minutes": MessageValue };
    "settings-power-duration-under-minute": {};
    "settings-power-empty": {};
    "settings-power-full": {};
    "settings-power-health": {};
    "settings-power-inactive": {};
    "settings-power-limit": {};
    "settings-power-limit-applied": { "level": MessageValue };
    "settings-power-limit-applied-description": {};
    "settings-power-limit-automatic": {};
    "settings-power-limit-description": {};
    "settings-power-limit-description-at": { "level": MessageValue };
    "settings-power-limit-elsewhere-changed": { "level": MessageValue };
    "settings-power-limit-elsewhere-off": {};
    "settings-power-limit-elsewhere-on": { "level": MessageValue };
    "settings-power-limit-failed": {};
    "settings-power-limit-stops-at": { "level": MessageValue };
    "settings-power-limited": {};
    "settings-power-limited-hot": {};
    "settings-power-limited-lap": {};
    "settings-power-limited-lap-hot": {};
    "settings-power-mode": {};
    "settings-power-more": {};
    "settings-power-never": {};
    "settings-power-not-charging": {};
    "settings-power-on-battery": {};
    "settings-power-on-battery-using": { "power": MessageValue };
    "settings-power-profile-balanced": {};
    "settings-power-profile-balanced.description": {};
    "settings-power-profile-performance": {};
    "settings-power-profile-performance.description": {};
    "settings-power-profile-saver": {};
    "settings-power-profile-saver.description": {};
    "settings-power-saver-level": {};
    "settings-power-saver-low-battery": {};
    "settings-power-screen-off": {};
    "settings-power-show-percentage": {};
    "settings-power-show-percentage-description": {};
    "settings-power-suspend-battery": {};
    "settings-power-suspend-inactive": {};
    "settings-power-suspend-plugged-in": {};
    "settings-power-time-left": { "time": MessageValue };
    "settings-power-time-left-using": { "time": MessageValue; "power": MessageValue };
    "settings-power-title": {};
    "settings-power-watt-hours": { "value": MessageValue };
    "settings-printers-add": {};
    "settings-printers-add-button": {};
    "settings-printers-add-open": {};
    "settings-printers-address": {};
    "settings-printers-color": {};
    "settings-printers-color-color": {};
    "settings-printers-color-gray": {};
    "settings-printers-default": {};
    "settings-printers-driver-title": { "name": MessageValue };
    "settings-printers-empty": {};
    "settings-printers-job-cancel": {};
    "settings-printers-job-held": {};
    "settings-printers-job-printing": {};
    "settings-printers-job-untitled": {};
    "settings-printers-job-waiting": {};
    "settings-printers-no-drivers": {};
    "settings-printers-none-found": {};
    "settings-printers-paper": {};
    "settings-printers-queue": {};
    "settings-printers-remove": {};
    "settings-printers-remove-confirm": { "name": MessageValue };
    "settings-printers-remove-confirm-description": {};
    "settings-printers-searching": {};
    "settings-printers-sides": {};
    "settings-printers-sides-long": {};
    "settings-printers-sides-off": {};
    "settings-printers-sides-short": {};
    "settings-printers-status-cant-print": {};
    "settings-printers-status-cover-open": {};
    "settings-printers-status-jam": {};
    "settings-printers-status-low-ink": {};
    "settings-printers-status-low-paper": {};
    "settings-printers-status-low-toner": {};
    "settings-printers-status-no-ink": {};
    "settings-printers-status-no-paper": {};
    "settings-printers-status-no-toner": {};
    "settings-printers-status-offline": {};
    "settings-printers-status-paused": {};
    "settings-printers-status-printing": {};
    "settings-printers-status-ready": {};
    "settings-printers-supplies": {};
    "settings-printers-supply-some": {};
    "settings-printers-supply-unknown": {};
    "settings-printers-test-page": {};
    "settings-printers-test-page-sent": {};
    "settings-printers-unavailable": {};
    "settings-privacy-app-access": {};
    "settings-privacy-camera-allow": {};
    "settings-privacy-cleanup": {};
    "settings-privacy-clear": {};
    "settings-privacy-clear-description": {};
    "settings-privacy-clear-history-open": {};
    "settings-privacy-clear-title": {};
    "settings-privacy-delete-after": {};
    "settings-privacy-delete-screenshots": {};
    "settings-privacy-delete-temp": {};
    "settings-privacy-empty-trash": {};
    "settings-privacy-file-history": {};
    "settings-privacy-keep-forever": {};
    "settings-privacy-keep-history": {};
    "settings-privacy-lock-after": {};
    "settings-privacy-lock-immediately": {};
    "settings-privacy-lock-when-off": {};
    "settings-privacy-lookups": {};
    "settings-privacy-microphone-allow": {};
    "settings-privacy-online": {};
    "settings-privacy-remember-files": {};
    "settings-privacy-screen-lock": {};
    "settings-privacy-screen-off": {};
    "settings-privacy-screen-off-never": {};
    "settings-protection-cancel": {};
    "settings-protection-remove": {};
    "settings-protection-restart": {};
    "settings-protection-set-up": {};
    "settings-protection-turn-on": {};
    "settings-protection-unavailable": {};
    "settings-region-formats": {};
    "settings-region-formats-language": {};
    "settings-region-formats-next-sign-in": { "sample": MessageValue };
    "settings-region-language": {};
    "settings-region-language-next-sign-in": {};
    "settings-remote-login": {};
    "settings-remote-login-account-label": { "account": MessageValue };
    "settings-remote-login-addresses": {};
    "settings-remote-login-after-start": {};
    "settings-remote-login-disconnect": {};
    "settings-remote-login-disconnect-description": {};
    "settings-remote-login-disconnect-title": { "account": MessageValue; "address": MessageValue };
    "settings-remote-login-host-keys": {};
    "settings-remote-login-host-keys-explained": {};
    "settings-remote-login-key": {};
    "settings-remote-login-key-add": {};
    "settings-remote-login-key-add-button": {};
    "settings-remote-login-key-add-description": {};
    "settings-remote-login-key-add-title": {};
    "settings-remote-login-key-choose": {};
    "settings-remote-login-key-copy-fingerprint": {};
    "settings-remote-login-key-more": { "name": MessageValue };
    "settings-remote-login-key-remove-description": {};
    "settings-remote-login-key-remove-title": { "name": MessageValue };
    "settings-remote-login-key-unnamed": {};
    "settings-remote-login-keys": {};
    "settings-remote-login-kind-security-key": { "kind": MessageValue };
    "settings-remote-login-off": {};
    "settings-remote-login-on-everywhere": {};
    "settings-remote-login-on-home": {};
    "settings-remote-login-passwords": {};
    "settings-remote-login-passwords-allow": {};
    "settings-remote-login-passwords-title": {};
    "settings-remote-login-passwords-warning": {};
    "settings-remote-login-public": {};
    "settings-remote-login-public-allow": {};
    "settings-remote-login-public-title": {};
    "settings-remote-login-public-warning": {};
    "settings-remote-login-reachable": {};
    "settings-remote-login-safety": {};
    "settings-remote-login-session": { "account": MessageValue; "address": MessageValue };
    "settings-remote-login-session-since": { "when": MessageValue };
    "settings-remote-login-sessions": {};
    "settings-remote-login-turn-on-description": {};
    "settings-remote-login-turn-on-title": {};
    "settings-remote-login.description": {};
    "settings-restart": {};
    "settings-restart-description": {};
    "settings-scan": {};
    "settings-schemas-unavailable": {};
    "settings-search": {};
    "settings-search-empty": {};
    "settings-secure-boot-code-hint": {};
    "settings-secure-boot-gave-up-description": {};
    "settings-secure-boot-missed-description": {};
    "settings-secure-boot-missed-note": {};
    "settings-secure-boot-missed-note-trusted": {};
    "settings-secure-boot-next-title": {};
    "settings-secure-boot-none-description": {};
    "settings-secure-boot-none-title": {};
    "settings-secure-boot-not-set-up": {};
    "settings-secure-boot-off": {};
    "settings-secure-boot-pending-description": {};
    "settings-secure-boot-pending-title": {};
    "settings-secure-boot-ready": {};
    "settings-secure-boot-show-code": {};
    "settings-secure-boot-step-choose": { "option": MessageValue };
    "settings-secure-boot-step-confirm": { "question": MessageValue; "yes": MessageValue };
    "settings-secure-boot-step-password": { "prompt": MessageValue; "key": MessageValue };
    "settings-secure-boot-step-press": { "screen": MessageValue };
    "settings-secure-boot-steps": {};
    "settings-secure-boot-steps-description": {};
    "settings-secure-boot-without-key": {};
    "settings-secure-boot-without-key-unencrypted": {};
    "settings-secure-boot-wrong-code": { "error": MessageValue; "ok": MessageValue };
    "settings-security-anti-cheat": {};
    "settings-security-anti-cheat-luft-key": {};
    "settings-security-anti-cheat-ready": {};
    "settings-security-anti-cheat-ready-description": {};
    "settings-security-anti-cheat-removing": {};
    "settings-security-chip": {};
    "settings-security-chip-description": {};
    "settings-security-could-be-safer": {};
    "settings-security-encrypted": {};
    "settings-security-encrypted-secure-boot": {};
    "settings-security-hardware": {};
    "settings-security-hardware-description": { "summary": MessageValue; "level": MessageValue; "highest": MessageValue };
    "settings-security-hardware-fix-firmware": { "count": MessageValue };
    "settings-security-hardware-fix-maker": { "count": MessageValue };
    "settings-security-hardware-fix-system": { "count": MessageValue };
    "settings-security-hardware-fix-unknown": { "count": MessageValue };
    "settings-security-hardware-highest": {};
    "settings-security-hardware-inactive": {};
    "settings-security-hardware-level-0": {};
    "settings-security-hardware-level-1": {};
    "settings-security-hardware-level-2": {};
    "settings-security-hardware-level-3": {};
    "settings-security-hardware-level-4": {};
    "settings-security-hardware-level-5": {};
    "settings-security-hardware-next": {};
    "settings-security-key-enter": {};
    "settings-security-key-steps-remove": {};
    "settings-security-key-steps-remove-description": {};
    "settings-security-key-steps-remove-missed": {};
    "settings-security-later": {};
    "settings-security-not-encrypted-description": {};
    "settings-security-protected": {};
    "settings-security-protections": {};
    "settings-security-restart-now": {};
    "settings-security-secure-boot": {};
    "settings-security-secure-boot-off-description": {};
    "settings-security-secure-boot-unfinished": {};
    "settings-security-signed-startup": {};
    "settings-security-signed-startup-purpose": {};
    "settings-security-starts-differently-description": { "action": MessageValue; "page": MessageValue };
    "settings-security-try-again": {};
    "settings-see-through": {};
    "settings-see-through-add": {};
    "settings-see-through-add-title": {};
    "settings-see-through-amount": {};
    "settings-see-through-description": {};
    "settings-see-through-remove": { "app": MessageValue };
    "settings-see-through-text": {};
    "settings-sharing": {};
    "settings-sharing-active": {};
    "settings-sharing-allowed-since": { "when": MessageValue };
    "settings-sharing-apps": {};
    "settings-sharing-can-control": {};
    "settings-sharing-can-input": {};
    "settings-sharing-can-screen": {};
    "settings-sharing-can-windows-private": {};
    "settings-sharing-can-windows-record": {};
    "settings-sharing-can-windows-see": {};
    "settings-sharing-can-windows-use": {};
    "settings-sharing-empty": {};
    "settings-sharing-revoke": {};
    "settings-sharing-revoke-active": {};
    "settings-sharing-revoke-description": {};
    "settings-sharing-revoke-title": { "app": MessageValue };
    "settings-sharing-unknown-app": {};
    "settings-shortcuts-add": {};
    "settings-shortcuts-add-button": {};
    "settings-shortcuts-add-open": {};
    "settings-shortcuts-cancel": {};
    "settings-shortcuts-category-media": {};
    "settings-shortcuts-category-screenshots": {};
    "settings-shortcuts-category-system": {};
    "settings-shortcuts-category-tiling": {};
    "settings-shortcuts-category-windows": {};
    "settings-shortcuts-category-workspaces": {};
    "settings-shortcuts-custom": {};
    "settings-shortcuts-custom-command": {};
    "settings-shortcuts-custom-name": {};
    "settings-shortcuts-custom-shortcut": {};
    "settings-shortcuts-custom-taken": { "name": MessageValue };
    "settings-shortcuts-edit": {};
    "settings-shortcuts-needs-modifier": {};
    "settings-shortcuts-no-match": { "query": MessageValue };
    "settings-shortcuts-not-set": {};
    "settings-shortcuts-or": {};
    "settings-shortcuts-press-keys": {};
    "settings-shortcuts-record-description": {};
    "settings-shortcuts-record-taken": { "name": MessageValue };
    "settings-shortcuts-remove": {};
    "settings-shortcuts-replace": {};
    "settings-shortcuts-reset": {};
    "settings-shortcuts-save": {};
    "settings-shortcuts-search": {};
    "settings-shortcuts-title": {};
    "settings-shortcuts-untitled": {};
    "settings-sound-app-automatic": {};
    "settings-sound-app-luft": {};
    "settings-sound-app-none": {};
    "settings-sound-app-output": { "app": MessageValue };
    "settings-sound-app-own": {};
    "settings-sound-apps": {};
    "settings-sound-balance": {};
    "settings-sound-balance-center": {};
    "settings-sound-balance-left": { "share": MessageValue };
    "settings-sound-balance-right": { "share": MessageValue };
    "settings-sound-choose": {};
    "settings-sound-custom": {};
    "settings-sound-custom-count": { "count": MessageValue };
    "settings-sound-input": {};
    "settings-sound-input-level": {};
    "settings-sound-kind-alerts": {};
    "settings-sound-kind-devices": {};
    "settings-sound-kind-devices.description": {};
    "settings-sound-kind-devices.preview": {};
    "settings-sound-kind-feedback": {};
    "settings-sound-kind-keyboard": {};
    "settings-sound-kind-keyboard.description": {};
    "settings-sound-kind-keyboard.preview": {};
    "settings-sound-kind-notifications": {};
    "settings-sound-kind-notifications.description": {};
    "settings-sound-kind-notifications.preview": {};
    "settings-sound-kind-recording": {};
    "settings-sound-kind-recording.description": {};
    "settings-sound-kind-recording.preview": {};
    "settings-sound-kind-screenshots": {};
    "settings-sound-kind-screenshots.description": {};
    "settings-sound-kind-screenshots.preview": {};
    "settings-sound-kind-sign-in": {};
    "settings-sound-kind-sign-in.description": {};
    "settings-sound-kind-sign-in.preview": {};
    "settings-sound-kind-volume": {};
    "settings-sound-kind-volume.description": {};
    "settings-sound-kind-volume.preview": {};
    "settings-sound-kinds": {};
    "settings-sound-louder": {};
    "settings-sound-louder-description": {};
    "settings-sound-mute": { "name": MessageValue };
    "settings-sound-name-charger": {};
    "settings-sound-name-delete-key": {};
    "settings-sound-name-device-added": {};
    "settings-sound-name-device-removed": {};
    "settings-sound-name-error": {};
    "settings-sound-name-key": {};
    "settings-sound-name-low-battery": {};
    "settings-sound-name-mail-sent": {};
    "settings-sound-name-new-mail": {};
    "settings-sound-name-notification": {};
    "settings-sound-name-question": {};
    "settings-sound-name-quiet-notification": {};
    "settings-sound-name-recording-started": {};
    "settings-sound-name-recording-stopped": {};
    "settings-sound-name-screenshot": {};
    "settings-sound-name-sign-in": {};
    "settings-sound-name-space-key": {};
    "settings-sound-name-volume": {};
    "settings-sound-name-warning": {};
    "settings-sound-notification-apps": {};
    "settings-sound-output": {};
    "settings-sound-play": { "sound": MessageValue };
    "settings-sound-profiles": {};
    "settings-sound-reset": { "sound": MessageValue };
    "settings-sound-reset-all": {};
    "settings-sound-set-choose": {};
    "settings-sound-set-choose-title": {};
    "settings-sound-set-folder": {};
    "settings-sound-set-folder-description": {};
    "settings-sound-set-skipped": { "files": MessageValue };
    "settings-sound-set-used": { "count": MessageValue };
    "settings-sound-system": {};
    "settings-sound-system-off": {};
    "settings-sound-system-on": {};
    "settings-sound-unmute": { "name": MessageValue };
    "settings-sound-volume": {};
    "settings-startup-empty": {};
    "settings-system-firmware-count": { "count": MessageValue };
    "settings-system-storage-of": { "total": MessageValue };
    "settings-tandem": {};
    "settings-tandem-description": {};
    "settings-taskbar-auto-hide": {};
    "settings-taskbar-badges": {};
    "settings-taskbar-bar": {};
    "settings-taskbar-bar-bottom": {};
    "settings-taskbar-bar-left": {};
    "settings-taskbar-bar-right": {};
    "settings-taskbar-bar-top": {};
    "settings-taskbar-element-clock": {};
    "settings-taskbar-element-dock": {};
    "settings-taskbar-element-gust": {};
    "settings-taskbar-element-status": {};
    "settings-taskbar-element-tray": {};
    "settings-taskbar-every-display": {};
    "settings-taskbar-hide-always": {};
    "settings-taskbar-hide-never": {};
    "settings-taskbar-hide-windows": {};
    "settings-taskbar-island-move": {};
    "settings-taskbar-look": {};
    "settings-taskbar-look-accent": {};
    "settings-taskbar-look-glass": {};
    "settings-taskbar-look-gradient": {};
    "settings-taskbar-look-solid": {};
    "settings-taskbar-look-transparent": {};
    "settings-taskbar-per-display": {};
    "settings-taskbar-per-workspace": {};
    "settings-taskbar-preset-centered": {};
    "settings-taskbar-preset-classic": {};
    "settings-taskbar-preset-mac": {};
    "settings-taskbar-preset-side": {};
    "settings-taskbar-preset-two": {};
    "settings-taskbar-presets": {};
    "settings-taskbar-shape": {};
    "settings-taskbar-shape-bar": {};
    "settings-taskbar-shape-floating": {};
    "settings-taskbar-shape-separate": {};
    "settings-taskbar-show-pinned": {};
    "settings-taskbar-shown": {};
    "settings-taskbar-size": {};
    "settings-taskbar-size-pixels": { "size": MessageValue };
    "settings-test-typing": {};
    "settings-themes-added": { "name": MessageValue };
    "settings-themes-applied": { "name": MessageValue };
    "settings-themes-changed": { "name": MessageValue };
    "settings-themes-delete": {};
    "settings-themes-delete-description": {};
    "settings-themes-delete-title": { "name": MessageValue };
    "settings-themes-duplicate": {};
    "settings-themes-export": {};
    "settings-themes-exported": { "name": MessageValue };
    "settings-themes-from-wallpaper": {};
    "settings-themes-import": {};
    "settings-themes-install": {};
    "settings-themes-install-description": {};
    "settings-themes-install-title": { "name": MessageValue };
    "settings-themes-more": { "name": MessageValue };
    "settings-themes-rename": {};
    "settings-themes-save-as": {};
    "settings-themes-undo": {};
    "settings-themes-update": {};
    "settings-tiling-gaps": {};
    "settings-tiling-gaps-large": {};
    "settings-tiling-gaps-medium": {};
    "settings-tiling-gaps-none": {};
    "settings-tiling-gaps-small": {};
    "settings-tiling-layout": {};
    "settings-tiling-layout-dwindle": {};
    "settings-tiling-layout-master": {};
    "settings-tiling-mode": {};
    "settings-tiling-mode-off": {};
    "settings-tiling-mode-scrolling": {};
    "settings-tiling-mode-tiling": {};
    "settings-tiling-new-at-end": {};
    "settings-tiling-new-beside": {};
    "settings-tiling-new-windows": {};
    "settings-tiling-shortcuts": {};
    "settings-unavailable": {};
    "settings-updates-add-key": {};
    "settings-updates-app-updates": {};
    "settings-updates-apps-count": { "count": MessageValue };
    "settings-updates-background": {};
    "settings-updates-background-description": {};
    "settings-updates-building": {};
    "settings-updates-channel": {};
    "settings-updates-channel-nightly": {};
    "settings-updates-channel-nightly-description": {};
    "settings-updates-channel-stable": {};
    "settings-updates-channel-stable-description": {};
    "settings-updates-channel-stable-none": {};
    "settings-updates-channel-stable-unknown": {};
    "settings-updates-channel-waiting-nightly": {};
    "settings-updates-channel-waiting-stable": {};
    "settings-updates-check": {};
    "settings-updates-checking": {};
    "settings-updates-checking-button": {};
    "settings-updates-done": {};
    "settings-updates-download": {};
    "settings-updates-download-size": { "size": MessageValue };
    "settings-updates-downloading": {};
    "settings-updates-failed": {};
    "settings-updates-firmware": {};
    "settings-updates-firmware-failed": {};
    "settings-updates-firmware-installing": {};
    "settings-updates-firmware-restart": {};
    "settings-updates-firmware-update": {};
    "settings-updates-go-back": {};
    "settings-updates-go-back-title": {};
    "settings-updates-last-checked": { "when": MessageValue };
    "settings-updates-look": {};
    "settings-updates-moving-nightly": {};
    "settings-updates-moving-stable": {};
    "settings-updates-needs-key": {};
    "settings-updates-never-checked": {};
    "settings-updates-nightly-confirm": {};
    "settings-updates-nightly-confirm-body": {};
    "settings-updates-nightly-confirm-title": {};
    "settings-updates-notes-title": { "version": MessageValue };
    "settings-updates-notes-title-new": {};
    "settings-updates-nvidia-ready": {};
    "settings-updates-previous-unversioned": {};
    "settings-updates-released": { "when": MessageValue };
    "settings-updates-restart": {};
    "settings-updates-restart-to-install": {};
    "settings-updates-returning": { "version": MessageValue };
    "settings-updates-returning-unversioned": {};
    "settings-updates-rolling-back": {};
    "settings-updates-schedule-daily": {};
    "settings-updates-schedule-never": {};
    "settings-updates-schedule-weekly": {};
    "settings-updates-see-new": {};
    "settings-updates-stable-confirm": {};
    "settings-updates-stable-confirm-body": {};
    "settings-updates-stable-confirm-title": {};
    "settings-updates-standard-ready": {};
    "settings-updates-stay": { "version": MessageValue };
    "settings-updates-stay-nightly": {};
    "settings-updates-stay-nightly-body": {};
    "settings-updates-stay-nightly-title": {};
    "settings-updates-stay-stable": {};
    "settings-updates-stay-stable-body": {};
    "settings-updates-stay-stable-title": {};
    "settings-updates-stay-unversioned": {};
    "settings-updates-stop": {};
    "settings-updates-switch": {};
    "settings-updates-switching-nvidia": {};
    "settings-updates-switching-standard": {};
    "settings-updates-unavailable": {};
    "settings-updates-up-to-date": {};
    "settings-updates-variant-nvidia": {};
    "settings-updates-variant-nvidia-reason": {};
    "settings-updates-variant-standard": {};
    "settings-updates-variant-standard-reason": {};
    "settings-updates-version": { "version": MessageValue };
    "settings-updates-version-available": { "version": MessageValue };
    "settings-updates-version-available-new": {};
    "settings-updates-version-new": {};
    "settings-updates-version-staged": { "version": MessageValue };
    "settings-updates-version-staged-new": {};
    "settings-usb-allow": {};
    "settings-usb-forget": {};
    "settings-usb-known-only-confirm": {};
    "settings-usb-known-only-title": {};
    "settings-usb-known-only-warning": {};
    "settings-usb-mode": {};
    "settings-usb-mode-known-only": {};
    "settings-usb-mode-known-only-description": {};
    "settings-usb-mode-no-drives": {};
    "settings-usb-mode-no-drives-description": {};
    "settings-usb-mode-off": {};
    "settings-usb-mode-off-description": {};
    "settings-usb-mode-while-locked": {};
    "settings-usb-mode-while-locked-description": {};
    "settings-usb-trusted": {};
    "settings-usb-trusted-hint": {};
    "settings-usb-turn-off": {};
    "settings-usb-turn-off-title": {};
    "settings-usb-turn-off-warning": {};
    "settings-usb-waiting-count": { "count": MessageValue };
    "settings-users-administrator": {};
    "settings-users-cancel": {};
    "settings-users-close": {};
    "settings-users-done": {};
    "settings-users-fingerprint-add": {};
    "settings-users-fingerprint-add-open": {};
    "settings-users-fingerprint-another": {};
    "settings-users-fingerprint-remove": { "finger": MessageValue };
    "settings-users-fingerprint-remove-description": { "finger": MessageValue };
    "settings-users-fingerprint-remove-title": {};
    "settings-users-fingerprints": {};
    "settings-users-keys": {};
    "settings-users-keys-add-again": {};
    "settings-users-keys-add-card": {};
    "settings-users-keys-add-card-open": {};
    "settings-users-keys-add-key-open": {};
    "settings-users-keys-card": {};
    "settings-users-keys-card-added": {};
    "settings-users-keys-card-pin": {};
    "settings-users-keys-insert-card": {};
    "settings-users-keys-key": {};
    "settings-users-keys-lock": {};
    "settings-users-keys-remove-card": {};
    "settings-users-keys-remove-card-title": {};
    "settings-users-keys-remove-key": {};
    "settings-users-keys-remove-key-title": {};
    "settings-users-keys-standing-add-again": {};
    "settings-users-keys-standing-refused": {};
    "settings-users-kiosk": {};
    "settings-users-name": {};
    "settings-users-name-title": {};
    "settings-users-one-app": {};
    "settings-users-others": {};
    "settings-users-password-change": {};
    "settings-users-password-change-title": {};
    "settings-users-password-change-title-open": {};
    "settings-users-password-changing": {};
    "settings-users-password-confirm": {};
    "settings-users-password-confirm-placeholder": {};
    "settings-users-password-contains-name": {};
    "settings-users-password-current": {};
    "settings-users-password-dictionary-word": {};
    "settings-users-password-mismatch": {};
    "settings-users-password-new": {};
    "settings-users-password-new-placeholder": { "count": MessageValue };
    "settings-users-password-rejected": {};
    "settings-users-password-set-title": {};
    "settings-users-password-set-title-open": {};
    "settings-users-password-too-short": {};
    "settings-users-password-too-similar": {};
    "settings-users-password-too-simple": {};
    "settings-users-password-wait": { "seconds": MessageValue };
    "settings-users-password-wrong": {};
    "settings-users-picture": {};
    "settings-users-remove": {};
    "settings-users-save": {};
    "settings-users-sign-in": {};
    "settings-users-standard": {};
    "settings-users-try-again": {};
    "settings-version-nightly": { "release": MessageValue; "number": MessageValue };
    "settings-wallpaper-both": {};
    "settings-wallpaper-choose": {};
    "settings-wallpaper-for": {};
    "shelf-see-all": {};
    "sidebar-account": {};
    "sidebar-discover": {};
    "sidebar-extensions": {};
    "sidebar-installed": {};
    "sidebar-search": {};
    "sidebar-search-installed": {};
    "sidebar-updates": {};
    "source-file": {};
    "source-flathub": {};
    "source-folder": {};
    "source-store": {};
    "source-store-extension": {};
    "source-store-tool": {};
    "source-system": {};
    "source-system-from": { "origin": MessageValue };
    "source-trust-add": {};
    "source-trust-description": {};
    "source-trust-keys": { "count": MessageValue };
    "source-trust-title": { "name": MessageValue };
    "source-ubuntu": {};
    "sources-add-title": {};
    "sources-already-added": { "name": MessageValue };
    "sources-example": {};
    "sources-failed": {};
    "sources-installed-from": { "packages": MessageValue };
    "sources-remove": {};
    "sources-remove-nothing": {};
    "sources-remove-packages": { "count": MessageValue; "packages": MessageValue };
    "sources-source": {};
    "store-app-id": {};
    "store-branch": {};
    "store-copy-path": {};
    "store-debian": {};
    "store-empty": {};
    "store-extension-on": {};
    "store-extension-settings": {};
    "store-float-when-tiling": {};
    "store-follow": {};
    "store-install-location": {};
    "store-more": {};
    "store-no-extensions": {};
    "store-no-packages": {};
    "store-no-sources": {};
    "store-off": {};
    "store-on": {};
    "store-permissions": {};
    "store-pin-to-start": {};
    "store-preview": {};
    "store-projects": {};
    "store-promote": { "channel": MessageValue };
    "store-refresh-account": {};
    "store-refresh-developer": {};
    "store-release-approved-later": { "date": MessageValue; "by": MessageValue; "approved": MessageValue };
    "store-release-submitted": { "date": MessageValue };
    "store-remote-trust": {};
    "store-review-source": {};
    "store-rollout-confirm": { "action": MessageValue; "version": MessageValue };
    "store-see-through": {};
    "store-signature": {};
    "store-start-windows": {};
    "store-ubuntu": {};
    "store-update-group": {};
    "store-verified": {};
    "title-back": {};
    "title-discover": {};
    "title-extensions": {};
    "title-installed": {};
    "title-popular": {};
    "title-release": { "project": MessageValue; "version": MessageValue };
    "title-search": { "query": MessageValue };
    "title-sources": {};
    "title-updated": {};
    "title-updates": {};
    "ui-details": {};
    "ui-dialog-back": {};
    "ui-dialog-cancel": {};
    "ui-dialog-close": {};
    "ui-dialog-continue": {};
    "ui-dialog-done": {};
    "ui-edit-add-to-dictionary": {};
    "ui-edit-copy": {};
    "ui-edit-cut": {};
    "ui-edit-paste": {};
    "ui-edit-redo": {};
    "ui-edit-select-all": {};
    "ui-edit-undo": {};
    "ui-encryption-checking": {};
    "ui-finger-left-index": {};
    "ui-finger-left-index.inline": {};
    "ui-finger-left-little": {};
    "ui-finger-left-little.inline": {};
    "ui-finger-left-middle": {};
    "ui-finger-left-middle.inline": {};
    "ui-finger-left-ring": {};
    "ui-finger-left-ring.inline": {};
    "ui-finger-left-thumb": {};
    "ui-finger-left-thumb.inline": {};
    "ui-finger-right-index": {};
    "ui-finger-right-index.inline": {};
    "ui-finger-right-little": {};
    "ui-finger-right-little.inline": {};
    "ui-finger-right-middle": {};
    "ui-finger-right-middle.inline": {};
    "ui-finger-right-ring": {};
    "ui-finger-right-ring.inline": {};
    "ui-finger-right-thumb": {};
    "ui-finger-right-thumb.inline": {};
    "ui-fingerprint-added": {};
    "ui-fingerprint-disconnected": {};
    "ui-fingerprint-duplicate": {};
    "ui-fingerprint-failed": {};
    "ui-fingerprint-full": {};
    "ui-fingerprint-not-centered": {};
    "ui-fingerprint-place": { "finger": MessageValue };
    "ui-fingerprint-remove-and-retry": {};
    "ui-fingerprint-retry": {};
    "ui-fingerprint-stage-passed": {};
    "ui-fingerprint-stage-passed-swipe": {};
    "ui-fingerprint-swipe": { "finger": MessageValue };
    "ui-fingerprint-swipe-too-short": {};
    "ui-key-ctrl": {};
    "ui-key-shift": {};
    "ui-media-mute": {};
    "ui-media-pause": {};
    "ui-media-play": {};
    "ui-media-position": {};
    "ui-media-unmute": {};
    "ui-media-volume": {};
    "ui-passphrase-confirm": {};
    "ui-passphrase-field": {};
    "ui-passphrase-length": { "min": MessageValue };
    "ui-passphrase-mismatch": {};
    "ui-passphrase-type-again": {};
    "ui-password-hide": {};
    "ui-password-show": {};
    "ui-power-watts": { "watts": MessageValue };
    "ui-recovery-key-check": { "first": MessageValue; "second": MessageValue; "third": MessageValue };
    "ui-recovery-key-check-title": {};
    "ui-recovery-key-checked": {};
    "ui-recovery-key-copied": {};
    "ui-recovery-key-copy": {};
    "ui-recovery-key-copy-failed": {};
    "ui-recovery-key-label": { "key": MessageValue };
    "ui-recovery-key-print": {};
    "ui-recovery-key-print-failed": {};
    "ui-recovery-key-printing": {};
    "ui-recovery-key-save": {};
    "ui-recovery-key-save-failed": {};
    "ui-recovery-key-saved": {};
    "ui-recovery-key-word": { "number": MessageValue };
    "ui-recovery-key-word-wrong": { "number": MessageValue };
    "ui-recovery-key-write": {};
    "ui-recovery-key-write-description": {};
    "ui-recovery-key-write-title": {};
    "ui-recovery-key-written": {};
    "ui-remote-images-hidden": {};
    "ui-remote-images-show": {};
    "ui-row-managed": {};
    "ui-security-key-add-title": {};
    "ui-security-key-added": {};
    "ui-security-key-choose-pin": {};
    "ui-security-key-enter-pin": {};
    "ui-security-key-pin-confirm": {};
    "ui-security-key-pin-mismatch": {};
    "ui-security-key-plug-in": {};
    "ui-security-key-ready": {};
    "ui-security-key-touch": {};
    "ui-security-key-touch-again": {};
    "ui-security-key-waiting": {};
    "ui-select-placeholder": {};
    "ui-sign-in-add": {};
    "ui-sign-in-already-added": {};
    "ui-sign-in-blocked": {};
    "ui-sign-in-failed": {};
    "ui-sign-in-key-compromised": {};
    "ui-sign-in-key-not-allowed": {};
    "ui-sign-in-key-unverified": {};
    "ui-sign-in-managed": {};
    "ui-sign-in-no-card": {};
    "ui-sign-in-no-key": {};
    "ui-sign-in-not-authorized": {};
    "ui-sign-in-pin": {};
    "ui-sign-in-pin-too-simple": {};
    "ui-sign-in-timed-out": {};
    "ui-sign-in-wrong-pin": {};
    "ui-split-space": {};
    "ui-split-windows-size": { "size": MessageValue; "used": MessageValue };
    "ui-time-just-now": {};
    "ui-time-yesterday": { "time": MessageValue };
    "ui-toast-details": {};
    "ui-toast-dismiss": {};
    "ui-window-close": {};
    "ui-window-maximize": {};
    "ui-window-minimize": {};
    "ui-window-restore": {};
    "updates-batch": { "count": MessageValue };
    "updates-check-now": {};
    "updates-checking": {};
    "updates-count": { "count": MessageValue };
    "updates-failed": {};
    "updates-incomplete": {};
    "updates-moves-inside": {};
    "updates-moves-out": {};
    "updates-none-found": {};
    "updates-platforms": {};
    "updates-review": {};
    "updates-sabine-stranded": {};
    "updates-sabine-stranded-for": { "apps": MessageValue };
    "updates-sabine-waiting": { "version": MessageValue };
    "updates-sabine-waiting-for": { "apps": MessageValue };
    "updates-system": {};
    "updates-title": {};
    "updates-up-to-date": {};
    "updates-update": {};
    "updates-update-all": {};
    "updates-widens": {};
    "updates-with-restart": {};
    "verified-as": { "name": MessageValue };
  }
}

/** Who is signed in to schelf.store on this computer. */
export type Account = {
  email: string,
  name: string,
};

export type AccountState = {
  account: Account | null,
  invitations: Invitation[],
  notices: Notices,
};

export type Action = "install" | "remove" | "update";

export type AddedSource = {
  file: string,
  name: string,
  url: string,
  packages: string[],
};

/** How an app may notify. */
export type Alerts = {
  allow: boolean,
  banners: boolean,
  lockScreen: boolean,
  lockScreenContent: boolean,
  /** Whether the lock screen shows any app's notifications. */
  lockEnabled: boolean,
  /** Whether they stay in the list. */
  keep: boolean,
  sound: Sound,
  dnd: Interruptions,
};

/** What came of asking the store. */
export type Answer<T> = { state: "answered"; data: T } |
/** The store can't be reached, so what was there before still counts. */
{ state: "offline" } | { state: "signedOut" };

export type AppUpdate = {
  key: string,
  source: Source,
  id: string,
  desktop: string | null,
  name: string,
  icon: string | null,
  from: string | null,
  to: string | null,
  size: number,
  platform: boolean,
  installation: Installation | null,
  reference: string | null,
  package: string | null,
  store: StoreUpdate | null,
};

/** Something that happens once it's approved on a page in the browser. */
export type Approval = {
  id: string,
  /** The page that approves it. */
  url: string,
  status: ApprovalStatus,
  steps: Step[],
  /** Whether the page asks for a passkey. */
  passkey: boolean,
};

/** Something the person has to approve in the browser. */
export type ApprovalAction = { type: "release.rollback"; app: string; release: string } | { type: "release.inside-luft"; app: string; release: string } | { type: "channel.invite"; app: string; channel: string; email: string } | { type: "member.invite"; publisher: string; role: Role; to: Invitee } | { type: "member.role"; publisher: string; user: string; role: Role } | { type: "member.remove"; publisher: string; user: string } | { type: "publisher.domain"; publisher: string; domain?: string | null };

export type ApprovalStatus = "pending" | "done" | "failed" | "cancelled" | "expired";

export type Artifact = {
  part: string | null,
  platform: Platform,
  name: string,
  size: number,
};

export type Block = {
  kind: BlockKind,
  /** How many lists it's in. */
  depth?: number,
  number?: number,
  spans: Span[],
};

export type BlockKind = "heading" | "paragraph" | "item" | "code" | "quote";

export type Builder = "github-actions" | "developer";

/** What the pages show of an entry. */
export type CatalogApp = {
  id: string,
  kind: Kind,
  origin: Origin,
  name: string,
  summary: string,
  icon: string | null,
  /** Its first screenshot. */
  art: string | null,
  /** The first screenshot of it in dark colours. */
  artDark: string | null,
  /** A short clip of it at work. */
  video: string | null,
  brandColor: string | null,
  developer: string | null,
  package: string | null,
};

export type ChannelAccess = {
  channel: string,
  invites: ChannelInvite[],
  tokens: ChannelToken[],
};

export type ChannelInvite = {
  id: string,
  email: string,
  invited_by: string,
  created_at: string,
};

/** Something that downloads from a channel one has to be invited to. */
export type ChannelToken = {
  id: string,
  name: string,
  last_used_at: string | null,
};

/** Something the store looked at in a release. */
export type Check = {
  name: CheckName,
  status: CheckStatus,
  summary: string,
  /** What it found, by what that is. */
  facts: ([string, string])[],
  /** What it found, when that's more than a few facts. */
  raw: string | null,
};

export type CheckName = "namespace" | "version" | "platforms" | "files" | "attestation" | "listing" | "permissions" | "impersonation" | "extension" | "malware" | "inspection" | "diff" | "licence" | "other";

export type CheckStatus = "passed" | "warning" | "failed";

/** What a source is, before it's trusted. */
export type Checked = {
  revision: number,
  added: boolean,
  described: Described,
};

/** What you saw and agreed to before installing or updating a store app. */
export type Consent = {
  version: string,
  permissions: Declared | null,
  extension: ExtensionAccess | null,
  fullAccess: boolean,
};

/** How often something was installed and updated. */
export type Counts = {
  installs: number,
  updates: number,
};

export type DayCounts = {
  day: string,
} & Counts;

/**
 * What an app may use, in Luft's shared permission format. An app that
 * declares nothing runs in the sandbox every AppImage gets, unless you give
 * it full access.
 */
export type Declared = {
  network: boolean,
  filesystems: string[],
  devices: string[],
  talk: string[],
  own: string[],
  pipewire: boolean,
  x11: boolean,
  microphone: boolean,
  camera: boolean,
  record_windows: boolean,
  unsandboxed: string | null,
};

/**
 * What the system says about a draft: the sources in it and the keys their packages must be
 * signed with.
 */
export type Described = {
  file: string,
  sources: DescribedSource[],
  keys: SourceKey[],
};

export type DescribedSource = {
  id: string,
  name: string,
  url: string,
};

export type DesktopOption = "pinned" | "floating" | "transparent";

/** Where an app is in Start, and how its windows open. */
export type DesktopOptions = {
  pinned: boolean,
  floating: boolean,
  transparent: boolean,
};

/** A domain of the publisher's own that files are served from. */
export type Domain = {
  domain: string,
  status: DomainStatus,
  /** What has to be at its name servers. */
  records: DomainRecord[],
  /** What's still missing, in words. */
  waiting: string | null,
  checked_at: string | null,
};

export type DomainRecord = {
  type: string,
  name: string,
  value: string,
};

export type DomainStatus = "proving" | "connecting" | "active" | "paused";

/** Which program downloaded something. */
export type DownloadSource = "app" | "cli" | "sabine" | "other";

/** An installed app. */
export type Entry = {
  /** Whether the plan `remove/` and its key removes it. */
  removable: boolean,
  /** Why its store pulled it, when it did. */
  block: Revocation | null,
} & InstalledApp;

export type Extension = {
  id: string,
  name: string,
  description: string,
  version: string,
  path: string,
  /**
   * Where it comes from: `store`, `store-sandboxed`, `copy`, `development`,
   * `folder` or `own`.
   */
  origin: string,
  /** Copies of it elsewhere that are left alone. */
  ignored: string[],
  /** The oldest version of Luft it runs on. */
  luft: string,
  enabled: boolean,
  state: string,
  problem: string,
  permissions: string[],
  network: string[],
  listen: number[],
  settings: ExtensionSetting[],
  shortcuts: ExtensionShortcut[],
  page: boolean,
};

/**
 * What an extension asks for: permissions from the extension API, whether
 * it runs a program of its own, the hosts it connects to and the ports it
 * listens on.
 */
export type ExtensionAccess = {
  permissions: string[],
  helper: boolean,
  network: string[],
  listen: ListenPort[],
};

export type ExtensionChange = "enable" | "disable" | "reload" | "remove";

export type ExtensionChoice = {
  value: string,
  label: string,
};

export type ExtensionSetting = {
  key: string,
  kind: string,
  label: string,
  description: string,
  value: ExtensionSettingValue,
  depends: string | null,
  hidden: boolean,
  when: ExtensionSettingValue[],
  whenMin: number | null,
  whenMax: number | null,
  options: ExtensionChoice[],
  swatches: ExtensionChoice[],
  min: number | null,
  max: number | null,
  step: number | null,
  unit: string | null,
  page: string | null,
  images: string[],
};

/** What a setting is set to, or a control on an extension's page. */
export type ExtensionSettingValue = boolean | number | string | string[];

export type ExtensionShortcut = {
  key: string,
  label: string,
  accelerators: string[],
  default: string,
  changed: boolean,
};

/** Why an app closed right after it started. */
export type Failure = {
  crashed: boolean,
  missing: Missing | null,
  /** The system package that provides what's missing. */
  package: string | null,
  output: string[],
};

/** An address an updater in the app asks for new versions. */
export type Feed = {
  part: string | null,
  url: string,
};

export type FileKind = "flatpakRef" | "flatpakBundle" | "flatpakRepo" | "package" | "deb" | "appImage" | "appFolder" | "program";

/** Work that's done. */
export type Finished =
/** The apps with these keys were updated. */
{ kind: "updated"; keys: string[] } |
/** What this plan offered was done. */
{ kind: "ran"; plan: string } |
/** Another window or the command line did something. */
{ kind: "elsewhere" };

/** A folder an app was given. */
export type Folder = {
  path: string,
  readOnly: boolean,
};

/** How Luft installs a store app, and so how it updates and removes it. */
export type Format = "sabine" | "appimage" | "luft-extension";

/** The updates found, and which look at them it was. */
export type Found = {
  revision: number,
} & Updates;

/**
 * What the first page of the store shows. The store ranks what's featured;
 * the rest follows from what's on this computer, which stays here.
 */
export type Front = {
  featured: CatalogApp[],
  /** Apps like the ones you have. */
  suggested: CatalogApp[],
  popular: CatalogApp[],
  desktop: CatalogApp[],
  updated: CatalogApp[],
};

/** A drive an app was given, plugged in or not. */
export type GivenDrive = {
  uuid: string,
  drive: string,
  label: string,
  size: number,
  readOnly: boolean,
  pluggedIn: boolean,
};

export type Installation = "user" | "system";

export type InstalledApp = {
  key: string,
  source: Source,
  id: string,
  desktop: string | null,
  otherDesktops: string[],
  name: string,
  summary: string | null,
  icon: string | null,
  version: string | null,
  size: number,
  origin: string,
  installation: Installation | null,
  reference: string | null,
  package: string | null,
  path: string | null,
  commands: string[],
  services: PackageService[],
  /** The schelf.store app it was installed as. */
  listing: string | null,
};

/** A file to install, and why the program in it didn't start. */
export type Installing = {
  path: string,
  runError: string | null,
};

export type Intelligence = "none" | "on-device" | "online";

/** Which notifications of an app come through while Do Not Disturb is on. */
export type Interruptions = "never" | "urgent" | "always";

/** An invite-only channel of an app on schelf.store that you may follow. */
export type Invitation = {
  app: string,
  name: string,
  channel: string,
  page: string,
};

/** Who to invite to a publisher. */
export type Invitee = ({ email: string }) & { github?: never } | ({ github: string }) & { email?: never };

export type Kind = "app" | "extension";

/** The name and pictures an app goes by on this computer. */
export type Launcher = {
  /** What it calls itself. */
  own: string,
  custom: string | null,
  /** Whether it has an icon someone chose. */
  icon: boolean,
  /** The symbolic icon someone chose. */
  symbolic: string | null,
};

export type Links = {
  page: string,
  latest: string,
  json: string,
  feeds: Feed[],
};

/** A part of a longer list of apps. */
export type Listed = {
  items: CatalogApp[],
  more: boolean,
};

/** Something a publisher has in the store. */
export type ListedProject = {
  id: string,
  kind: Kind,
  format: ProjectFormat,
  name: string,
  icon: string | null,
  version: string | null,
  visibility: Visibility,
  installs_7d: number,
};

/** A port an extension takes connections on from devices on the network. */
export type ListenPort = {
  port: number,
  protocol: string,
};

export type Look = {
  strong?: boolean,
  emphasis?: boolean,
  code?: boolean,
  href?: string,
};

/** An invited channel you can't follow any more, to tell you about once. */
export type Lost = {
  name: string,
  channel: string,
};

export type Member = {
  user_id: string,
  name: string,
  email: string,
  role: Role,
  joined_at: string,
};

/** An invitation to a publisher, by email address or GitHub name. */
export type MemberInvite = {
  id: string,
  email: string | null,
  github: string | null,
  role: Role,
  invited_by: string | null,
  expires_at: string,
};

export type Members = {
  members: Member[],
  invites: MemberInvite[],
};

/** Something an app looked for when it started and didn't find. */
export type Missing = {
  kind: Need,
  name: string,
};

/** The start of the app ids a publisher may use. */
export type Namespace = {
  prefix: string,
  verified: boolean,
  verified_at: string | null,
};

export type Need = "library" | "program" | "perlModule" | "pythonModule" | "typelib";

/**
 * What to tell you about once: the channels you lost, and whether your
 * sign-in ended.
 */
export type Notices = {
  lost: Lost[],
  ended: boolean,
};

/** The same app on Flathub, which installs better than a `.deb` file can. */
export type OnFlathub = {
  id: string,
  name: string,
  summary: string | null,
  icon: string | null,
  verified: boolean,
};

/** A file with an app, a source of apps or a program inside. */
export type Opened = {
  kind: FileKind,
  path: string,
  /** What to call it, or the name of the file. */
  name: string,
  package: string | null,
  id: string | null,
  version: string | null,
  branch: string | null,
  /** The Flatpak runtime it needs. */
  runtime: string | null,
  license: string | null,
  publisher: string | null,
  summary: string | null,
  description: Block[],
  size: number | null,
  icon: string | null,
  /** The file name of its menu entry. */
  desktop: string | null,
  homepage: string | null,
  /** The address it's installed from. */
  url: string | null,
  /** The address it came from, or that its updates come from. */
  origin: string | null,
  /** The host of either address. */
  host: string | null,
  /** Whether it opens windows, rather than writing to a terminal. */
  graphical: boolean,
  installed: boolean,
  runsHere: boolean,
  /** Whether it's signed with a key this computer trusts. */
  verified: boolean,
  /** Why it asks to run outside a sandbox, when it does. */
  unsandboxed: string | null,
  permissions: Permissions | null,
  repository: Repository | null,
  repositoryError: string | null,
  flathub: OnFlathub | null,
  /** Whether Schelf can install it. */
  installable: boolean,
  /** What a store would list the same app as. */
  listing: string | null,
};

/** Something being installed, updated or removed, or that failed to be. */
export type Operation = {
  id: number,
  key: string,
  members: string[],
  title: string,
  action: Action,
  state: OperationState,
  error: string | null,
};

export type OperationState = "queued" | "running" | "failed";

export type Origin = "schelf" | "flathub" | "fedora";

export type Outcome = "done" | "failed";

/** A service of a system package that starts by itself, unless someone turned it off. */
export type PackageService = {
  unit: string,
  on: boolean,
};

export type PageAction = {
  label: string,
  danger: boolean,
  action: string,
};

export type PageItem = { type: "setting"; key: string } | { type: "text"; text: string } | { type: "row"; title: string; description: string | null; value: string | null; action: string | null } | { type: "switch"; title: string; description: string | null; checked: boolean; action: string } | { type: "choice"; title: string; description: string | null; value: string; options: PageOption[]; action: string } | { type: "slider"; title: string; description: string | null; value: number; min: number; max: number; step: number | null; unit: string | null; action: string } | { type: "button"; title: string; description: string | null; label: string; danger: boolean; action: string } | { type: "entry"; title: string; description: string | null; value: string; placeholder: string | null; action: string } | { type: "preview"; image: string; description: string } | { type: "sprite"; title: string; description: string | null; image: string; cell: number; columns: number; frames: number[]; rate: number; checked: boolean | null; action: string | null; actions: PageAction[] } | { type: "list"; empty: string | null; items: PageListItem[] } | { type: "taskbar-place"; element: string } | { type: "group"; title: string; description: string | null; value: string | null; items: PageItem[] } | { type: "page"; key: string; title: string; value: string | null; sections: PageSection[] };

export type PageListItem = {
  title: string,
  description: string | null,
  image: string | null,
  actions: PageAction[],
};

export type PageOption = {
  value: string,
  label: string,
  image: string | null,
};

export type PageSection = {
  title: string | null,
  description: string | null,
  items: PageItem[],
};

/** Files that belong together in a release. */
export type Part = {
  files: string[],
  platforms: Platform[],
  /** The command it installs. */
  tool: string | null,
};

export type Permissions = {
  shared: string[],
  sockets: string[],
  devices: string[],
  filesystems: string[],
  sessionBus: string[],
  systemBus: string[],
};

/** A picture that was downloaded. */
export type Picture = {
  path: string,
  /** Its width and height. */
  size: [number, number] | null,
};

/** The drives and folders an app was given on top of what its sandbox allows. */
export type Places = {
  drives: GivenDrive[],
  folders: Folder[],
  /** The drives there are to give. */
  available: PluggedDrive[],
  /** Why there's no telling which drives there are. */
  problem: string | null,
  /** Whether the app runs, and notices a change only when it starts again. */
  restart: boolean,
};

/** The systems a file runs on. */
export type Platform = "linux-x86_64" | "linux-aarch64" | "windows-x86_64" | "windows-aarch64" | "macos-aarch64" | "macos-x86_64" | "macos-universal" | "android" | "luft" | "luft-x86_64" | "luft-aarch64" | "any";

export type PlatformCounts = {
  platform: Platform,
} & Counts;

/** A drive plugged in now that an app could be given. */
export type PluggedDrive = {
  uuid: string,
  drive: string,
  label: string,
  size: number,
};

export type Privacy = {
  telemetry: Telemetry,
  ads: boolean,
  ai: Intelligence,
};

/** An app's page, as far as its store tells. */
export type Product = {
  /** How its store lists it, unless it's a package from a source that was added. */
  listing: CatalogApp | null,
  /** What installs it, when it can be installed here. */
  plan: string | null,
  description: Block[],
  /** What's new in this version. */
  notes: Block[],
  developer: string | null,
  /** Whether its store checked who made it. */
  verified: boolean,
  /** Who its store checked it comes from, such as a website. */
  verifiedAs: string | null,
  license: string | null,
  homepage: string | null,
  screenshots: Screenshot[],
  /** What its sandbox opens to it. */
  access: Permissions | null,
  extension: ExtensionAccess | null,
  /** Whether the extension runs inside Luft instead of in a sandbox. */
  inShell: boolean,
  /** Whether it runs without a sandbox. */
  fullAccess: boolean,
  /** Why it says it needs full access. */
  reason: string | null,
  /** Whether it's from a source of system packages that was added. */
  added: boolean,
  /** How much there is to download. */
  size: number | null,
  /** How much room it takes once it's installed. */
  disk: number | null,
  version: string | null,
  /** When this version came out, in milliseconds since 1970. */
  published: number | null,
  provenance: Provenance | null,
  replacedBy: ReplacedBy | null,
  /** Whether its publisher took it off the store. */
  withdrawn: boolean,
  /** The channel its releases come from. */
  channel: string | null,
  /** The channel that ended and led to `channel`. */
  endedChannel: string | null,
  /** The channel this version is from. */
  releaseChannel: string | null,
  /** What's picked out of `choices`. */
  choice: string | null,
  choices: string[],
  /** The channels among `choices` one has to be invited to. */
  invited: string[],
  /** The oldest version of Luft it runs on. */
  luft: string | null,
  /** The version of Luft its newest release needs, when this one is older. */
  needsLuft: string | null,
  /** What the extension asks for that its store has to review first. */
  needsReview: string[],
  /** A file to download, for an app that can't be installed here. */
  download: string | null,
};

export type Progress = {
  stage: Stage,
  fraction: number | null,
  transfer: Transfer | null,
};

export type Project = {
  app: ProjectDetails,
  tools: Tool[],
  links: Links,
  channels: ReleaseChannel[],
  trusted_publishers: TrustedPublisher[],
};

export type ProjectDetails = {
  repository: string | null,
  licence: string | null,
  platforms: Platform[] | null,
  parts: { [key in string]: Part },
  privacy: Privacy | null,
  domain: Domain | null,
} & ListedProject;

export type ProjectFormat = "sabine" | "appimage" | "luft-extension" | "files";

/** Where a release came from. */
export type Provenance = {
  origin: Builder,
  repository: string | null,
  commit: string | null,
  run: string | null,
};

/** Someone or something that publishes in the store. */
export type Publisher = {
  id: string,
  kind: PublisherKind,
  name: string,
  logo: string | null,
  /** What the person who is signed in may do there. */
  role: Role,
};

export type PublisherKind = "person" | "organisation";

export type Release = {
  notes: Block[],
  commit: string | null,
  /** The page of the workflow that built it. */
  run_url: string | null,
  /** Whether it asks for more than the one before. */
  permissions_widened: boolean,
  /** Whether one can ask for the extension to run inside Luft. */
  requestable: boolean,
  artifacts: Artifact[],
  checks: Check[],
  reviews: Review[],
  /** What happens next, in words. */
  next: string | null,
} & ReleaseSummary;

export type ReleaseChannel = {
  name: string,
  /** How many releases it keeps. */
  keep: number | null,
  /** Whether a release goes out to more and more people. */
  gradual: boolean,
  /** The channel people get releases from since this one ended. */
  ended_into: string | null,
  invite_only: boolean,
};

/** Who uploaded a release. */
export type ReleaseOrigin =
/** A workflow the project trusts. */
"oidc" | "manual";

export type ReleaseStatus = "uploading" | "checking" | "failed" | "in-review" | "changes-requested" | "rejected" | "rolling-out" | "live" | "withdrawn" | "pulled";

export type ReleaseSummary = {
  id: string,
  version: string,
  channel: string,
  origin: ReleaseOrigin,
  /** The channel it was on first. */
  promoted_from: string | null,
  status: ReleaseStatus,
  rollout_percent: number,
  rollout_paused: boolean,
  created_at: string,
  approved_at: string | null,
  approved_by: string | null,
};

/** The listed app that took a delisted one's place, and why. */
export type ReplacedBy = {
  app: CatalogApp,
  note: string,
};

/** The source a package brings along, for its updates. */
export type Repository = {
  added: boolean,
  described: Described,
};

/** What someone at the store said about a release, or nothing while it waits for that. */
export type Review = {
  decision: string | null,
  reason: string | null,
};

/** Why an app or one of its versions was pulled or flagged. */
export type Revocation = {
  action: Severity,
  reason: string,
  note: string | null,
};

export type Role = "owner" | "admin" | "developer";

/** What to do with a release that goes out to more and more people. */
export type RolloutChange = { action: "pause" } | { action: "resume" } | { action: "all" } | { action: "set"; percent: number };

/** The extensions on this computer, and which others may be added. */
export type Roster = {
  extensions: Extension[],
  /** Why there's no list, when the desktop doesn't give one. */
  problem: string | null,
  /** Whether the computer is set up to develop extensions. */
  developer: boolean,
  /** Whether the organization allows ones no store reviewed. */
  allowed: boolean,
  /** Whether extensions can be added to run inside Luft. */
  add: boolean,
};

/** What the organization lets people do here. */
export type Rules = {
  /** Change how apps start and where their windows go. */
  desktop: boolean,
  /** Install apps from files. */
  downloaded: boolean,
  /** Add sources of system packages. */
  sources: boolean,
  /** The plans it doesn't allow. */
  blocked: string[],
};

export type SabineHold = {
  version: string,
  apps: string[],
};

/** What an app may use. */
export type Sandbox = {
  fullAccess: boolean,
  /** What its sandbox opens to it. */
  access: Permissions,
  /** Why it says it needs full access. */
  reason: string | null,
  /** Whether it runs, and notices a change only when it starts again. */
  restart: boolean,
};

export type SandboxSwitch = "fullAccess" | "downloads" | "camera" | "microphone" | "x11";

export type Screenshot = {
  url: string,
  caption: string | null,
  /** Whether it shows the app in `light` or `dark` colours, when it says. */
  scheme: string | null,
};

export type Severity = "block" | "warn";

export type ShortName = "resolves" | "paused" | "free" | "taken" | "reserved";

/** What signing in shows: the code to compare on the page that approves it. */
export type SignInCode = {
  code: string,
  page: string,
};

/** How signing in ended. */
export type SignedIn = "approved" | "declined" | "expired" | "cancelled";

/** What a notification of an app sounds like. */
export type Sound = "automatic" | "luft" | "app" | "none";

export type Source = "flatpak" | "appImage" | "folder" | "debian" | "system" | "sabine" | "extension" | "storeTool";

export type SourceCounts = {
  source: DownloadSource,
} & Counts;

export type SourceKey = {
  fingerprint: string,
  user: string,
};

/** A piece of a paragraph that looks the same throughout. */
export type Span = {
  text: string,
} & Look;

export type Stage = "waiting" | "preparing" | "downloading" | "installing" | "removing" | "finishing";

export type Stats = {
  days: DayCounts[],
  versions: VersionCounts[],
  platforms: PlatformCounts[],
  sources: SourceCounts[],
  total: Counts,
};

/** One of the things an approval does, and how that went. */
export type Step = {
  summary: string,
  outcome: Outcome | null,
  detail: string | null,
};

/** A newer release of a store app than the one installed. */
export type StoreUpdate = {
  id: string,
  kind: Kind,
  format: Format,
  name: string,
  icon: string | null,
  local: string,
  from: string,
  to: string,
  size: number,
  consent: Consent,
  /**
   * How the release installs, which another app in this one's place may
   * do differently.
   */
  installer: Format,
  /** What the release can use in its sandbox, when it runs in one. */
  access: Permissions | null,
  /**
   * Whether schelf.store approved the extension's release to run inside
   * Luft.
   */
  inShell: boolean,
  /**
   * Whether it asks for more than you agreed to, so it waits for you.
   * Moving an extension inside Luft always does.
   */
  widens: boolean,
  /**
   * The name of the app that took this one's place, which the update
   * moves you to.
   */
  replacement: string | null,
  /**
   * Whether it's an extension in a sandbox that schelf.store approved to
   * run inside Luft, where the update moves it.
   */
  movesInside: boolean,
  /**
   * Whether it's an extension inside Luft whose approval schelf.store took
   * back, which the update moves into a sandbox.
   */
  movesOut: boolean,
};

export type Telemetry = "none" | "opt-in" | "opt-out";

/** A command a project installs. */
export type Tool = {
  name: string,
  part: string | null,
  address: string,
  /** Whether its name alone finds it. */
  short: ShortName,
  /** The command line that installs it. */
  install: string,
  /** The one for computers with Schelf. */
  add: string,
  /** The project it's from, in a list of several projects' commands. */
  project_name: string | null,
};

/** How many bytes of a download arrived, out of how many. */
export type Transfer = {
  done: number,
  total: number,
};

/** A workflow that may publish. */
export type TrustedPublisher = {
  repository: string,
  workflow: string,
  environment: string | null,
};

/** What can be updated, and what stands in the way of the rest. */
export type Updates = {
  apps: AppUpdate[],
  /** When it was looked up, in seconds since 1970. */
  checked: number,
  /** What couldn't be looked up, in words. */
  failed: string[],
  /**
   * Luft's own apps that update when the version of Luft waiting for the
   * next restart starts.
   */
  ahead: string[],
  sabine: SabineHold | null,
  /** Apps this Sabine won't run that have no update yet that it would. */
  stranded: string[],
};

export type Verification = {
  verified: boolean,
  current: VerificationRequest | null,
};

/** What a publisher handed in to be verified. */
export type VerificationRequest = {
  status: VerificationStatus,
  legal_name: string,
  domains: VerifiedDomain[],
  /** Why it was decided the way it was. */
  reason: string | null,
  decided_at: string | null,
};

export type VerificationStatus = "draft" | "open" | "more-requested" | "approved" | "rejected" | "revoked";

export type VerifiedDomain = {
  name: string,
  proof: string | null,
};

export type VersionCounts = {
  version: string,
} & Counts;

export type Visibility = "listed" | "unlisted";
