# Settings: the Apps, Privacy and Security pages.
#
# Terms used throughout:
# "security chip" is how these pages name the computer's TPM (Trusted Platform Module). Use a plain-language
# phrase for it rather than "TPM", unless "TPM" is what people in your language commonly say.
# "Secure Boot" is the firmware feature's product name and normally stays untranslated.
# "recovery key" is the long code that unlocks an encrypted drive when nothing else can. Use one consistent term.
# "PIN" is a short code asked for after a fingerprint, to unlock saved passwords and keys. Use the usual term for a bank card PIN.
# "keyring" is where saved passwords and keys are kept.

## Shared buttons

settings-protection-cancel = Cancel
settings-protection-close = Close
# Button that restarts the computer
settings-protection-restart = Restart
# Button that removes the item in the row
settings-protection-remove = Remove
# Button that turns a feature on
settings-protection-turn-on = Turn on
# Button that starts setting up a feature
settings-protection-set-up = Set up

## Privacy: screen lock

settings-privacy-screen-lock = Screen lock
settings-privacy-screen-off = Screen turns off
settings-privacy-screen-off-never = Never
settings-privacy-lock-when-off = Lock the screen when it turns off
settings-privacy-lock-after = Lock after
settings-privacy-lock-after-hint = Once the screen is off
# Lock delay option: lock as soon as the screen turns off
settings-privacy-lock-immediately = Immediately

## Privacy: location, camera and microphone

settings-privacy-app-access = App access
settings-privacy-location-services = Location services
settings-privacy-location-services-hint = For maps, weather and time zones
settings-privacy-camera-allow = Allow apps to use the camera
settings-privacy-microphone-allow = Allow apps to use the microphone

## Privacy: things looked up online

settings-privacy-online = Online
settings-privacy-lookups = Weather and currency rates
settings-privacy-lookups-hint = Through luft.computer, which only learns roughly where you are
settings-crash-reports = Crash reports
settings-crash-reports-description = When one of Luft’s own programs closes unexpectedly, a report can help fix it.
settings-crash-reports-unavailable = This version of Luft doesn’t send crash reports.
settings-crash-reports-send = Send reports
settings-crash-reports-ask = Ask each time
settings-crash-reports-always = Send without asking
settings-crash-reports-never = Never send
settings-crash-reports-contents = What’s in a report
settings-crash-reports-holds-program = Which program closed and the version of Luft you have
settings-crash-reports-holds-failure = How it closed, such as the error it ran into
settings-crash-reports-holds-stack = Where in the program’s code it was
settings-crash-reports-holds-system = Who made your graphics card, and whether NVIDIA’s driver runs it
settings-crash-reports-holds-install = A random number for this computer, so the same problem is counted once per computer
settings-crash-reports-never-holds = It never holds your files, what was on the screen, the program’s memory, your name, your computer’s name or anything else that says who you are. Paths in your home folder are taken out.
settings-crash-reports-close = Close
settings-crash-reports-install = Random number for this computer
settings-crash-reports-install-hint = Made when the first report is sent
settings-crash-reports-reset = Reset
settings-crash-reports-reset-title = Reset the random number?
settings-crash-reports-reset-description = The next report sent gets a new one, so it can’t be linked to reports sent before.

## Privacy: file history

settings-privacy-file-history = File history
settings-privacy-remember-files = Remember recently used files
settings-privacy-keep-history = Keep history for
# History length option: keep it without a time limit
settings-privacy-keep-forever = Forever
settings-privacy-clear-history = Clear history
# Button, verb
settings-privacy-clear = Clear
settings-privacy-clear-title = Clear file history?
settings-privacy-clear-description = The files themselves stay where they are.

## Privacy: trash and temporary files

settings-privacy-cleanup = Trash and temporary files
settings-privacy-empty-trash = Empty trash automatically
settings-privacy-delete-temp = Delete temporary files automatically
settings-privacy-delete-temp-hint = Ones nothing has used lately
settings-privacy-delete-screenshots = Delete screenshots automatically
settings-privacy-delete-screenshots-hint = They go to the trash first
settings-privacy-delete-after = Delete after

## Security: summary at the top of the page

settings-security-protections = Protections
settings-security-protected = Your device is protected
settings-security-could-be-safer = Your device could be safer
settings-security-not-encrypted-description = Its drive isn’t encrypted, so anyone who takes it out can read your files.
# $action is the button “Trust this startup”, $page the page it’s on, “Device encryption”
settings-security-starts-differently-description = If you changed its Secure Boot settings, an administrator can choose “{ $action }” in { $page }.
# "Updates" is the name of another Settings page
settings-security-firmware-ready-description = Firmware updates for your hardware are ready in Updates.
settings-security-encrypted-secure-boot = Your drive is encrypted and Secure Boot checks how it starts.
settings-security-encrypted = Your drive is encrypted.
settings-security-secure-boot-unfinished = Secure Boot isn’t set up for Luft yet

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Only trusted software can start this computer
settings-security-chip = Security chip
settings-security-chip-description = Keeps keys safe and checks how this computer started
settings-firmware-updates-ready = Firmware updates are ready
# "Updates" is the name of another Settings page
settings-firmware-updates-count = { $count ->
    [one] { $count } update for your hardware in Updates
   *[other] { $count } updates for your hardware in Updates
}

## Security: signed startup
# Signed startup means the boot menu and system are signed with a key made for this computer.
# Adding that key happens on a blue firmware screen (MokManager) after a restart.

settings-security-signed-startup = Signed startup
settings-security-signed-startup-on = The boot menu and system are signed for this computer
settings-security-signed-startup-purpose = Only lets software signed for this computer start it
settings-security-signed-startup-restart = Starts being used after you restart
settings-security-signed-startup-next = Luft has a new Secure Boot key for this computer to add
settings-security-signed-startup-finish = Finish setting up Secure Boot on the blue screen when you restart
settings-security-signed-startup-retry = The blue screen was missed. It shows again when you restart
settings-security-signed-startup-gave-up = Secure Boot wasn’t set up after a few restarts
settings-security-try-again = Try again

## Security: games with anti-cheat

settings-security-anti-cheat = Games with anti-cheat
settings-security-anti-cheat-ready = Ready for games with anti-cheat
settings-security-anti-cheat-removing = Remove the other keys on the blue screen when you restart
# Epic is the company behind Easy Anti-Cheat; Luft is the operating system
settings-security-anti-cheat-luft-key = Epic still has to add Luft’s key to its list
settings-security-anti-cheat-ready-description = Games can check how this computer started

## Security: setting up Secure Boot for Luft
# Setting up Secure Boot means adding Luft's signing key to the computer on a blue firmware screen (shim's MokManager)
# after a restart, with an eight-digit code. Don't call it a "key" here, so it isn't confused with the recovery key.

settings-secure-boot-not-set-up = Not set up for Luft yet
settings-secure-boot-off = Secure Boot is off
settings-secure-boot-off-description = It can be turned on in your computer’s firmware settings
settings-secure-boot-ready = Set up for Luft
settings-secure-boot-pending-title = Finish setting up Secure Boot
settings-secure-boot-pending-description = Restart, then follow the steps below on the blue screen that appears
settings-secure-boot-missed-description = The blue screen was missed last time. Restart and try again with the same code
settings-secure-boot-none-title = Set up Secure Boot for Luft
settings-secure-boot-next-title = Add Luft’s new Secure Boot key
settings-secure-boot-none-description = It takes one restart and a code you type on a blue screen
settings-secure-boot-gave-up-description = It wasn’t finished after a few restarts. Try again whenever you’re ready
settings-secure-boot-without-key = Until it’s set up, Luft starts without its boot menu, and signing in needs your recovery key.
settings-secure-boot-without-key-unencrypted = Until it’s set up, Luft starts without its boot menu.
settings-secure-boot-steps = On the blue screen
settings-secure-boot-steps-description = The blue screen is always in English. Use the arrow keys and Enter there.
settings-secure-boot-code-hidden = You need the code on the blue screen.
# Button that shows the eight-digit code for the blue screen
settings-secure-boot-show-code = Show code
settings-secure-boot-code-hint = Type all eight digits, without a space.
settings-secure-boot-missed-note = If you miss it, Luft still starts. The code stays the same, so you can try again.
# Shown instead when trusted startup is on
settings-secure-boot-missed-note-trusted = If you miss it, Luft still starts, but signing in may ask for your recovery key once. The code stays the same, so you can try again.

## Security: steps on the blue startup screen
# The blue screen (MokManager) is always in English. Its words are passed in as $screen, $option, $question, $yes,
# $no, $prompt, $error and $ok and shown in bold, so keep each placeable exactly once.

# $screen is the sentence the blue screen shows while it waits for a key press
settings-secure-boot-step-press = When the blue screen says { $screen }, press any key. It waits a minute.
settings-secure-boot-step-choose = Choose { $option }.
settings-secure-boot-step-confirm = At { $question }, choose { $yes }. { $no } is selected first.
# $key is the name of the Enter key
settings-secure-boot-step-password = At { $prompt }, type the code and press { $key }. Nothing shows while you type.
settings-secure-boot-wrong-code = If it says { $error }, choose { $ok } and type the code again.
settings-security-key-steps-remove = Remove the keys when you restart
settings-security-key-steps-remove-description = After you restart, a blue screen asks about removing keys.
# Name of the Enter key on the keyboard
settings-security-key-enter = Enter
# Screen reader label for the code shown in large digits
settings-security-key-code = Code { $code }
settings-security-key-steps-remove-missed = If you miss it, your computer starts as usual and you can try again here.
# Button: close the dialog and restart another time
settings-security-later = Later
settings-security-restart-now = Restart now

## Security: hardware security level
# The level comes from the firmware's Host Security ID (HSI), from 0 up to the highest level this computer supports.

settings-security-hardware = Hardware security
settings-security-hardware-level-0 = Your hardware has few of the protections it could have
settings-security-hardware-level-1 = Your hardware has the basic protections
settings-security-hardware-level-2 = Your hardware has the important protections
settings-security-hardware-level-3 = Your hardware is well protected
settings-security-hardware-level-4 = Your hardware guards itself while it runs
settings-security-hardware-level-5 = Your hardware guards itself and can prove it
# $summary is one of the sentences above
settings-security-hardware-description = { $summary }, level { $level } of { $highest }.
settings-security-hardware-next = For the next level
settings-security-hardware-highest = This is the highest level there is.
# Heading for protections the hardware has but that aren't running
settings-security-hardware-inactive = Not active right now
# Shown above a list of $count protections
settings-security-hardware-fix-maker = { $count ->
    [one] Only the maker of your computer can add this, usually with a firmware update:
   *[other] Only the maker of your computer can add these, usually with a firmware update:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] This can be turned on in your computer’s firmware settings:
   *[other] These can be turned on in your computer’s firmware settings:
}
settings-security-hardware-fix-system = { $count ->
    [one] This depends on how the system is set up:
   *[other] These depend on how the system is set up:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] This isn’t available on this computer:
   *[other] These aren’t available on this computer:
}

## Security: USB protection

settings-usb-mode = USB devices
settings-usb-mode-off = Allow all
settings-usb-mode-while-locked = Hold back while locked
settings-usb-mode-no-drives = No USB drives
settings-usb-mode-known-only = Only known devices
settings-usb-mode-off-description = New devices work right away, even while locked
settings-usb-mode-while-locked-description = Ones plugged in while locked wait until you unlock
settings-usb-mode-no-drives-description = Drives stay out. A device posing as a keyboard still works
settings-usb-mode-known-only-description = New devices need an administrator’s approval
settings-usb-known-only-title = Only allow known devices?
settings-usb-known-only-warning = What’s plugged in now is trusted in the port it’s in. Anything else waits for an administrator’s password, so keep a trusted keyboard where it is.
settings-usb-known-only-confirm = Only known devices
settings-usb-trusted = Known devices
settings-usb-trusted-hint = A device only counts as known in the port it was allowed in.
settings-usb-trusted-count = { $count ->
    [one] One device
   *[other] { $count } devices
}
settings-usb-waiting-count = { $count ->
    [one] One device is waiting
   *[other] { $count } devices are waiting
}
settings-usb-trusted-none = None yet
settings-usb-allow = Allow
settings-usb-allow-device = Allow { $device }
settings-usb-forget = Forget
settings-usb-forget-device = Forget { $device }

## Device encryption

settings-encryption-pending = Policy requirements unmet
settings-encryption = Device encryption
settings-encryption-not-encrypted = Off
settings-encryption-starts-differently = This computer starts differently now

## Device encryption: other drives
# "Disks" is the name of an app

settings-encryption-drives = Other drives
settings-encryption-drives-hint = Encrypt other drives and USB sticks in Disks
# $percent is already formatted, such as "40%"
settings-encryption-drive-encrypting = Encrypting a drive, { $percent } done
settings-encryption-drive-encrypting-paused = Encrypting a drive, paused at { $percent }
settings-encryption-drive-decrypting = Decrypting a drive, { $percent } done
settings-encryption-drive-decrypting-paused = Decrypting a drive, paused at { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } encrypted drive unlocks with this computer
   *[other] { $count } encrypted drives unlock with this computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Passwords and keys
settings-passwords-not-running = Your saved passwords and keys aren’t available right now
settings-passwords-locked = Locked
settings-passwords-contents = { $count ->
    [0] Nothing saved yet
    [one] { $count } password or key
   *[other] { $count } passwords and keys
}
settings-passwords-protected-chip = Protected by your password and the security chip
settings-passwords-protected = Protected by your password
# Button, verb
settings-passwords-unlock = Unlock
# Button, verb
settings-passwords-lock = Lock
settings-passwords-seal-title = Seal with the security chip
settings-passwords-seal-description = Copies of them can’t be opened on another computer
# Button, verb
settings-passwords-seal = Seal
settings-passwords-fingerprint-on = Unlocks with your fingerprint
settings-passwords-fingerprint-on-description = Signing in with it unlocks your passwords too
settings-passwords-fingerprint = Unlock with your fingerprint
# "Users" is the name of another Settings page
settings-passwords-fingerprint-description = Add a fingerprint in Users first
settings-passwords-pin = Ask for a PIN after the fingerprint
settings-passwords-pin-locked = Unlock your passwords and keys to change this
settings-passwords-pin-description = So a fingerprint alone can’t unlock them
settings-passwords-lock-with-screen = Lock with the screen
settings-passwords-apps = App sign-ins and activity
settings-passwords-apps-locked = Unlock your passwords and keys to see them
settings-passwords-apps-description = What apps keep here and when they used it
settings-passwords-apps-allowed = Which apps can use your passwords
# "Apps" is the name of another Settings page
settings-passwords-apps-allowed-hint = Set in Apps

## Passwords and keys: apps with access

settings-passwords-stores = App sign-ins
settings-passwords-stores-count = { $count ->
    [one] { $count } saved sign-in
   *[other] { $count } saved sign-ins
}
# Button, verb
settings-passwords-forget = Forget
# Screen-reader label of the menu button on an app's tile. $app is the app's name.
settings-passwords-forget-for = More for { $app }
settings-passwords-forget-title = Forget what { $app } saved?
settings-passwords-forget-description = { $app } loses the sign-ins it kept here, so you may need to sign in to it again.

## Passwords and keys: recent access
# $app is an app name, $item the name of a saved password or key

settings-passwords-history = Recent access
settings-passwords-history-read = { $app } used “{ $item }”
settings-passwords-history-read-unnamed = { $app } used a saved password
settings-passwords-history-saved = { $app } saved “{ $item }”
settings-passwords-history-saved-unnamed = { $app } saved a password
settings-passwords-history-deleted = { $app } deleted “{ $item }”
settings-passwords-history-deleted-unnamed = { $app } deleted a saved password
settings-passwords-history-denied = { $app } wasn’t allowed to use “{ $item }”
settings-passwords-history-denied-unnamed = { $app } wasn’t allowed to use a saved password
settings-passwords-history-signed = { $app } signed with “{ $item }”
settings-passwords-history-signed-unnamed = { $app } signed with a saved password
settings-passwords-history-clear = Clear history
# Button, verb
settings-passwords-history-clear-button = Clear
settings-passwords-history-clear-title = Clear recent access?
settings-passwords-history-clear-confirm = Your saved passwords and keys stay as they are.

## Passwords and keys: SSH keys
# SSH is a protocol name and stays untranslated.

settings-passwords-ssh = SSH keys
settings-passwords-ssh-unnamed = Unnamed key
settings-passwords-ssh-in-chip = Kept in the security chip
# A key that is saved but not offered to programs until it is loaded again
settings-passwords-ssh-put-away = Put away
# Button: makes a put-away key usable again
settings-passwords-ssh-load = Load
# $when is a relative time, such as "3 days ago"
settings-passwords-ssh-added = Added { $when }
settings-passwords-ssh-confirm = Ask before each use
# Screen-reader label of the menu button on an SSH key's card. $name is the key's name.
settings-passwords-ssh-more = More for { $name }
# Menu item that puts the key's public key on the clipboard
settings-passwords-ssh-copy-public = Copy public key
settings-passwords-ssh-confirm-label = Ask before each use of { $name }
settings-passwords-ssh-add-row = Add a key
settings-passwords-ssh-remove-title = Remove “{ $name }”?
settings-passwords-ssh-remove-chip = It only exists in this computer’s security chip, so it’s gone for good. Servers that only accept this key won’t let you in with it anymore.
settings-passwords-ssh-remove-description = Servers that only accept this key won’t let you in with it anymore. This can’t be undone.
settings-passwords-ssh-add-title = Add an SSH key
settings-passwords-ssh-add-description = A new key is made on this computer. Copy its public key to the servers you want to sign in to.
settings-passwords-ssh-name = Name
settings-passwords-ssh-name-placeholder = For example, work laptop
settings-passwords-ssh-chip = Keep it in the security chip
settings-passwords-ssh-chip-description = It can never be copied off this computer, not even by you
settings-passwords-ssh-chip-unsupported = This computer’s security chip can’t hold SSH keys
settings-passwords-ssh-type = Kind of key
settings-passwords-ssh-type-hybrid = Only servers with OpenSSH 10.6 or newer accept it
settings-passwords-ssh-add = Add key

## Remote login: signing in to this computer from another device over SSH

settings-remote-login = Remote login
    .description = Use this computer’s terminal and files from another device, over SSH.
settings-remote-login-off = Off
settings-remote-login-on-home = On for devices on home networks
settings-remote-login-on-everywhere = On for devices on every network
settings-remote-login-after-start = After this computer starts, sign in on it once before you connect.
settings-remote-login-turn-on-title = Turn on remote login?
settings-remote-login-turn-on-description = Anyone with a key you add can then control this computer from another device, as you. At first only your account can sign in, and only with a key.
settings-remote-login-addresses = Addresses
# Card with the address other devices on the network reach this computer at
settings-remote-login-reachable = Reachable at
settings-remote-login-host-keys = This computer’s keys
settings-remote-login-host-keys-explained = The first time a device connects, SSH shows a fingerprint. It should be one of these. If it isn’t, something is pretending to be this computer, so don’t go on.
settings-remote-login-keys = Keys that can sign in
settings-remote-login-key-unnamed = Key without a name
# Screen-reader label of the menu button on a key card. $name is the key's name.
settings-remote-login-key-more = More for { $name }
# Menu item that puts the key's fingerprint on the clipboard
settings-remote-login-key-copy-fingerprint = Copy fingerprint
# { $kind } is the kind of key, such as Ed25519
settings-remote-login-kind-security-key = { $kind } on a security key
settings-remote-login-key-remove-title = Remove “{ $name }”?
settings-remote-login-key-remove-description = The device with this key can’t sign in anymore. Anyone signed in with it stays connected until they disconnect.
settings-remote-login-key-add = Add a key
settings-remote-login-key-add-title = Add a key
settings-remote-login-key-add-description = Paste the public key of the device that will connect, or choose its .pub file. A device without one can make it with ssh-keygen.
settings-remote-login-key = Public key
settings-remote-login-key-choose = Choose a file…
settings-remote-login-key-add-button = Add key
settings-remote-login-account-label = Let { $account } sign in over SSH
settings-remote-login-safety = Who can connect
settings-remote-login-passwords = Allow passwords
settings-remote-login-passwords-title = Allow signing in with a password?
settings-remote-login-passwords-warning = Anyone who knows or guesses the password of an account above can then sign in from another device. Only allow this for a device that can’t use a key.
settings-remote-login-passwords-allow = Allow passwords
settings-remote-login-public = Also on public networks
settings-remote-login-public-title = Allow connections on public networks?
settings-remote-login-public-warning = Devices on public networks, like in a café, hotel or airport, can then see that this computer takes SSH connections and try to sign in. Only the keys you added get in.
settings-remote-login-public-allow = Allow
settings-remote-login-sessions = Signed in now
# { $address } is the address of the other device, such as 192.168.1.20
settings-remote-login-session = { $account } from { $address }
# { $when } is a time such as "5 minutes ago"
settings-remote-login-session-since = Signed in { $when }
settings-remote-login-disconnect = Disconnect
settings-remote-login-disconnect-title = Disconnect { $account } at { $address }?
settings-remote-login-disconnect-description = Their connection ends right away, along with anything running in it. They can sign in again with their key.

## Screen and input sharing

settings-sharing = Screen and input sharing
settings-sharing-apps = Apps with access
settings-sharing-empty = No app has access. Apps ask the first time they need to.
settings-sharing-can-screen = Can see your screen
settings-sharing-can-control = Can see your screen and use your mouse and keyboard
settings-sharing-can-input = Can use your mouse and keyboard
settings-sharing-can-windows-see = Can see your open windows
settings-sharing-can-windows-use = Can see and control your open windows
settings-sharing-can-windows-record = Can record your windows and show notes over games
settings-sharing-active = Sharing right now
# $when is a relative time, like "2 days ago"
settings-sharing-allowed-since = Allowed { $when }
settings-sharing-unknown-app = An app without a name
settings-tandem = Tandem
settings-tandem-description = Let agents ask to see and control apps.
settings-sharing-can-windows-private = Can use apps on a private display
# Button, verb
settings-sharing-revoke = Stop access
# $app is the app's name
settings-sharing-revoke-title = Stop access for { $app }?
settings-sharing-revoke-description = It has to ask again before it can do this.
settings-sharing-revoke-active = It stops sharing right away, and has to ask again before it can do this.

## Developer tools

settings-developer-tools = Developer tools
settings-developer-tools-description = Opens text consoles and allows testing extensions
settings-developer-tools-title = Turn on developer tools?
settings-developer-tools-warning = Text consoles open on Ctrl+Alt+F3 and the keys next to it, where anyone at the computer can sign in with an account’s password, skipping the login screen. Leave this off unless you build apps for Luft.

## Turning protections off

settings-usb-turn-off-title = Stop holding back USB devices?
settings-usb-turn-off-warning = Anything plugged in while your computer is locked, such as a device that pretends to be a keyboard, then works right away.
settings-usb-turn-off = Stop holding back
settings-security-secure-boot-off-description = Your drive is encrypted, but Secure Boot is off, so nothing checks what starts before Luft. Turn it on in your computer’s firmware settings.

## Privacy and security page

# Title of the dialog with the less used privacy settings
settings-privacy-more = More privacy settings

settings-homes-title = Encrypted accounts
settings-homes-signed-in = Your sign-in password unlocks your files and installed packages.
settings-homes-trusted = If startup changes, you’ll need your recovery key to sign in.
settings-homes-add = Add account
settings-homes-add-open = Add account…
settings-homes-name = Username
settings-homes-handover = Enter your password, then let the new user finish setting up their account.
settings-homes-choose-password = Choose a password for { $user }.
settings-homes-retire = Remove account
settings-homes-retire-open = Remove account…
settings-homes-archive = { $user } will lose access. Their files stay on this computer unless you delete them too.
settings-homes-retire-delete = Remove and delete files
# After the name of someone whose account was removed.
settings-homes-kept = Removed, { $size } of files kept
settings-homes-restore = Restore account
settings-homes-restore-open = Restore account…
settings-homes-restore-help = { $user } gets their account and files back, and signs in with the password they had.
settings-homes-their-password = Password for { $user }
settings-homes-erase = Delete files
settings-homes-erase-open = Delete files…
settings-homes-erase-warning = This deletes the files { $user } left on this computer for good.
settings-homes-reset = Reset password
settings-homes-reset-open = Reset password…
settings-homes-reset-warning = Use { $user }’s recovery key. Their old password may still be needed for saved passwords.
settings-homes-create = Create recovery key
settings-homes-create-open = Create recovery key…
settings-homes-remove = Remove recovery key
settings-homes-remove-open = Remove recovery key…
settings-homes-remove-warning = If you forget your password, you could lose access to your files.
settings-homes-need-key = To require trusted startup, create your recovery key first.
settings-homes-missing = These people need a recovery key before you can require trusted startup. { $users }
settings-homes-request = Ask to create a key
settings-homes-request-help = Each person without a recovery key will get a reminder when they sign in.
settings-homes-requested = Reminders scheduled
settings-homes-password = Your password
settings-homes-replace = Replace recovery key
settings-homes-replace-open = Replace recovery key…
settings-homes-fingerprint = Fingerprint at startup
settings-homes-fingerprint-open = Fingerprint at startup…
settings-homes-fingerprint-help = Allow your current fingerprints to unlock your home after a trusted startup.
settings-homes-allow-fingerprint = Allow
settings-homes-forget-fingerprint = Turn off
settings-homes-reseal = Trust this startup
settings-homes-reseal-open = Trust this startup…
settings-homes-key = Your recovery key
settings-homes-user-key = Recovery key for { $user }
settings-homes-check = Check the 12 words and their order.
settings-homes-backup = Save this key before continuing. It belongs to { $user }.
settings-homes-continue = Continue
settings-homes-enable = Require trusted startup
settings-homes-enable-open = Require trusted startup…
settings-homes-lockout = If the TPM fails or startup changes, your password alone won’t work. Keep your recovery key safe. You can’t undo this in Settings.
