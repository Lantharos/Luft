// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Changes settings, named `group.key`. None change unless all of them can. */
export const change = (values: { [key in string]: Value }) => command<void>("change", { values });

/** Follows what a page shows, instead of what the last one did. Without a page, nothing is followed. */
export const show = (page?: Page | null) => command<void>("show", { page });

/** Gives an extension’s shortcut other keys, or the ones it came with. */
export const setExtensionShortcut = (change: ExtensionShortcutChange) => command<void>("set_extension_shortcut", { change });

/** How much went through a device since the computer started. */
export const readTraffic = (device: string) => command<Traffic>("read_traffic", { device });

export const setWifi = (enabled: boolean) => command<void>("set_wifi", { enabled });

export const setAirplaneMode = (enabled: boolean) => command<void>("set_airplane_mode", { enabled });

export const scanForWifi = (device: string) => command<void>("scan_for_wifi", { device });

export const joinWifi = (join: Join) => command<void>("join_wifi", { join });

/** Connects with a saved connection, on a device of its own choice unless one is given. */
export const activateConnection = (connection?: string | null, device?: string | null) => command<void>("activate_connection", { connection, device });

/** Ends whatever a device is connected to. */
export const disconnectDevice = (device: string) => command<void>("disconnect_device", { device });

/** Ends an active connection. */
export const deactivateConnection = (active: string) => command<void>("deactivate_connection", { active });

export const forgetConnection = (connection: string) => command<void>("forget_connection", { connection });

/** How a saved connection connects. */
export const readProfile = (connection: string) => command<Profile>("read_profile", { connection });

/** The password of a saved connection, when it has one. */
export const readProfileSecret = (connection: string) => command<string | null>("read_profile_secret", { connection });

export const saveProfile = (save: Save) => command<void>("save_profile", { save });

/** Lets the person pick a certificate or key, and gives its path. */
export const chooseCertificate = (purpose: Purpose) => command<string | null>("choose_certificate", { purpose });

/** Adds the VPN in a file the person picks, unless they pick none. */
export const importVpn = () => command<boolean>("import_vpn");

export const generateWireguardKey = () => command<string>("generate_wireguard_key");

/** The public key that belongs to a private one. */
export const wireguardPublicKey = (privateKey: string) => command<string>("wireguard_public_key", { private_key: privateKey });

export const addWireguard = (config: WireGuard) => command<void>("add_wireguard", { config });

export const setPresharedKey = (key: PresharedKey) => command<void>("set_preshared_key", { key });

export const readFirewall = () => command<Firewall | null>("read_firewall");

export const readFirewallDetails = () => command<FirewallDetails>("read_firewall_details");

/** Says whether a network is the person’s own or one of strangers. */
export const classifyNetwork = (network: Classify) => command<void>("classify_network", { network });

export const openPort = (port: OpenPort) => command<void>("open_port", { port });

export const closePort = (port: OpenPort) => command<void>("close_port", { port });

export const setFirewallAccess = (change: ChangeAppAccess) => command<void>("set_firewall_access", { change });

/** Has the firewall ask about an app again. */
export const forgetFirewallApp = (app: ForgetApp) => command<void>("forget_firewall_app", { app });

/** What others nearby know this computer as. */
export const readPostName = () => command<string>("read_post_name");

/** Shows up for a device to pair with, and gives the code it asks for. */
export const startPostPairing = () => command<string>("start_post_pairing");

export const stopPostPairing = () => command<void>("stop_post_pairing");

export const setBluetooth = (enabled: boolean) => command<void>("set_bluetooth", { enabled });

/** Lets other devices find this computer, for some seconds or without end when that’s 0. */
export const setBluetoothVisible = (visible: boolean, seconds: number) => command<void>("set_bluetooth_visible", { visible, seconds });

export const connectBluetoothDevice = (device: string) => command<void>("connect_bluetooth_device", { device });

export const disconnectBluetoothDevice = (device: string) => command<void>("disconnect_bluetooth_device", { device });

export const pairDevice = (device: string) => command<void>("pair_device", { device });

export const cancelPairing = (device: string) => command<void>("cancel_pairing", { device });

/** Answers what a device waits for, or refuses it without a value. */
export const answerPairing = (id: number, value?: string | null) => command<void>("answer_pairing", { id, value });

export const forgetDevice = (device: string) => command<void>("forget_device", { device });

/** Lets a device connect on its own. */
export const trustDevice = (device: string, trusted: boolean) => command<void>("trust_device", { device, trusted });

/** Takes over the devices that are paired with Windows, and says how many those were. */
export const importWindowsDevices = () => command<number>("import_windows_devices");

/** Arranges the displays, which the person then keeps or takes back on the desktop. */
export const arrangeDisplays = (serial: number, groups: Placed[]) => command<void>("arrange_displays", { serial, groups });

export const setBrightness = (display: string, level: number) => command<void>("set_brightness", { display, level });

/** Starts or stops measuring how loud the devices in use are. */
export const measureSound = (on: boolean) => command<void>("measure_sound", { on });

export const useSoundDevice = (direction: Direction, name: string) => command<void>("use_sound_device", { direction, name });

export const setVolume = (target: Target, index: number, volume: number) => command<void>("set_volume", { target, index, volume });

export const setMuted = (target: Target, index: number, muted: boolean) => command<void>("set_muted", { target, index, muted });

/** Has a device play or record through one of its ports. */
export const useSoundPort = (direction: Direction, index: number, port: string) => command<void>("use_sound_port", { direction, index, port });

/** Makes the left side louder below 0, and the right side above it. */
export const setBalance = (output: number, balance: number) => command<void>("set_balance", { output, balance });

export const useCardProfile = (card: number, profile: string) => command<void>("use_card_profile", { card, profile });

/** Has an app play somewhere else. */
export const moveAppSound = (app: number, output: number) => command<void>("move_app_sound", { app, output });

/** Plays a sound of the system, even while those are off. */
export const playSound = (name: string) => command<void>("play_sound", { name });

/** Plays what changing the volume sounds like, unless that’s off. */
export const playVolumeChange = () => command<void>("play_volume_change");

/** Lets the person pick a file to play instead of a sound of the system. */
export const chooseSound = (name: string) => command<void>("choose_sound", { name });

/** Plays the files in a folder that are named after the sounds they replace. */
export const useSoundSet = (folder: string, names: string[]) => command<SoundSet>("use_sound_set", { folder, names });

export const resetSound = (name: string) => command<void>("reset_sound", { name });

export const resetSounds = () => command<void>("reset_sounds");

/** The apps, with the sound each one’s notifications make. */
export const listAppSounds = () => command<AppSound[]>("list_app_sounds");

export const setAppSound = (app: string, sound: string) => command<void>("set_app_sound", { app, sound });

export const setPowerProfile = (profile: string) => command<void>("set_power_profile", { profile });

/** Has the battery stop charging before it’s full. */
export const setChargeLimit = (enabled: boolean) => command<void>("set_charge_limit", { enabled });

export const setKeyboardBrightness = (keyboard: string, level: number) => command<void>("set_keyboard_brightness", { keyboard, level });

/** Gives one of the desktop’s shortcuts other keys, or the ones it came with. */
export const setShortcut = (schema: string, key: string, accelerators?: string[] | null) => command<void>("set_shortcut", { schema, key, accelerators });

export const setAppShortcut = (app: string, key: string, accelerators: string[]) => command<void>("set_app_shortcut", { app, key, accelerators });

/** Changes a shortcut the person made, or makes one when there’s no path. */
export const saveCustomShortcut = (path: string | null, name: string, command_: string, accelerator: string) => command<void>("save_custom_shortcut", { path, name, command: command_, accelerator });

export const removeCustomShortcut = (path: string) => command<void>("remove_custom_shortcut", { path });

export const installSpeechModel = (model: string) => command<void>("install_speech_model", { model });

export const cancelSpeechModel = (model: string) => command<void>("cancel_speech_model", { model });

export const removeSpeechModel = (model: string) => command<void>("remove_speech_model", { model });

/** Opens the page of who makes a model. */
export const openModelPage = (url: string) => command<void>("open_model_page", { url });

/** Has a tablet draw on the display with a key, or on all of them without one. */
export const setTabletDisplay = (tablet: string, display?: string | null) => command<void>("set_tablet_display", { tablet, display });

export const setTabletProportions = (tablet: string, keep: boolean) => command<void>("set_tablet_proportions", { tablet, keep });

/** A picture of a few shapes of a theme. */
export const cursorPreview = (theme: string) => command<string>("cursor_preview", { theme });

export const removeCursors = (name: string) => command<void>("remove_cursors", { name });

export const openCursorsFolder = () => command<void>("open_cursors_folder");

/** A page of pointers from the store, counted from 0. */
export const browseCursors = (search: string, order: Order, page: number) => command<StorePage>("browse_cursors", { search, order, page });

/** The picture of a pointer in the store. */
export const cursorThumbnail = (url: string) => command<string>("cursor_thumbnail", { url });

/** Downloads a pointer from the store, and gives the names of what was in it. */
export const installCursors = (id: number, file: number, progress: (value: InstallState) => void) => command<string[]>("install_cursors", { id, file, progress });

export const openStorePage = (id: number) => command<void>("open_store_page", { id });

/** Adds a printer that says itself how to print on it. */
export const usePrinter = (name: string) => command<void>("use_printer", { name });

/** The printers around that need a driver. */
export const findPrinters = () => command<PrinterDevice[]>("find_printers");

export const findDrivers = (deviceId: string, model: string) => command<PrinterDriver[]>("find_drivers", { device_id: deviceId, model });

/** Adds a printer with a driver, and gives the name it got. */
export const addPrinter = (device: string, driver: string, name: string, location: string) => command<string>("add_printer", { device, driver, name, location });

export const configurePrinter = (name: string, options: { [key in string]: string }) => command<void>("configure_printer", { name, options });

export const removePrinter = (name: string) => command<void>("remove_printer", { name });

export const setDefaultPrinter = (name: string) => command<void>("set_default_printer", { name });

export const printTestPage = (name: string) => command<number>("print_test_page", { name });

export const cancelPrintJob = (printer: string, job: number) => command<void>("cancel_print_job", { printer, job });

/** Shows a font in the app for fonts. */
export const openFont = (file: string) => command<void>("open_font", { file });

export const removeFont = (family: string) => command<void>("remove_font", { family });

/** Uses a font for something, or the one Luft comes with when there’s no family. */
export const useFont = (role: Role, family?: string | null) => command<void>("use_font", { role, family });

/** Makes the desktop look like a theme, and gives what [`restore_look`] brings back. */
export const applyTheme = (id: string) => command<Snapshot>("apply_theme", { id });

export const restoreLook = (look: Snapshot) => command<void>("restore_look", { look });

/** Keeps what the desktop looks like now as a theme. */
export const saveTheme = (name: string) => command<void>("save_theme", { name });

/** Makes a theme what the desktop looks like now. */
export const updateTheme = (id: string) => command<void>("update_theme", { id });

export const renameTheme = (id: string, name: string) => command<void>("rename_theme", { id, name });

export const duplicateTheme = (id: string) => command<void>("duplicate_theme", { id });

export const deleteTheme = (id: string) => command<void>("delete_theme", { id });

/** Makes a theme with a wallpaper and the colours in it. */
export const makeTheme = (wallpaper: string, name: string) => command<void>("make_theme", { wallpaper, name });

/** Saves a theme as a file, and says whether the person went through with it. */
export const exportTheme = (id: string, name: string) => command<boolean>("export_theme", { id, name });

/** Adds the theme in a file, which the person picks unless it’s given, and gives its name. */
export const importTheme = (path?: string | null) => command<string | null>("import_theme", { path });

/** Uses a picture or a video, showing the part the person chose before or the most interesting one. */
export const useWallpaper = (path: string, side: WallpaperSide) => command<void>("use_wallpaper", { path, side });

/** Shows another part of a wallpaper, wherever it’s in use. */
export const moveWallpaper = (path: string, side: WallpaperSide, x: number, y: number) => command<void>("move_wallpaper", { path, side, x, y });

/** A small picture of a wallpaper. */
export const wallpaperThumbnail = (path: string) => command<Thumbnail>("wallpaper_thumbnail", { path });

/** Lets the person pick a wallpaper from anywhere on the computer. */
export const pickWallpaper = () => command<string | null>("pick_wallpaper");

/** Lets the person pick pictures to copy to the wallpapers. */
export const addWallpapers = () => command<void>("add_wallpapers");

export const openWallpapers = () => command<void>("open_wallpapers");

/** Draws the lock screen’s picture behind its material, or forgets it. */
export const drawLockScreen = (glass?: Glass | null) => command<void>("draw_lock_screen", { glass });

/** Draws the lock screen’s picture behind each material, or forgets those. */
export const drawLockMaterials = (picture: string | null, dark: boolean) => command<void>("draw_lock_materials", { picture, dark });

/** Lets the person pick a picture for the lock screen. */
export const pickLockPicture = () => command<ChosenPicture | null>("pick_lock_picture");

/** Lets the person pick a folder of pictures for the lock screen. */
export const pickLockFolder = () => command<ChosenPicture | null>("pick_lock_folder");

export const generateRecoveryKey = () => command<string>("generate_recovery_key");

/** Whether these words can be a recovery key. */
export const checkRecoveryKey = (key: string) => command<boolean>("check_recovery_key", { key });

/** Saves a recovery key where the person wants it, unless they change their mind. */
export const saveRecoveryKey = (key: string) => command<boolean>("save_recovery_key", { key });

export const printRecoveryKey = (key: string) => command<boolean>("print_recovery_key", { key });

/** Changes who can open which files, and how. */
export const changePrivateHome = (change: HomeChange) => command<void>("change_private_home", { change });

/** Adds Luft’s own Secure Boot key with the next restart, and gives the code to type there. */
export const enrollSigningKey = () => command<string>("enroll_signing_key");

export const cancelSigningKey = () => command<void>("cancel_signing_key");

export const installSignedStartup = () => command<void>("install_signed_startup");

/** Removes the keys of others with the next restart, and gives the code to type there. */
export const removeOtherKeys = () => command<string>("remove_other_keys");

export const keepOtherKeys = () => command<void>("keep_other_keys");

export const restart = () => command<void>("restart");

export const restartToFirmware = () => command<void>("restart_to_firmware");

export const setUsbMode = (mode: UsbMode) => command<void>("set_usb_mode", { mode });

/** Lets a device that waits be used. */
export const allowUsb = (id: string) => command<void>("allow_usb", { id });

export const forgetUsb = (id: string) => command<void>("forget_usb", { id });

/** Forgets which files were opened. */
export const clearHistory = () => command<void>("clear_history");

export const chooseCrashReports = (choice: string) => command<void>("choose_crash_reports", { choice });

/** Gives this computer a new name in crash reports. */
export const resetCrashReports = () => command<void>("reset_crash_reports");

export const setDeveloperTools = (enabled: boolean) => command<void>("set_developer_tools", { enabled });

export const lockKeyring = () => command<void>("lock_keyring");

/** Asks for what opens the keyring; false when the person gives up. */
export const unlockKeyring = () => command<boolean>("unlock_keyring");

/** Asks for a PIN to open the keyring with, or takes it away. */
export const setKeyringPin = (enabled: boolean) => command<boolean>("set_keyring_pin", { enabled });

export const lockKeyringWithScreen = (enabled: boolean) => command<void>("lock_keyring_with_screen", { enabled });

/** Has the security chip open the keyring again after it stopped doing that. */
export const resealKeyring = () => command<void>("reseal_keyring");

/** Which apps keep something in the keyring, and who used it. */
export const readKeyringAccess = () => command<Access | null>("read_keyring_access");

/** Deletes what an app keeps in the keyring, once the person confirms it. */
export const forgetKeyringApp = (app: string) => command<boolean>("forget_keyring_app", { app });

export const clearKeyringHistory = () => command<boolean>("clear_keyring_history");

export const generateSshKey = (name: string, kind: NewKey) => command<string>("generate_ssh_key", { name, kind });

export const readSshPublicKey = (key: string) => command<string>("read_ssh_public_key", { key });

/** Has the keyring ask each time something uses a key. */
export const confirmSshKey = (key: string, confirm: boolean) => command<void>("confirm_ssh_key", { key, confirm });

export const loadSshKey = (key: string) => command<void>("load_ssh_key", { key });

export const removeSshKey = (key: string) => command<void>("remove_ssh_key", { key });

export const setRemoteLogin = (enabled: boolean) => command<void>("set_remote_login", { enabled });

/** Lets others sign in with a password, not only with a key. */
export const setRemotePasswords = (allowed: boolean) => command<void>("set_remote_passwords", { allowed });

export const setRemoteOnPublicNetworks = (allowed: boolean) => command<void>("set_remote_on_public_networks", { allowed });

export const allowRemoteAccount = (account: string, allowed: boolean) => command<void>("allow_remote_account", { account, allowed });

/** Reads the key in a file the person picks. */
export const chooseAuthorizedKey = () => command<string | null>("choose_authorized_key");

export const addAuthorizedKey = (key: string) => command<void>("add_authorized_key", { key });

export const removeAuthorizedKey = (fingerprint: string) => command<void>("remove_authorized_key", { fingerprint });

export const disconnectSshSession = (session: string) => command<void>("disconnect_ssh_session", { session });

/** Lets agents use the computer. */
export const setTandem = (allowed: boolean) => command<void>("set_tandem", { allowed });

export const stopSharing = (id: string) => command<void>("stop_sharing", { id });

/** Lets the person pick a picture of themselves. */
export const choosePicture = () => command<void>("choose_picture");

export const renameUser = (name: string) => command<void>("rename_user", { name });

/** Changes the person’s password, which needs the current one when there is one. */
export const changePassword = (current: string | null, password: string) => command<PasswordOutcome>("change_password", { current, password });

/**
 * Starts signing in to a new account, or to one that needs it again, and gives the session
 * whose steps follow.
 */
export const startSignIn = (provider: Provider, credentials: Credentials, account?: string | null) => command<string>("start_sign_in", { provider, credentials, account });

/** How far signing in got. */
export const readSignIn = (session: string) => command<Step>("read_sign_in", { session });

export const answerSignIn = (session: string, answer: Answer) => command<void>("answer_sign_in", { session, answer });

export const cancelSignIn = (session: string) => command<void>("cancel_sign_in", { session });

/** Opens the page to sign in on. */
export const openSignIn = (url: string) => command<void>("open_sign_in", { url });

export const renameAccount = (account: string, name: string) => command<void>("rename_account", { account, name });

/** Chooses what an account is used for, with a password when a service needs its own. */
export const setAccountServices = (account: string, services: Service[], password: string) => command<void>("set_account_services", { account, services, password });

/** Removes an account, unless files on this computer may not have reached the cloud yet. */
export const removeAccount = (account: string, discardUnsynced: boolean) => command<Removal>("remove_account", { account, discard_unsynced: discardUnsynced });

export const changeCalendar = (id: string, change: CalendarChange) => command<void>("change_calendar", { id, change });

/** Adds a calendar that’s kept on this computer. */
export const createCalendar = (title: string, color: string) => command<void>("create_calendar", { title, color });

/** Adds a calendar from the web. */
export const subscribeCalendar = (title: string, url: string) => command<void>("subscribe_calendar", { title, url });

export const removeCalendar = (id: string) => command<void>("remove_calendar", { id });

/** Waits for a security key to be plugged in. */
export const findSecurityKey = () => command<FoundSecurityKey | null>("find_security_key");

/** Waits for a smart card in a reader. */
export const findSmartCard = () => command<FoundSmartCard | null>("find_smart_card");

/** Stops waiting for a key, a card or a finger. */
export const stopWaiting = () => command<void>("stop_waiting");

/** Adds the key that’s plugged in, and says each time it wants to be touched. */
export const addSecurityKey = (pin: string, touch: (value: number) => void) => command<SignInChange>("add_security_key", { pin, touch });

export const removeSecurityKey = (id: string) => command<SignInChange>("remove_security_key", { id });

/** Locks the screen when a key is unplugged. */
export const lockWithoutKey = (id: string, lock: boolean) => command<SignInChange>("lock_without_key", { id, lock });

export const addSmartCard = (pin: string) => command<SignInChange>("add_smart_card", { pin });

export const removeSmartCard = (id: string) => command<SignInChange>("remove_smart_card", { id });

/** Adds a finger, and says how each touch of the reader went. */
export const addFingerprint = (finger: string, touched: (value: EnrollProgress) => void) => command<void>("add_fingerprint", { finger, touched });

export const removeFingerprint = (finger: string) => command<void>("remove_fingerprint", { finger });

/** Lets the person pick one picture for everybody. */
export const chooseLoginWallpaper = () => command<boolean>("choose_login_wallpaper");

/** Shows each person their own wallpaper. */
export const clearLoginWallpaper = () => command<void>("clear_login_wallpaper");

export const showLoginUsers = (shown: boolean) => command<void>("show_login_users", { shown });

export const hideLoginUsers = (users: string[]) => command<void>("hide_login_users", { users });

export const setLoginSession = (session: string) => command<void>("set_login_session", { session });

export const setDefaultApp = (category: Category, id: string) => command<void>("set_default_app", { category, id });

/** Starts an installed app when the person signs in. */
export const addStartupApp = (id: string) => command<void>("add_startup_app", { id });

export const removeStartupApp = (id: string) => command<void>("remove_startup_app", { id });

/** Keeps an app among those that start, without starting it. */
export const enableStartupApp = (id: string, enabled: boolean) => command<void>("enable_startup_app", { id, enabled });

/** Allows or refuses what an app asked for. */
export const setAppPermission = (app: string, permission: Switchable, allowed: boolean) => command<void>("set_app_permission", { app, permission, allowed });

/** Puts an app that could reach everything back in its sandbox. */
export const revokeFullAccess = (app: string, appImage: boolean) => command<void>("revoke_full_access", { app, app_image: appImage });

/** Forgets which passwords an app may read. */
export const forgetAppPasswords = (app: string) => command<void>("forget_app_passwords", { app });

export const giveFolder = (app: string, folder: string) => command<void>("give_folder", { app, folder });

export const takeFolder = (app: string, folder: string) => command<void>("take_folder", { app, folder });

/** The drives plugged in now that an app could be given. */
export const readPluggedDrives = (app: string) => command<PluggedDrive[]>("read_plugged_drives", { app });

export const giveDrive = (drive: DriveTarget) => command<void>("give_drive", { drive });

export const takeDrive = (drive: DriveTarget) => command<void>("take_drive", { drive });

/** Lets an app use devices of a kind. */
export const setAppDevice = (app: string, device: SandboxDevice, allowed: boolean) => command<void>("set_app_device", { app, device, allowed });

/** Opens or closes a part of an app’s sandbox. */
export const setAppSandbox = (app: string, part: SandboxSwitch, allowed: boolean) => command<void>("set_app_sandbox", { app, part, allowed });

/** Keeps an app from talking to a service. */
export const takeService = (app: string, service: string) => command<void>("take_service", { app, service });

export const setLanguage = (language: string) => command<void>("set_language", { language });

export const setTimeZone = (zone: string) => command<void>("set_time_zone", { zone });

/** Sets the clock to the web’s. */
export const setTimeAutomatically = (automatic: boolean) => command<void>("set_time_automatically", { automatic });

/** Sets the clock to milliseconds since 1970. */
export const setTime = (time: number) => command<void>("set_time", { time });

export const renameComputer = (name: string) => command<void>("rename_computer", { name });

/** Opens the page to report a problem on. */
export const reportProblem = () => command<void>("report_problem");

/** How well the computer’s hardware protects it. */
export const checkHardware = () => command<HostSecurity | null>("check_hardware");

export const openDisks = () => command<void>("open_disks");

/** The other systems installed on this computer. */
export const findOtherSystems = () => command<OtherSystem[]>("find_other_systems");

/** Opens Disks where another system can be removed. */
export const removeOtherSystem = (id: string) => command<void>("remove_other_system", { id });

/** Looks for a stick with an organization’s file on it, until [`stop_looking_for_sticks`]. */
export const lookForSticks = () => command<void>("look_for_sticks");

export const stopLookingForSticks = () => command<void>("stop_looking_for_sticks");

/** What an organization’s code stands for. */
export const readJoinCode = (code: string) => command<Joining>("read_join_code", { code });

export const joinOrganization = (text: string) => command<void>("join_organization", { text });

/** Leaves the organization with the file it gave; false when none was chosen. */
export const leaveOrganization = (title: string, files: string) => command<boolean>("leave_organization", { title, files });

/** Deletes everything on this computer with the next restart. */
export const eraseComputer = () => command<void>("erase_computer");

export const checkForUpdates = () => command<void>("check_for_updates");

export const downloadUpdate = () => command<void>("download_update");

/** Goes back to the version before with the next restart, or stays on this one after all. */
export const rollBack = () => command<void>("roll_back");

/** Gets updates from another channel, or no longer waits for the one that was chosen. */
export const useChannel = (channel: Channel, waiting: boolean) => command<void>("use_channel", { channel, waiting });

/** Gets the version of the system with other graphics drivers. */
export const useGraphics = (variant: Variant) => command<void>("use_graphics", { variant });

export const installFirmware = (id: string, version: string) => command<void>("install_firmware", { id, version });

/** Stops a download that isn’t being installed yet. */
export const stopUpdate = () => command<void>("stop_update");

/** Chooses how often the system looks for updates, and whether it downloads them. */
export const setUpdatePolicy = (policy: UpdatePolicy) => command<void>("set_update_policy", { policy });

/** This computer and who uses it. */
export const computer = topicFromSetup<Computer>("computer");

/** What the computer has that a page is about. */
export const hardware = topic<Hardware>("hardware");

/** What an organization decided. */
export const policy = topicFromSetup<Rules>("policy");

export const datetimeSettings = topicFromSetup<DatetimeSettings>("datetime-settings");

export const drivesSettings = topicFromSetup<DrivesSettings>("drives-settings");

export const localeSettings = topicFromSetup<LocaleSettings>("locale-settings");

export const sourcesSettings = topicFromSetup<SourcesSettings>("sources-settings");

export const dictationSettings = topicFromSetup<DictationSettings>("dictation-settings");

export const copilotSettings = topicFromSetup<CopilotSettings>("copilot-settings");

export const mediaSettings = topicFromSetup<MediaSettings>("media-settings");

export const penSettings = topicFromSetup<PenSettings>("pen-settings");

export const luftSettings = topicFromSetup<LuftSettings>("luft-settings");

export const interfaceSettings = topicFromSetup<InterfaceSettings>("interface-settings");

export const backgroundSettings = topicFromSetup<BackgroundSettings>("background-settings");

export const desktopSettings = topicFromSetup<DesktopSettings>("desktop-settings");

export const glassSettings = topicFromSetup<GlassSettings>("glass-settings");

export const loudnessSettings = topicFromSetup<LoudnessSettings>("loudness-settings");

export const soundsSettings = topicFromSetup<SoundsSettings>("sounds-settings");

export const mouseSettings = topicFromSetup<MouseSettings>("mouse-settings");

export const touchpadSettings = topicFromSetup<TouchpadSettings>("touchpad-settings");

export const keyboardSettings = topicFromSetup<KeyboardSettings>("keyboard-settings");

export const typingSettings = topicFromSetup<TypingSettings>("typing-settings");

export const seeingSettings = topicFromSetup<SeeingSettings>("seeing-settings");

export const accessSettings = topicFromSetup<AccessSettings>("access-settings");

export const privacySettings = topicFromSetup<PrivacySettings>("privacy-settings");

export const locationSettings = topicFromSetup<LocationSettings>("location-settings");

export const screensaverSettings = topicFromSetup<ScreensaverSettings>("screensaver-settings");

export const magnifierSettings = topicFromSetup<MagnifierSettings>("magnifier-settings");

export const pointingSettings = topicFromSetup<PointingSettings>("pointing-settings");

export const wmSettings = topicFromSetup<WmSettings>("wm-settings");

export const notificationsSettings = topicFromSetup<NotificationsSettings>("notifications-settings");

export const sessionSettings = topicFromSetup<SessionSettings>("session-settings");

export const postSettings = topicFromSetup<PostSettings>("post-settings");

export const housekeepingSettings = topicFromSetup<HousekeepingSettings>("housekeeping-settings");

export const powerSettings = topicFromSetup<PowerSettings>("power-settings");

export const nightSettings = topicFromSetup<NightSettings>("night-settings");

export const proxySettings = topicFromSetup<ProxySettings>("proxy-settings");

export const httpSettings = topicFromSetup<HttpSettings>("http-settings");

export const httpsSettings = topicFromSetup<HttpsSettings>("https-settings");

export const socksSettings = topicFromSetup<SocksSettings>("socks-settings");

export const leftSettings = topicFromSetup<LeftSettings>("left-settings");

export const bottomSettings = topicFromSetup<BottomSettings>("bottom-settings");

export const topSettings = topicFromSetup<TopSettings>("top-settings");

export const rightSettings = topicFromSetup<RightSettings>("right-settings");

/** The desktop’s extensions, unless the desktop doesn’t run any. */
export const extensions = topic<Extension[] | null>("extensions");

/** The networks around and the connections there are, unless nothing manages them. */
export const network = topic<Network | null>("network");

/** The Bluetooth devices around, unless Bluetooth can’t be used. */
export const bluetooth = topic<Bluetooth | null>("bluetooth");

/** What a device being paired waits for. */
export const pairing = topic<PairingRequest | null>("pairing");

/** Devices that Windows on this computer is paired with, and Luft isn’t yet. */
export const windowsDevices = topic<WindowsDevice[]>("windows-devices");

/** The displays and how they stand, unless the desktop doesn’t say. */
export const displays = topic<Displays | null>("displays");

/** How bright each display is. */
export const brightness = topic<Brightness | null>("brightness");

/** What plays and records sound, unless nothing does. */
export const sound = topic<Sound | null>("sound");

/** The batteries and how the computer uses power. */
export const power = topic<PowerState | null>("power");

/** How full the battery was over the last day. */
export const chargeHistory = topic<number[] | null>("charge-history");

/** The layouts a keyboard can have. */
export const keyboardLayouts = topic<Layout[]>("keyboard-layouts");

/** The other ways to type, such as for Japanese. */
export const inputMethods = topic<InputMethod[]>("input-methods");

/** The desktop’s own shortcuts. */
export const shortcuts = topic<SystemShortcut[]>("shortcuts");

/** Shortcuts that apps asked for. */
export const appShortcuts = topic<AppShortcut[]>("app-shortcuts");

/** Shortcuts the person made. */
export const customShortcuts = topic<CustomShortcut[]>("custom-shortcuts");

/** Whether a keyboard has a Copilot key. */
export const copilotKey = topic<boolean>("copilot-key");

/** The models that write down speech, unless dictation isn’t installed. */
export const dictation = topic<Overview | null>("dictation");

/** The tablets without a screen. */
export const tablets = topic<Tablet[]>("tablets");

/** The pointers there are. */
export const cursorThemes = topic<CursorTheme[]>("cursor-themes");

/** The printers and what they print, unless nothing can print. */
export const printers = topic<PrintersState | null>("printers");

/** The fonts there are. */
export const fonts = topic<FontFamily[] | null>("fonts");

/** The fonts in use. */
export const chosenFonts = topic<ChosenFonts>("chosen-fonts");

/** The themes there are, and what the desktop looks like next to them. */
export const themes = topic<Themes | null>("themes");

/** The wallpapers there are. */
export const wallpapers = topic<Library | null>("wallpapers");

/** What protects this computer and the files on it. */
export const security = topic<ComputerSecurity>("security");

/** What plugged-in USB devices may do, unless nothing guards them. */
export const usb = topic<UsbProtection | null>("usb");

/** Whether crash reports are sent, unless nothing sends them. */
export const crashReports = topic<CrashReportsState | null>("crash-reports");

/** Whether the tools for developers are on, unless this computer has none. */
export const developerTools = topic<boolean | null>("developer-tools");

/** The keyring and the SSH keys in it, unless there is none. */
export const keyring = topic<Keyring | null>("keyring");

/** How others can sign in from another computer, unless nobody ever can. */
export const remoteLogin = topic<RemoteLogin | null>("remote-login");

/** The keys that can sign in as the person. */
export const authorizedKeys = topic<AuthorizedKey[] | null>("authorized-keys");

/** Who is signed in from another computer. */
export const sshSessions = topic<SshSession[] | null>("ssh-sessions");

/** Whether agents may use the computer, unless nothing lets them. */
export const tandem = topic<boolean | null>("tandem");

/** What sees the screen or uses the computer. */
export const shared = topic<Shared[] | null>("shared");

/** The people who use this computer. */
export const users = topic<Users | null>("users");

/** The accounts on the web, unless nothing keeps them. */
export const onlineAccounts = topic<OnlineAccounts | null>("online-accounts");

/** The calendars on this computer, unless nothing keeps them. */
export const calendars = topic<CalendarInfo[] | null>("calendars");

/** The security keys and smart cards that sign the person in. */
export const signInMethods = topic<SignInMethods | null>("sign-in-methods");

/** The fingerprint reader and the fingers it knows, unless there is none. */
export const fingerprints = topic<Fingerprints | null>("fingerprints");

/** How the login screen looks, unless it can’t be changed. */
export const loginScreen = topic<LoginScreen | null>("login-screen");

/** Which apps open things, for everything an app can open. */
export const defaultApps = topic<Handler[]>("default-apps");

/** What starts when the person signs in. */
export const startupApps = topic<StartupApp[]>("startup-apps");

/** What each app may do, unless nothing keeps track of it. */
export const appAccess = topic<AppAccess[] | null>("app-access");

/** Where the computer is and who sets its clock, unless nothing does. */
export const clock = topic<Clock | null>("clock");

/** Every time zone there is. */
export const timeZones = topic<Zone[] | null>("time-zones");

/** The language chosen for the next time the person signs in. */
export const chosenLanguage = topic<string>("chosen-language");

/** What this computer is made of. */
export const about = topic<ComputerDetails>("about");

/** How full the person’s drive is. */
export const storage = topic<Storage | null>("storage");

/** The times the computer stopped working by itself. */
export const problems = topic<Problem[]>("problems");

/** Who decides about this computer. */
export const management = topic<Management>("management");

/** What’s on a plugged-in stick that lets this computer join an organization. */
export const stick = topic<Stick | null>("stick");

/** The version of the system and the one it could be updated to, unless it can’t be updated. */
export const systemUpdates = topic<SystemUpdates | null>("system-updates");

/** The updates for the computer’s own parts. */
export const firmware = topic<FirmwareUpdate[] | null>("firmware");

/** What is changing on this computer right now. */
export const updateWork = topic<UpdateWork | null>("update-work");

export const updateProgress = topic<Progress | null>("update-progress");

/** What went wrong last. */
export const updateProblem = topic<string | null>("update-problem");

/** Whether a stable version is out to move to. */
export const stableRelease = topic<StableRelease | null>("stable-release");

/** The graphics drivers that suit this computer better than its own. */
export const graphicsOffer = topic<GraphicsOffer | null>("graphics-offer");

/** A network couldn’t be joined. */
export const onNetworkFailed = event<Failure>("network-failed");

/** How loud a device in use is right now. */
export const onSoundLevel = event<SoundLevel>("sound-level");

/** Signing in to an account got further. */
export const onSignInStep = event<SignInStep>("sign-in-step");

declare module "@lantharos/adler" {
  interface AppMessages {
    "organization-managed-accounts": {};
    "organization-managed-administrators": { "ways": MessageValue };
    "organization-managed-app-sources": { "sources": MessageValue };
    "organization-managed-blocked-apps": { "count": MessageValue };
    "organization-managed-bluetooth": {};
    "organization-managed-camera": {};
    "organization-managed-card-issuers": {};
    "organization-managed-certificates": { "count": MessageValue };
    "organization-managed-channel-nightly": {};
    "organization-managed-channel-stable": {};
    "organization-managed-crash-reports-always": {};
    "organization-managed-crash-reports-never": {};
    "organization-managed-developer-off": {};
    "organization-managed-developer-on": {};
    "organization-managed-download-off": {};
    "organization-managed-download-on": {};
    "organization-managed-downloaded": {};
    "organization-managed-erase-everyone": {};
    "organization-managed-erase-no-one": {};
    "organization-managed-hidden-apps": { "count": MessageValue };
    "organization-managed-hidden-settings": { "count": MessageValue };
    "organization-managed-home-networks": {};
    "organization-managed-installed-apps": { "count": MessageValue };
    "organization-managed-key-attestation": {};
    "organization-managed-kiosk-app": { "account": MessageValue };
    "organization-managed-kiosk-reset-after": { "duration": MessageValue };
    "organization-managed-kiosk-reset-at": { "time": MessageValue };
    "organization-managed-kiosk-site": { "account": MessageValue; "site": MessageValue };
    "organization-managed-language": { "language": MessageValue };
    "organization-managed-lock-after": { "duration": MessageValue };
    "organization-managed-lock-at-once": {};
    "organization-managed-lock-off": {};
    "organization-managed-lock-on": {};
    "organization-managed-microphone": {};
    "organization-managed-nearby-everyone": {};
    "organization-managed-nearby-no-one": {};
    "organization-managed-nearby-your-devices": {};
    "organization-managed-networks": { "count": MessageValue };
    "organization-managed-no-apps": {};
    "organization-managed-one-app": { "count": MessageValue };
    "organization-managed-one-app-documents": {};
    "organization-managed-one-app-files-off": {};
    "organization-managed-open-ports": {};
    "organization-managed-package-sources": {};
    "organization-managed-printers": { "count": MessageValue };
    "organization-managed-public-access": {};
    "organization-managed-recording": {};
    "organization-managed-recovery-key": {};
    "organization-managed-remote-login-keys": {};
    "organization-managed-remote-login-off": {};
    "organization-managed-screen-off": { "duration": MessageValue };
    "organization-managed-screen-stays-on": {};
    "organization-managed-screenshots": {};
    "organization-managed-security-keys": {};
    "organization-managed-sign-in-ways": { "ways": MessageValue };
    "organization-managed-system-packages": {};
    "organization-managed-taken-out-lock": {};
    "organization-managed-taken-out-sign-out": {};
    "organization-managed-time-zone": { "zone": MessageValue };
    "organization-managed-trusted-startup": {};
    "organization-managed-unreviewed-extensions": {};
    "organization-managed-updates-daily": {};
    "organization-managed-updates-never": {};
    "organization-managed-updates-weekly": {};
    "organization-managed-usb-known-only": {};
    "organization-managed-usb-no-drives": {};
    "organization-managed-usb-off": {};
    "organization-managed-usb-read-only": {};
    "organization-managed-usb-while-locked": {};
    "organization-managed-wallpaper": {};
    "organization-managed-way-fingerprint": {};
    "organization-managed-way-password": {};
    "organization-managed-way-security-key": {};
    "organization-managed-way-smart-card": {};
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
    "settings-accounts-app-specific-password": {};
    "settings-accounts-apple-account": {};
    "settings-accounts-approve": {};
    "settings-accounts-browser": { "provider": MessageValue };
    "settings-accounts-choose-phone": {};
    "settings-accounts-choose-phone.description": {};
    "settings-accounts-code": {};
    "settings-accounts-code.placeholder": {};
    "settings-accounts-connecting": {};
    "settings-accounts-continue": {};
    "settings-accounts-continue-in-browser": {};
    "settings-accounts-copy-link": {};
    "settings-accounts-empty": {};
    "settings-accounts-failed": {};
    "settings-accounts-finish-in-browser": { "provider": MessageValue };
    "settings-accounts-folder": {};
    "settings-accounts-kept": { "count": MessageValue };
    "settings-accounts-name": {};
    "settings-accounts-no-browser": {};
    "settings-accounts-not-connected": {};
    "settings-accounts-offline": {};
    "settings-accounts-offline-kept": {};
    "settings-accounts-on-demand": {};
    "settings-accounts-on-device": {};
    "settings-accounts-online": {};
    "settings-accounts-open-again": {};
    "settings-accounts-password": {};
    "settings-accounts-paused-battery": {};
    "settings-accounts-paused-metered": {};
    "settings-accounts-refused": {};
    "settings-accounts-refused.description": {};
    "settings-accounts-remove": {};
    "settings-accounts-remove-calendars-note": { "provider": MessageValue };
    "settings-accounts-remove-note": { "provider": MessageValue };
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
    "settings-cursors-choose-download": { "name": MessageValue };
    "settings-cursors-downloads": { "count": MessageValue; "downloads": MessageValue };
    "settings-cursors-empty": {};
    "settings-cursors-folder": {};
    "settings-cursors-get": {};
    "settings-cursors-get-more": {};
    "settings-cursors-in-use": {};
    "settings-cursors-load-failed": {};
    "settings-cursors-next": {};
    "settings-cursors-no-match": { "query": MessageValue };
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
    "settings-cursors-theme": {};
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
    "settings-page-about": {};
    "settings-page-about.keywords": {};
    "settings-page-accessibility": {};
    "settings-page-accessibility.keywords": {};
    "settings-page-accounts": {};
    "settings-page-accounts.keywords": {};
    "settings-page-add-account": {};
    "settings-page-add-account.keywords": {};
    "settings-page-appearance": {};
    "settings-page-appearance.keywords": {};
    "settings-page-apps": {};
    "settings-page-apps.keywords": {};
    "settings-page-bluetooth": {};
    "settings-page-bluetooth.keywords": {};
    "settings-page-colors": {};
    "settings-page-colors.keywords": {};
    "settings-page-corners": {};
    "settings-page-corners.keywords": {};
    "settings-page-cursors": {};
    "settings-page-cursors.keywords": {};
    "settings-page-custom-sounds": {};
    "settings-page-custom-sounds.keywords": {};
    "settings-page-datetime": {};
    "settings-page-datetime.keywords": {};
    "settings-page-devices": {};
    "settings-page-dictation": {};
    "settings-page-dictation.copilot-key": {};
    "settings-page-dictation.keywords": {};
    "settings-page-display": {};
    "settings-page-display.keywords": {};
    "settings-page-encryption": {};
    "settings-page-ethernet": {};
    "settings-page-extensions": {};
    "settings-page-extensions.keywords": {};
    "settings-page-firewall": {};
    "settings-page-firewall.keywords": {};
    "settings-page-fonts": {};
    "settings-page-fonts.keywords": {};
    "settings-page-gust": {};
    "settings-page-gust.keywords": {};
    "settings-page-home": {};
    "settings-page-input": {};
    "settings-page-keyboard": {};
    "settings-page-keyboard.copilot-key": {};
    "settings-page-keyboard.keywords": {};
    "settings-page-keyring": {};
    "settings-page-language": {};
    "settings-page-lock": {};
    "settings-page-lock.keywords": {};
    "settings-page-login": {};
    "settings-page-login.keywords": {};
    "settings-page-mouse": {};
    "settings-page-mouse.keywords": {};
    "settings-page-network": {};
    "settings-page-network.keywords": {};
    "settings-page-pen": {};
    "settings-page-pen.keywords": {};
    "settings-page-post": {};
    "settings-page-post.keywords": {};
    "settings-page-power": {};
    "settings-page-power.keywords": {};
    "settings-page-printers": {};
    "settings-page-printers.keywords": {};
    "settings-page-privacy": {};
    "settings-page-privacy-security": {};
    "settings-page-privacy.keywords": {};
    "settings-page-proxy": {};
    "settings-page-region": {};
    "settings-page-region.keywords": {};
    "settings-page-remote-login": {};
    "settings-page-remote-login.keywords": {};
    "settings-page-security": {};
    "settings-page-security.keywords": {};
    "settings-page-sharing": {};
    "settings-page-sharing.keywords": {};
    "settings-page-shortcuts": {};
    "settings-page-sound": {};
    "settings-page-sound.keywords": {};
    "settings-page-system": {};
    "settings-page-taskbar": {};
    "settings-page-taskbar.keywords": {};
    "settings-page-themes": {};
    "settings-page-themes.keywords": {};
    "settings-page-tiling": {};
    "settings-page-tiling.keywords": {};
    "settings-page-update-settings": {};
    "settings-page-update-settings.keywords": {};
    "settings-page-updates": {};
    "settings-page-updates.keywords": {};
    "settings-page-users": {};
    "settings-page-users.keywords": {};
    "settings-page-vpn": {};
    "settings-page-wallpaper": {};
    "settings-page-wallpaper.keywords": {};
    "settings-page-wifi": {};
    "settings-page-windows": {};
    "settings-page-windows.keywords": {};
    "settings-passphrase-length": {};
    "settings-passwords-apps": {};
    "settings-passwords-contents": { "count": MessageValue };
    "settings-passwords-fingerprint-on": {};
    "settings-passwords-forget": {};
    "settings-passwords-forget-description": { "app": MessageValue };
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
    "settings-passwords-ssh-confirm": {};
    "settings-passwords-ssh-copy-public": {};
    "settings-passwords-ssh-in-chip": {};
    "settings-passwords-ssh-load": {};
    "settings-passwords-ssh-name": {};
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
    "settings-pen-hand-left": {};
    "settings-pen-hand-right": {};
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
    "settings-remote-login-key-remove-description": {};
    "settings-remote-login-key-remove-title": { "name": MessageValue };
    "settings-remote-login-key-unnamed": {};
    "settings-remote-login-keys": {};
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
    "settings-security-signed-startup-on": {};
    "settings-security-signed-startup-purpose": {};
    "settings-security-signed-startup-restart": {};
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
  }
}

export type About = {
  deviceName: string,
  hostname: string,
  system: string,
  kernel: string,
  version: string | null,
  built: number | null,
  processor: string | null,
  graphics: string[],
  memory: number | null,
  storage: Storage | null,
};

export type Acceleration = "default" | "flat" | "adaptive" | "custom";

export type Accent = "wallpaper" | "white" | "custom";

export type Access = {
  stores: AppStore[],
  history: AccessEvent[],
};

export type AccessEvent = {
  time: number,
  app: string,
  action: Action,
  what: string,
};

export type AccessSettings = {
  "screen-reader-enabled": boolean,
  "screen-magnifier-enabled": boolean,
  "screen-keyboard-enabled": boolean,
};

export type Account = {
  id: string,
  provider: Provider,
  name: string,
  user: string,
  server: string | null,
  services: Service[],
  standing: Standing,
};

export type AccountsPolicy = {
  add: boolean,
  administrators: boolean,
};

export type AccountsSnapshot = {
  accounts: Account[],
  drives: Drive[],
};

export type Action = "read" | "saved" | "deleted" | "denied" | "signed";

export type Adapter = {
  path: string,
  powered: boolean,
  blocked: boolean,
  discovering: boolean,
  discoverable: boolean,
  discoverableTimeout: number,
  name: string,
};

export type Airplane = {
  enabled: boolean,
  hardware: boolean,
};

export type Answer = { kind: "code"; code: string } | { kind: "text" } | { kind: "phone"; id: string };

export type AntiCheat = {
  requirements: Requirement[],
  usesLuftKey: boolean,
};

export type App = {
  id: string,
  name: string,
  icon: string | null,
};

export type AppAccess = {
  appImage: boolean,
  flatpak: boolean,
  location: boolean | null,
  camera: boolean | null,
  clipboard: boolean | null,
  passwords: Remembered | null,
  fullAccess: boolean,
  folders: string[],
  readOnlyFolders: string[],
  drives: GivenDrive[],
  devices: string[],
  online: boolean,
  downloads: boolean,
  x11: boolean,
  microphone: boolean,
  services: string[],
} & App;

export type AppChoice = {
  id: string,
  label: string,
};

export type AppShortcut = {
  app: string,
  appName: string,
  key: string,
  name: string,
  accelerators: string[],
};

export type AppSound = {
  app: App,
  sound: string,
};

export type AppSource = "schelf-store" | "flathub" | "appimage" | "ubuntu";

export type AppStore = {
  secrets: number,
} & Identity;

export type AppearancePolicy = {
  /** The picture every desktop and the login screen shows. */
  wallpaper: string | null,
};

export type AppsPolicy = {
  /** Apps left out of Start, search and Open with, by their app ID. */
  hidden: string[],
  /** Apps nobody but administrators can run, by their app ID. */
  blocked: string[],
  /** Apps every account gets: a schelf.store app ID, or `flathub:` and a Flathub app ID. */
  installed: string[],
  /**
   * Whether programs people download or make themselves run. Off, only the system's own
   * programs and Flatpaks installed for everyone run for anyone but administrators.
   */
  downloaded: boolean,
};

export type Area = "desktop" | "apps" | "system" | "installing";

export type AuthorizedKey = {
  kind: string,
  comment: string,
  fingerprint: string,
};

export type AutoHide = "never" | "always" | "windows";

export type AvailablePrinter = {
  name: string,
  description: string,
  location: string,
};

export type AvailableUpdate = {
  size: number,
  /** Secure Boot has to be given Luft’s new key first. */
  needsKey: boolean,
} & Release;

export type BackgroundSettings = {
  "picture-uri": FilePath,
  "picture-uri-dark": FilePath,
  "picture-options": PictureFit,
};

export type BarLook = "glass" | "solid" | "transparent" | "accent" | "gradient";

export type BarShape = "bar" | "floating" | "separate";

export type Battery = {
  level: number,
  charge: Charge,
  untilFull: number,
  untilEmpty: number,
  rate: number | null,
  capacity: Capacity | null,
  cycles: number[],
  limit: ChargeLimit | null,
};

export type Bluetooth = {
  adapter: Adapter | null,
  hardwareBlocked: boolean,
  paired: BluetoothDevice[],
  nearby: BluetoothDevice[],
};

export type BluetoothDevice = {
  path: string,
  name: string,
  address: string,
  kind: BluetoothDeviceKind,
  connected: boolean,
  trusted: boolean,
  battery: number | null,
};

export type BluetoothDeviceKind = "headphones" | "speaker" | "mouse" | "keyboard" | "gamepad" | "phone" | "computer" | "tablet" | "display" | "printer" | "camera" | "other";

export type Blurs = "everything" | "wallpaper";

export type BottomSettings = {
  shape: BarShape,
  look: BarLook,
  size: number,
  "auto-hide": AutoHide,
};

export type Brightness = {
  displays: { [key in string]: BrightnessControl },
  external: ExternalBrightness,
};

export type BrightnessControl = { state: "ready"; level: number } | { state: "unresponsive" } | { state: "unsupported" };

export type CalendarChange = {
  title?: string | null,
  color?: string | null,
  shown?: boolean | null,
};

export type CalendarInfo = {
  id: string,
  title: string,
  /** `#rrggbb`. */
  color: string,
  shown: boolean,
  writable: boolean,
  source: Source,
  /** Why the calendar couldn't be brought up to date the last time. */
  problem: CalendarProblem | null,
};

/** What stands in a calendar's way, named after the kinds of the service's errors. */
export type CalendarProblem =
/** Its server can't be reached. */
"offline" |
/** Its server has trouble of its own. */
"unavailable" |
/** Its account needs signing in to again. */
"signIn" |
/** Its server doesn't let Luft in. */
"refused" | "gone" |
/** There's no calendar at its address. */
"notCalendar" |
/** Its address doesn't start with `https://`. */
"unprotected" |
/** Its events are damaged. */
"unreadable" | "failed";

export type Capacity = {
  full: number,
  design: number,
};

export type Category = "browser" | "email" | "calendar" | "music" | "videos" | "photos" | "text-editor" | "files" | "archives";

export type CertificatesPolicy = {
  /** Certificate authorities every computer trusts, in PEM. */
  authorities: string[],
};

export type ChangeAppAccess = {
  kind: FirewallAppKind,
  id: string,
  access: FirewallAccess,
};

export type Changing = {
  change: EncryptionChange | null,
  state: string,
  progress: number,
};

/**
 * Which of Luft's releases a computer follows: the stable versions, tagged with the major
 * version alone such as `:1`, or the nightly builds, tagged `:1-nightly`.
 */
export type Channel = "stable" | "nightly";

export type ChannelChoice = {
  chosen: Channel,
  waiting: boolean,
};

export type Charge = "charging" | "discharging" | "empty" | "full" | "not-charging";

export type ChargeLimit = {
  adjustable: boolean,
  enabled: boolean,
  stopsAt: number | null,
  applied: number | null,
  elsewhere: boolean,
};

export type Chip = "ready" | "missing" | "unsupported" | "disabled" | "failing" | "no-pcr-bank" | "unavailable";

export type Choice = {
  name: string,
  description: string,
};

export type Chosen = {
  id: string,
  mode: string,
};

export type ChosenFonts = {
  interface: string | null,
  monospace: string | null,
};

export type ChosenPicture = {
  uri: string,
  /** The first picture, when it’s a folder of them. */
  shown: string,
};

export type Classify = {
  connection: string,
  networkType: NetworkType,
};

export type ClickMethod = "default" | "none" | "areas" | "fingers";

export type Clock = {
  timezone: string,
  automatic: boolean,
  canAutomatic: boolean,
};

export type ClockFace = "monument" | "centered" | "stacked" | "serif" | "heavy" | "thin";

export type ClockFormat = "24h" | "12h";

export type CloudConflict = {
  path: string,
  copy: string,
  copyFrom: Side,
  at: number,
};

export type ColorScheme = "default" | "prefer-dark" | "prefer-light";

export type Computer = {
  name: string,
  /** The system it runs, with its version. */
  os: string | null,
  /** The person’s own name. */
  user: string,
  login: string,
  screenReader: boolean,
  /** Nothing outside the window may change. */
  preview: boolean,
};

export type ComputerDetails = About | { error: string };

export type ComputerSecurity = {
  trust: Trust | null,
  error: string | null,
};

export type CopilotPress = "search" | "app" | "nothing";

export type CopilotSettings = {
  hold: boolean,
  seen: boolean,
  press: CopilotPress,
  app: string,
};

export type CrashReportSending = "always" | "never";

export type CrashReportsPolicy = {
  send: CrashReportSending | null,
};

export type CrashReportsState = {
  available: boolean,
  choice: string,
};

export type Credentials = {
  server?: string | null,
  user?: string | null,
  password?: string | null,
  /** What the account is for; all its provider offers when empty. */
  services?: Service[],
};

export type CursorTheme = {
  name: string,
  title: string,
  path: string,
  removable: boolean,
};

export type CustomShortcut = {
  path: string,
  name: string,
  command: string,
  accelerator: string,
};

export type DarkSchedule = "off" | "sunset" | "custom";

export type DatePlace = "above" | "below";

export type DatetimeSettings = {
  "automatic-timezone": boolean,
};

export type DesktopSettings = {
  icons: boolean,
  home: boolean,
  trash: boolean,
  drives: boolean,
  network: boolean,
  arrangement: IconArrangement,
  sort: IconOrder,
  size: IconSize,
};

export type Details = {
  ipv4: string[],
  ipv6: string[],
  gateway: string | null,
  dns: string[],
  mac: string,
};

export type DeveloperPolicy = {
  tools: boolean | null,
};

export type DevicesPolicy = {
  camera: boolean,
  microphone: boolean,
  bluetooth: boolean,
};

export type DictationEngine = "automatic" | "parakeet" | "whisper";

export type DictationSettings = {
  enabled: boolean,
  language: string,
  engine: DictationEngine,
};

export type Direction = "output" | "input";

export type Disk = {
  device: string,
  encrypted: boolean,
  recoveryUsers: string[],
  keptHomes: KeptHome[],
  encryptionCompliant: boolean,
  tpmUnlocks: boolean,
  trusted: boolean,
  secureBootChanged: boolean,
};

export type Display = {
  id: string,
  /** The same for a display wherever it’s plugged in. */
  key: string,
  name: string,
  builtin: boolean,
  enabled: boolean,
  /** Whether its touches reach the desktop as they are. */
  direct: boolean,
  x: number,
  y: number,
  scale: number,
  /** Quarter turns. */
  transform: number,
  modes: Mode[],
};

export type Displays = {
  /** Which state of the displays this is, for [`arrange_displays`]. */
  serial: number,
  /** Whether the built-in display turns with the computer. */
  rotatesItself: boolean,
  displays: Display[],
};

export type Download = {
  received: number,
  total: number,
  problem: string | null,
};

export type Drive = {
  account: string,
  provider: Provider,
  name: string,
  path: string,
  state: DriveState,
  problem: string | null,
  paused: Pause | null,
  syncing: number,
  usage: Usage | null,
  kept: string[],
  conflicts: CloudConflict[],
  shareLinks: boolean,
  web: boolean,
};

export type DriveState = "connecting" | "ready" | "offline" | "signInAgain" | "problem";

export type DriveTarget = {
  app: string,
  uuid: string,
  drive: string,
  readOnly?: boolean,
};

export type Drives = {
  available: boolean,
  count: number,
  autoUnlock: number,
  changing: Changing | null,
};

export type DrivesSettings = {
  "mount-internal": boolean,
};

export type EapMethod = "peap" | "ttls" | "tls";

export type EncryptionChange = "encrypt" | "decrypt";

export type EncryptionPolicy = {
  "recovery-key-required": boolean,
  "trusted-startup-required": boolean,
};

export type Engine = "parakeet" | "whisper";

export type EnrollProgress = {
  result: string,
  done: boolean,
};

export type Enterprise = {
  method: EapMethod,
  inner: string,
  identity: string,
  anonymousIdentity: string,
  caCertificate: string | null,
  systemCertificates: boolean,
  domain: string,
  clientCertificate: string | null,
  privateKey: string | null,
};

export type ErasePolicy = {
  allowed: Erasing | null,
};

export type EraserMode = "default" | "button";

export type Erasing = "everyone" | "administrators" | "no-one";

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

export type ExtensionSettingValue = boolean | number | string | string[];

export type ExtensionShortcut = {
  key: string,
  label: string,
  accelerators: string[],
  default: string,
  changed: boolean,
};

export type ExtensionShortcutChange = {
  id: string,
  key: string,
  accelerators?: string[] | null,
};

export type ExtensionsPolicy = {
  unreviewed: boolean,
};

export type ExternalBrightness = "ready" | "missing-tool" | "needs-restart" | "no-access";

export type Failure = {
  path: string,
  name: string,
  reason: Reason,
};

/** The file a setting names by its address, when it’s one on this computer. */
export type FilePath = string | null;

/** Where apps of a one-app account may open and save files. */
export type FilePicker =
/** Only in the account's Documents folder. */
"documents" |
/** Nowhere: apps can't ask for files. */
"off";

export type Fingerprints = {
  swipe: boolean,
  stages: number,
  enrolled: string[],
};

export type Firewall = {
  networks: GuardedNetwork[],
  unclassified: NewNetwork[],
  openPorts: OpenPort[],
  apps: FirewallApp[],
};

export type FirewallAccess = "home" | "anywhere" | "blocked";

export type FirewallApp = {
  kind: FirewallAppKind,
  id: string,
  name: string,
  icon: string | null,
  access: FirewallAccess,
};

export type FirewallAppKind = "app" | "program";

/** What the firewall lets in, and the extensions that may have asked it to. */
export type FirewallDetails = {
  rules: Firewall | null,
  extensions: Extension[] | null,
};

export type FirewallPolicy = {
  "home-networks": boolean,
  "public-access": boolean,
  "open-ports": boolean,
};

/** An update for a part of this computer. */
export type FirmwareUpdate = {
  id: string,
  version: string,
  name: string,
  current: string | null,
  restart: boolean,
  size: number,
};

export type Fix = "maker" | "firmware" | "system" | "unknown";

export type FontFamily = {
  name: string,
  styles: number,
  monospace: boolean,
  file: string,
  removable: boolean,
};

export type ForgetApp = {
  kind: FirewallAppKind,
  id: string,
};

export type FoundSecurityKey = {
  found: boolean,
  hasPin: boolean,
  checksFingerprints: boolean,
};

export type FoundSmartCard = {
  found: boolean,
  name: string,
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

export type Glass = {
  picture: string,
  material: LockMaterial,
  dark: boolean,
};

export type GlassMaterial = "luca" | "maris" | "rina";

export type GlassSettings = {
  "rina-frost": number,
  "rina-window-frost": number,
  material: GlassMaterial,
  blurs: Blurs,
  "wallpaper-on-power-saver": boolean,
};

export type GraphicsOffer = {
  to: Variant,
  size: number | null,
};

export type GuardedNetwork = {
  connection: string,
  name: string,
  medium: Medium,
  networkType: NetworkType | null,
};

export type Hand = "right" | "left";

export type Handler = {
  category: Category,
  current: string | null,
  options: AppChoice[],
};

export type Hardware = {
  bluetooth: boolean,
  battery: boolean,
  mouse: boolean,
  touchpad: boolean,
  copilotKey: boolean,
  wifi: boolean,
  pen: boolean,
};

export type HomeChange = {
  operation: HomeOperation,
  user: string,
  authorization: string,
  phrase: string,
  password: string,
};

/** What may change about the private home of an account. */
export type HomeOperation = "create" | "replace" | "remove" | "reseal" | "request" | "enable" | "restore" | "erase" | "retire" | "delete" | "reset" | "add" | "fingerprint" | "forget-fingerprint";

export type HostKey = {
  kind: string,
  fingerprint: string,
};

export type HostSecurity = {
  level: number,
  highest: number,
  missing: Protection[],
  runtime: Protection[],
};

export type HousekeepingSettings = {
  "remove-old-screenshots": boolean,
};

export type HttpSettings = {
  host: string,
  port: number,
};

export type HttpsSettings = {
  host: string,
  port: number,
};

export type IconArrangement = "grid" | "free";

export type IconOrder = "name" | "kind" | "modified";

export type IconSize = "small" | "medium" | "large";

export type IconStyle = "default" | "tinted" | "clear" | "monochrome";

export type Identity = {
  key: string,
  name: string,
  id: string | null,
  icon: string | null,
};

export type IdleAction = "blank" | "suspend" | "shutdown" | "interactive" | "nothing" | "logout";

export type InputMethod = {
  id: string,
  name: string,
  language: string,
};

export type InstallState = { state: "downloading"; received: number; total: number | null } | { state: "installing" };

export type InterfaceSettings = {
  "color-scheme": ColorScheme,
  "clock-format": ClockFormat,
  "clock-show-seconds": boolean,
  "clock-show-weekday": boolean,
  "show-battery-percentage": boolean,
  "text-scaling-factor": number,
  "cursor-theme": string,
  "cursor-size": number,
  "locate-pointer": boolean,
  "enable-animations": boolean,
  "enable-hot-corners": boolean,
};

export type Ip = {
  method: string,
  addresses: string[],
  gateway: string,
  dns: string[],
  search: string[],
  automaticDns: boolean,
  automaticRoutes: boolean,
  routes: Route[],
};

export type Join = {
  device: string,
  ssid: string,
  security: Security,
  password?: string,
  hidden?: boolean,
  enterprise?: Enterprise | null,
  /** The saved connection to give the new password, when there is one. */
  saved?: string | null,
};

/** An organization's enrollment file, checked, with what its policy decides. */
export type Joining = {
  name: string,
  address: string,
  key: string,
  policy: Policy,
  text: string,
};

/** The home of an account that was removed. */
export type KeptHome = {
  user: string,
  id: string,
  size: number,
};

export type KeyKind = "mldsa44-ed25519" | "ed25519" | "ecdsa";

/**
 * Whether a key counts, must be added again so the organization can check its model, or
 * doesn't count under the organization's policy.
 */
export type KeyStanding = "counts" | "add-again" | "refused";

export type Keyboard = {
  id: string,
  level: number,
  max: number,
};

export type KeyboardSettings = {
  repeat: boolean,
  delay: number,
  "repeat-interval": number,
};

export type Keyring = {
  ssh: Ssh | null,
} & KeyringStatus;

export type KeyringStatus = {
  locked: boolean,
  tpmSealed: boolean,
  fingerprintUnlock: boolean,
  pin: boolean,
  itemCount: number,
  chip: Chip,
  lockWithScreen: boolean,
};

export type Kind = "wired" | "wifi" | "vpn" | "other";

export type KioskPolicy = {
  /** The account that signs in by itself and shows only the kiosk. */
  account: string | null,
  /** The one app the kiosk shows full screen, by its app ID. */
  app: string | null,
  /** The website a web kiosk shows, the browser kept from every other. */
  site: string | null,
  /** Seconds without input after which the kiosk starts over clean. */
  "reset-after": number | null,
  /** The time of day the kiosk starts over clean, such as `03:00`. */
  "reset-at": TimeOfDay | null,
};

export type Known = {
  connection: string,
  ssid: string,
  networkType: NetworkType | null,
  managed: boolean,
};

export type KnownWired = {
  connection: string,
  name: string,
  networkType: NetworkType | null,
  managed: boolean,
};

export type Language = {
  code: string,
  name: string,
  engine: Engine,
};

export type Layout = {
  id: string,
  name: string,
  custom: boolean,
};

export type LeftSettings = {
  shape: BarShape,
  look: BarLook,
  size: number,
  "auto-hide": AutoHide,
};

export type Library = {
  system: WallpaperGroup[],
  folder: string,
  wallpapers: Wallpaper[],
  groups: WallpaperGroup[],
};

export type Link = "connected" | "connecting" | "disconnected" | "unplugged";

export type LocaleSettings = {
  region: string,
};

export type LocationSettings = {
  enabled: boolean,
};

export type LockMaterial = "frosted" | "fluted" | "luca" | "maris" | "rina" | "clear";

export type LockPlace = "top-start" | "top-center" | "top-end" | "middle-start" | "middle-center" | "bottom-start" | "bottom-center";

export type LockTransition = "fade" | "slide";

export type LoginScreen = {
  sharedWallpaper: string | null,
  showUsers: boolean,
  hiddenUsers: string[],
  defaultSession: string,
  sessions: LoginSession[],
};

export type LoginSession = {
  id: string,
  name: string,
};

export type LoudnessSettings = {
  "allow-volume-above-100-percent": boolean,
  "event-sounds": boolean,
};

export type LuftSettings = {
  "wallpaper-shuffle": string,
  "wallpaper-shuffle-every": number,
  "wallpaper-shuffled": Seconds,
  "wallpaper-focus": [number, number],
  "wallpaper-focus-dark": [number, number],
  "live-wallpaper": FilePath,
  "live-wallpaper-dark": FilePath,
  "live-wallpaper-on-battery": boolean,
  "dark-schedule": DarkSchedule,
  "dark-schedule-from": number,
  "dark-schedule-to": number,
  "online-lookups": boolean,
  accent: Accent,
  "accent-color": string,
  "pure-black": boolean,
  "rounded-window-corners": boolean,
  "app-icon-style": IconStyle,
  "app-icon-tint": string,
  "lock-screen-date": DatePlace,
  "lock-screen-material": LockMaterial,
  "lock-screen-picture": string,
  "lock-screen-picture-shown": string,
  "lock-screen-transition": LockTransition,
  "lock-screen-clock": ClockFace,
  "lock-screen-clock-size": number,
  "lock-screen-clock-place": LockPlace,
  "lock-screen-widgets-place": LockPlace,
  "lock-screen-sign-in-place": LockPlace,
  "lock-screen-widgets": string[],
  "lock-screen-clock-color": string,
  "variable-refresh": VariableRefresh,
  "touch-taskbar-off": string[],
  "taskbar-shown": boolean,
  "taskbar-arrangement": ([string, string[]])[],
  "taskbar-show-pinned": boolean,
  "taskbar-badges": boolean,
  "taskbar-displays": TaskbarDisplays,
  "taskbar-windows-per-display": boolean,
  "window-tiling": TilingMode,
  "tiling-layout": TilingLayout,
  "tiling-gaps": TilingGaps,
  board: boolean,
  "shake-to-find-pointer": boolean,
  "favorite-apps": string[],
  "week-start": WeekStart,
  "lock-screen-content": boolean,
  "taskbar-windows-per-workspace": boolean,
  "taskbar-gust-button": boolean,
  "gust-pin-new-apps": boolean,
  "reopen-apps": boolean,
  "tiling-new-windows": NewWindows,
  "see-through-apps": string[],
  "see-through-keep-text": boolean,
  "search-web-engine": SearchEngine,
  "gust-look": StartLook,
  "see-through-opacity": number,
  "theme-apps": boolean,
  "floating-apps": string[],
};

export type MagnifierSettings = {
  "mag-factor": number,
};

/**
 * Any other connection, such as a VPN or a Wi-Fi network that signs in with a certificate,
 * as a NetworkManager keyfile.
 */
export type ManagedConnection = {
  name: string,
};

/** A printer added on every computer, by its address, such as `ipp://printer.example/ipp/print`. */
export type ManagedPrinter = {
  name: string,
  address: string,
};

/** A Wi-Fi network every computer joins, open or with a password. */
export type ManagedWifi = {
  name: string,
  hidden: boolean,
};

export type Management = {
  member: Member | null,
  erasable: boolean,
};

export type MediaSettings = {
  "lock-key-notices": boolean,
};

export type Medium = "wifi" | "wired";

/** The organization this computer belongs to. */
export type Member = {
  name: string | null,
  address: string,
  key: string,
  computer: string,
};

export type Metered = "automatic" | "yes" | "no";

export type Mode = {
  key: string,
  width: number,
  height: number,
  hz: number,
  preferred: boolean,
  current: boolean,
  variable: boolean,
};

export type Model = {
  id: string,
  engine: Engine,
  name: string,
  licence: string,
  credit: string,
  homepage: string,
  size: number,
  installed: boolean,
  usage: number,
  download: Download | null,
};

export type MouseSettings = {
  speed: number,
  "accel-profile": Acceleration,
  "left-handed": boolean,
  "natural-scroll": boolean,
};

export type NearbySharingPolicy = {
  "visible-to": Visibility | null,
};

export type Network = {
  wifi: Wifi | null,
  known: Known[],
  knownWired: KnownWired[],
  wired: Wired[],
  vpns: Vpn[],
  airplane: Airplane | null,
};

export type NetworkPolicy = {
  wifi: ManagedWifi[],
  profiles: ManagedConnection[],
};

export type NetworkType = "home" | "public";

export type NewKey = "ed25519" | "mldsa44-ed25519" | "chip";

export type NewNetwork = {
  connection: string,
  name: string,
};

export type NewWindows = "beside-focused" | "at-end";

export type NightSettings = {
  enabled: boolean,
  temperature: number,
  "schedule-automatic": boolean,
  "schedule-from": number,
  "schedule-to": number,
};

export type NotificationsSettings = {
  "show-banners": boolean,
  "show-in-lock-screen": boolean,
};

export type OneAppPolicy = {
  /** The accounts that sign in as usual and get only `apps`. */
  accounts: string[],
  /** The apps these accounts may open, by their app ID. */
  apps: string[],
  "file-picker": FilePicker,
};

export type OnlineAccounts = { state: "ready"; snapshot: AccountsSnapshot } | { state: "notInstalled" } | { state: "refused" } | { state: "failed"; error: string };

export type OpenPort = {
  port: number,
  protocol: Protocol,
  networks: PortNetworks,
};

export type Order = "popular" | "rating" | "newest";

export type OrganizationPolicy = {
  name: string | null,
};

export type OtherSystem = {
  id: string,
  kind: SystemKind,
  name: string,
  size: number,
};

export type Overview = {
  models: Model[],
  languages: Language[],
  language: Language,
  engine: Engine,
  /** The engines this computer's processor can run. */
  engines: Engine[],
};

/** A page of Settings. */
export type Page = "home" | "network" | "bluetooth" | "display" | "sounds" | "effects" | "custom" | "notificationSounds" | "power" | "input" | "keyboard" | "shortcuts" | "dictation" | "mouse" | "pen" | "printers" | "appearance" | "themes" | "wallpaper" | "taskbar" | "gust" | "glass" | "desktop" | "lock" | "text" | "icons" | "pointer" | "cursorStore" | "colors" | "windows" | "accessibility" | "privacy" | "encryption" | "keyring" | "remote" | "sharing" | "accounts" | "signIn" | "login" | "apps" | "defaults" | "startup" | "permissions" | "language" | "system" | "updates";

export type PairingKind = "confirm" | "authorize" | "pin" | "passkey" | "display";

export type PairingRequest = {
  id: number,
  device: string,
  name: string,
  kind: PairingKind,
  code: string | null,
};

export type PasswordOutcome = "changed" | "wrongPassword" | ({ wait: number }) & { tooWeak?: never } | ({ tooWeak: Weakness }) & { wait?: never };

export type Pause = "metered" | "battery";

export type PenAction = "middle" | "right" | "back" | "forward" | "switch-monitor" | "keybinding" | "eraser" | "screenshot" | "notes" | "gust" | "nothing";

export type PenSettings = {
  hand: Hand,
  "button-keybinding": string,
  "secondary-button-keybinding": string,
  "eraser-button-keybinding": string,
  "button-action": PenAction,
  "secondary-button-action": PenAction,
  "eraser-button-action": PenAction,
  "eraser-button-mode": EraserMode,
  "pressure-curve": number[],
  "eraser-pressure-curve": number[],
};

export type Phone = {
  id: string,
  number: string,
};

export type PictureFit = "none" | "wallpaper" | "centered" | "scaled" | "stretched" | "zoom" | "spanned";

/** Displays that show the same thing. */
export type Placed = {
  x: number,
  y: number,
  scale: number,
  transform: number,
  displays: Chosen[],
};

export type PlayingApp = {
  index: number,
  name: string,
  volume: number,
  muted: boolean,
  output: number,
};

/** A drive plugged in now that an app could be given. */
export type PluggedDrive = {
  uuid: string,
  drive: string,
  label: string,
  size: number,
};

export type PointingSettings = {
  "secondary-click-enabled": boolean,
  "secondary-click-time": number,
  "dwell-click-enabled": boolean,
  "dwell-time": number,
};

/**
 * The settings an organization decided for its computers. A value left out stays the
 * person's choice; one given is applied by the service that owns the setting, which refuses
 * to change it.
 */
export type Policy = {
  organization: OrganizationPolicy,
  "screen-lock": ScreenLockPolicy,
  updates: SystemUpdatesPolicy,
  firewall: FirewallPolicy,
  software: SoftwarePolicy,
  developer: DeveloperPolicy,
  extensions: ExtensionsPolicy,
  encryption: EncryptionPolicy,
  accounts: AccountsPolicy,
  "remote-login": RemoteLoginPolicy,
  "nearby-sharing": NearbySharingPolicy,
  "crash-reports": CrashReportsPolicy,
  "sign-in": SignInPolicy,
  usb: UsbPolicy,
  erase: ErasePolicy,
  devices: DevicesPolicy,
  "screen-capture": ScreenCapturePolicy,
  network: NetworkPolicy,
  certificates: CertificatesPolicy,
  printers: ManagedPrinter[],
  appearance: AppearancePolicy,
  region: RegionPolicy,
  settings: SettingsPolicy,
  apps: AppsPolicy,
  kiosk: KioskPolicy,
  "one-app": OneAppPolicy,
};

export type Port = {
  detected: boolean,
} & Choice;

export type PortNetworks = "home" | "anywhere";

export type PostSettings = {
  visibility: PostVisibility,
  name: string,
  devices: ([string, string])[],
  folder: string,
  "copy-text": boolean,
  "copy-picture": boolean,
};

export type PostVisibility = "no-one" | "your-devices" | "everyone";

export type PowerButton = "nothing" | "suspend" | "interactive";

export type PowerDevice = {
  id: string,
  name: string | null,
  kind: PowerDeviceKind,
  level: number,
  charging: boolean,
};

export type PowerDeviceKind = "mouse" | "keyboard" | "headphones" | "speaker" | "gamepad" | "phone" | "tablet" | "pen" | "touchpad" | "other";

export type PowerSettings = {
  "idle-dim": boolean,
  "idle-brightness": number,
  "sleep-inactive-ac-type": IdleAction,
  "sleep-inactive-ac-timeout": number,
  "sleep-inactive-battery-type": IdleAction,
  "sleep-inactive-battery-timeout": number,
  "power-button-action": PowerButton,
  "power-saver-profile-on-low-battery": boolean,
  "power-saver-battery-level": number,
};

export type PowerState = {
  battery: Battery | null,
  devices: PowerDevice[],
  keyboard: Keyboard | null,
  profiles: Profiles | null,
};

export type PresharedKey = {
  path: string,
  key: string,
};

export type PrintJob = {
  id: number,
  printer: string,
  name: string,
  owner: string,
  state: number,
  created: number,
  mine: boolean,
};

export type Printer = {
  name: string,
  description: string,
  location: string,
  model: string,
  device: string,
  state: number,
  reasons: string[],
  message: string,
  accepting: boolean,
  temporary: boolean,
  default: boolean,
  markers: ([string, number, string])[],
  media: string[],
  mediaDefault: string,
  sides: string[],
  sidesDefault: string,
  colorModes: string[],
  colorModeDefault: string,
};

export type PrinterDevice = {
  uri: string,
  link: PrinterLink,
  name: string,
  model: string,
  deviceId: string,
};

export type PrinterDriver = {
  name: string,
  description: string,
  suits: boolean,
};

export type PrinterLink = "usb" | "network";

export type PrintersState = {
  printers: Printer[],
  available: AvailablePrinter[],
  jobs: PrintJob[],
};

export type PrivacySettings = {
  "disable-camera": boolean,
  "disable-microphone": boolean,
  "remember-recent-files": boolean,
  "recent-files-max-age": number,
  "remove-old-temp-files": boolean,
  "remove-old-trash-files": boolean,
  "old-files-age": number,
};

export type Problem = {
  id: string,
  time: number,
  restart: Restart,
  graphics: string[],
  evidence: string[],
  suggestions: Suggestion[],
};

export type Profile = {
  kind: Kind,
  name: string,
  autoconnect: boolean,
  allUsers: boolean,
  metered: Metered,
  ipv4: Ip,
  ipv6: Ip,
  mtu: number,
  mac: string,
  wireless: Wireless | null,
};

export type Profiles = {
  active: string,
  available: string[],
  degraded: string[],
};

export type Progress = {
  stage: Stage,
  fraction: number | null,
  transfer: Transfer | null,
};

export type Protection = {
  id: string,
  name: string,
  fix: Fix,
};

export type Protocol = "tcp" | "udp";

export type Provider = "dropbox" | "icloud" | "nextcloud" | "webdav" | "google" | "caldav";

export type ProxyMode = "none" | "manual" | "auto";

export type ProxySettings = {
  mode: ProxyMode,
  "autoconfig-url": string,
  "ignore-hosts": string[],
};

export type Purpose = "authority" | "client" | "key";

export type Radio = {
  frequency: number,
  bssid: string,
  bitrate: number,
};

export type Reason = "password" | "other";

export type ReducedMotion = "no-preference" | "reduce";

export type RegionPolicy = {
  /** A time zone from the tz database, such as `Europe/Tirane`. */
  "time-zone": string | null,
  /** A locale every account and the login screen use, such as `sq_AL.UTF-8`. */
  language: string | null,
};

export type Release = {
  version: string | null,
  notes: Section[] | null,
  released: number | null,
};

export type Remembered = {
  allowed: number,
  total: number,
};

export type RemoteLogin = {
  enabled: boolean,
  passwordLogin: boolean,
  publicNetworks: boolean,
  accounts: string[],
  hostKeys: HostKey[],
  hostname: string,
};

export type RemoteLoginPolicy = {
  allowed: boolean,
  passwords: boolean,
};

export type Removal = "removed" | "mayLoseFiles";

export type Requirement = {
  id: string,
  met: boolean,
  missing: string,
};

export type Restart = "graceful" | "forced" | "emergency";

export type RightSettings = {
  shape: BarShape,
  look: BarLook,
  size: number,
  "auto-hide": AutoHide,
};

export type Role = "interface" | "monospace";

export type Route = {
  destination: string,
  gateway: string,
  metric: number | null,
};

export type Rules = {
  /** Whether this account only gets the apps chosen for it. */
  limited: boolean,
} & Policy;

export type SandboxDevice = "usb" | "serial";

export type SandboxSwitch = "internet" | "downloads" | "x11" | "microphone" | "camera";

export type Save = {
  path: string,
  profile: Profile,
  secret?: string | null,
};

export type Schedule = "daily" | "weekly" | "never";

export type ScreenCapturePolicy = {
  screenshots: boolean,
  recording: boolean,
};

export type ScreenLockPolicy = {
  enabled: boolean | null,
  "screen-off": number | null,
  "lock-after": number | null,
};

export type ScreensaverSettings = {
  "lock-enabled": boolean,
  "lock-delay": number,
};

export type SearchEngine = "duckduckgo" | "google" | "bing" | "brave" | "ecosia" | "startpage" | "kagi";

/** A moment, in seconds since 1970. */
export type Seconds = number;

export type Section = {
  area: Area,
  title: string,
  changes: string[],
};

export type SecureBoot = "on" | "off" | "setup" | "unsupported";

export type Security = "open" | "owe" | "wep" | "psk" | "sae" | "enterprise";

export type SeeingSettings = {
  "high-contrast": boolean,
  "reduced-motion": ReducedMotion,
};

export type Service = "files" | "calendars";

export type SessionSettings = {
  "idle-delay": number,
};

export type SettingsPolicy = {
  /** Pages Settings doesn't show, such as `bluetooth` or `network/vpn`. */
  hidden: string[],
};

export type Shared = {
  id: string,
  app: App | null,
  program: string | null,
  kind: SharedKind,
  since: number,
  remembered: boolean,
  active: boolean,
};

export type SharedKind = "screen" | "control" | "input" | "windows-private" | "windows-see" | "windows-use" | "windows-record";

export type Shortcut = {
  schema: string,
  key: string,
  name: string,
  category: ShortcutCategory,
  defaults: string[],
};

export type ShortcutCategory = "system" | "windows" | "tiling" | "workspaces" | "screenshots" | "media";

export type Side = "thisDevice" | "cloud";

export type SignInChange = { outcome: "done" } | { outcome: "refused"; refusal: SignInRefusal };

export type SignInEnrolled = {
  id: string,
  name: string,
};

export type SignInKey = {
  id: string,
  name: string,
  lockOnRemoval: boolean,
  standing: KeyStanding,
};

export type SignInMethods = {
  securityKeys: SignInKey[],
  smartCards: SignInEnrolled[],
};

export type SignInPolicy = {
  /** The only ways anyone signs in, or all of them when left out. */
  ways: SignInWay[] | null,
  /** The AAGUIDs of the only models of security key that may be added. */
  "security-keys": string[] | null,
  /**
   * Whether a security key must prove its model with its maker's certificate before it's
   * added, and only keys that did count.
   */
  "key-attestation": boolean,
  /**
   * The certificates, in PEM, of authorities whose keys prove their model besides the makers
   * the FIDO Alliance lists, such as the organization's own.
   */
  "key-attestation-roots": string[] | null,
  /** The certificates, in PEM, of the only authorities whose smart cards may be added. */
  "card-issuers": string[] | null,
  "taken-out": TakenOut | null,
  /** The only ways administrators confirm it's them, or the ways they sign in with. */
  administrators: SignInWay[] | null,
};

/** Why adding or changing failed, for the page to say in its own words. */
export type SignInRefusal = "not-authorized" | "no-key" | "no-card" | "wrong-pin" | "blocked" | "pin-too-simple" | "timed-out" | "already-enrolled" | "key-not-allowed" | "key-unverified" | "key-compromised" | "managed" | "failed";

export type SignInStep = {
  session: string,
  step: Step,
};

export type SignInWay = "security-key" | "smart-card" | "fingerprint" | "password";

export type SigningKey = {
  state: SigningKeyState,
  nextKey: SigningKeyState | null,
  available: boolean,
  missed: number,
  otherKeys: string[],
  removingOtherKeys: boolean,
};

export type SigningKeyState = "none" | "pending" | "enrolled";

export type Snapshot = {
  settings: { [key in string]: { [key in string]: Value } },
  applied: string | null,
};

export type SocksSettings = {
  host: string,
  port: number,
};

export type SoftwarePolicy = {
  "system-packages": boolean,
  "package-sources": boolean,
  /** The only places apps may come from, or all of them when left out. */
  "app-sources": AppSource[] | null,
};

export type Sound = {
  outputs: SoundDevice[],
  inputs: SoundDevice[],
  apps: PlayingApp[],
  cards: SoundCard[],
  defaultOutput: string,
  defaultInput: string,
};

export type SoundCard = {
  index: number,
  description: string,
  profile: string | null,
  profiles: Choice[],
};

export type SoundDevice = {
  index: number,
  name: string,
  description: string,
  volume: number,
  muted: boolean,
  balance: number | null,
  port: string | null,
  ports: Port[],
};

export type SoundLevel = {
  direction: Direction,
  peak: number,
};

export type SoundSet = {
  used: number,
  skipped: string[],
};

export type SoundsSettings = {
  notifications: boolean,
  devices: boolean,
  "volume-feedback": boolean,
  custom: { [key in string]: string },
  volume: number,
  screenshots: boolean,
  recording: boolean,
  "sign-in": boolean,
  keyboard: boolean,
};

/** Where a calendar comes from. */
export type Source =
/** Kept on this computer only. */
{ kind: "local" } |
/** One of an online account's calendars, `name` being the account's. */
{ kind: "account"; account: string; name: string } |
/** A calendar read from an address, such as a `.ics` subscription. */
{ kind: "subscription"; url: string };

export type SourcesSettings = {
  sources: ([string, string])[],
  "xkb-options": string[],
};

export type Ssh = {
  socket: string,
  chipKeys: boolean,
  keys: SshKey[],
};

export type SshKey = {
  fingerprint: string,
  name: string,
  kind: KeyKind | null,
  chip: boolean,
  confirm: boolean,
  added: number,
  loaded: boolean,
};

export type SshSession = {
  id: string,
  account: string,
  address: string,
  since: number,
};

/** Whether a stable version of Luft is out, as far as the update server could say. */
export type StableRelease = "released" | "notYet" | "unknown";

export type Stage = "waiting" | "preparing" | "downloading" | "installing" | "removing" | "finishing";

export type Standing = { kind: "ready" } | { kind: "signInAgain"; reason: string };

export type StartLook = "panel" | "palette";

export type Startup = {
  installed: boolean,
  measured: boolean,
  available: boolean,
  withoutKey: boolean,
};

export type StartupApp = {
  id: string,
  name: string,
  enabled: boolean,
  removable: boolean,
};

export type Status = {
  current: Release,
  staged: Release | null,
  previous: Release | null,
  returning: Release | null,
  switching: Variant | null,
};

export type Step = { step: "working" } | { step: "browser"; url: string } | { step: "code"; prompt: string; texted: boolean } | { step: "phones"; phones: Phone[] } | { step: "approve" } | { step: "done"; account: string } | { step: "failed"; message: string };

/**
 * What a plugged-in stick holds: an organization's enrollment file, or one that can't be
 * used, and why.
 */
export type Stick = {
  kind: "valid",
} & Joining | { kind: "invalid"; problem: string };

export type Storage = {
  total: number,
  free: number,
  manageable: boolean,
};

export type StoreFile = {
  index: number,
  name: string,
  size: number,
};

export type StoreItem = {
  id: number,
  name: string,
  author: string,
  rating: number,
  downloads: number,
  preview: string | null,
  files: StoreFile[],
};

export type StorePage = {
  items: StoreItem[],
  pages: number,
};

export type Suggestion = {
  step: string,
  detail: string,
  action: SuggestionAction | null,
};

export type SuggestionAction = "firmware-settings";

export type Switchable = "location" | "camera" | "clipboard";

export type SystemKind = "windows" | "linux";

export type SystemShortcut = {
  accelerators: string[],
} & Shortcut;

export type SystemUpdates = {
  status: Status,
  available: AvailableUpdate | null,
  /** When the computer last looked for updates. */
  checked: number | null,
  /** How many apps have updates. */
  apps: number | null,
  policy: UpdatePolicy | null,
  channel: ChannelChoice | null,
};

export type SystemUpdatesPolicy = {
  schedule: UpdateSchedule | null,
  download: boolean | null,
  channel: Channel | null,
  image: string | null,
};

export type Tablet = {
  id: string,
  name: string,
  /** The key of the display it draws on, which none has when it draws on all of them. */
  display: string,
  /** Whether it keeps the shape of what it draws on. */
  proportions: boolean,
};

export type TakenOut = "lock" | "sign-out";

/** Something with a volume of its own. */
export type Target = "output" | "input" | "app";

export type TaskbarDisplays = "all" | "primary";

export type Theme = {
  id: string,
  name: string,
  user: boolean,
  settings: { [key in string]: { [key in string]: Value } },
  wallpaper: string | null,
  wallpaperAccent: string | null,
};

export type Themes = {
  themes: Theme[],
  applied: string | null,
  /** What the desktop looks like now. */
  current: { [key in string]: { [key in string]: Value } },
  /** Settings that a theme with changing wallpapers doesn’t fix. */
  shuffled: { [key in string]: string[] },
};

export type Thumbnail = {
  path: string,
  width: number,
  height: number,
};

export type TilingGaps = "none" | "small" | "medium" | "large";

export type TilingLayout = "dwindle" | "master";

export type TilingMode = "off" | "tiling" | "scrolling";

/** A time of day as `HH:MM` on the 24-hour clock. */
export type TimeOfDay = string;

export type TopSettings = {
  shape: BarShape,
  look: BarLook,
  size: number,
  "auto-hide": AutoHide,
};

export type TouchpadEvents = "enabled" | "disabled" | "disabled-on-external-mouse";

export type TouchpadSettings = {
  speed: number,
  "tap-to-click": boolean,
  "send-events": TouchpadEvents,
  "two-finger-scrolling-enabled": boolean,
  "edge-scrolling-enabled": boolean,
  "scroll-speed": number,
  "click-method": ClickMethod,
  "natural-scroll": boolean,
  "disable-while-typing": boolean,
};

export type Tpm = {
  usable: boolean,
};

export type Traffic = {
  received: number,
  sent: number,
};

/** How many bytes of a download arrived, out of how many. */
export type Transfer = {
  done: number,
  total: number,
};

export type Trust = {
  secureBoot: SecureBoot,
  tpm: Tpm,
  signingKey: SigningKey,
  startup: Startup,
  disk: Disk,
  drives: Drives,
  antiCheat: AntiCheat,
};

export type TypingSettings = {
  "stickykeys-enable": boolean,
  "slowkeys-delay": number,
  "bouncekeys-delay": number,
  "slowkeys-enable": boolean,
  "bouncekeys-enable": boolean,
  "mousekeys-enable": boolean,
};

/** How often the system looks for updates by itself, and whether it downloads what it finds. */
export type UpdatePolicy = {
  schedule: Schedule,
  download: boolean,
};

export type UpdateSchedule = "daily" | "weekly" | "never";

export type UpdateWork = { kind: "check" } | { kind: "download" } | { kind: "rollback" } | { kind: "channel"; to: Channel } | { kind: "switch"; to: Variant } | { kind: "firmware" };

export type Usage = {
  used: number,
  total: number,
};

export type UsbDevice = {
  id: string,
  name: string,
};

export type UsbMode = "off" | "while-locked" | "no-drives" | "known-only";

export type UsbPolicy = {
  protection: UsbProtectionMode | null,
  "read-only": boolean,
};

export type UsbProtection = {
  mode: UsbMode,
  waiting: UsbDevice[],
  trusted: UsbDevice[],
};

export type UsbProtectionMode = "off" | "while-locked" | "no-drives" | "known-only";

export type User = {
  userName: string,
  realName: string,
  picture: string | null,
  administrator: boolean,
  hasPassword: boolean,
};

export type Users = {
  me: User,
  others: User[],
};

export type Value = null | boolean | number | string | Value[] | { [key in string]: Value };

export type VariableRefresh = "games" | "fullscreen";

export type Variant = "standard" | "nvidia";

export type Visibility = "no-one" | "your-devices" | "everyone";

export type VisualBell = "fullscreen-flash" | "frame-flash";

export type Vpn = {
  connection: string,
  name: string,
  active: string | null,
  state: Link,
  managed: boolean,
  withoutPresharedKey: boolean,
};

export type Wallpaper = {
  path: string,
  name: string,
  live: boolean,
};

export type WallpaperGroup = {
  name: string,
  path: string,
  wallpapers: Wallpaper[],
};

/** When a wallpaper shows. */
export type WallpaperSide = "both" | "light" | "dark";

export type Weakness = "too-short" | "too-similar" | "dictionary-word" | "contains-name" | "too-simple" | "rejected";

export type WeekStart = "automatic" | "monday" | "sunday";

export type Wifi = {
  device: string,
  enabled: boolean,
  hardwareEnabled: boolean,
  networks: WifiNetwork[],
};

export type WifiNetwork = {
  ssid: string,
  strength: number,
  security: Security,
  saved: string | null,
  joined: boolean,
  state: Link,
  details: Details | null,
  radio: Radio | null,
};

export type WindowsDevice = {
  device: string,
  name: string | null,
};

export type WireGuard = {
  name: string,
  privateKey: string,
  addresses: string[],
  dns: string[],
  mtu?: number | null,
  listenPort?: number | null,
  peers: WireGuardPeer[],
};

export type WireGuardPeer = {
  publicKey: string,
  presharedKey: string,
  endpoint: string,
  allowedIps: string[],
  keepalive?: number | null,
};

export type Wired = {
  device: string,
  connection: string | null,
  name: string,
  phone: boolean,
  state: Link,
  speed: number | null,
  details: Details | null,
};

export type Wireless = {
  security: Security,
  enterprise: Enterprise | null,
};

export type WmSettings = {
  "visual-bell": boolean,
  "visual-bell-type": VisualBell,
};

export type Zone = {
  id: string,
  country: string | null,
};
