# What an organization decides on a computer, in plain words, shown before joining it and in
# Settings under System › About.

organization-managed-lock-on = The screen locks when it turns off
organization-managed-lock-off = The screen doesn’t lock when it turns off
# $duration is how long, such as "5 minutes"
organization-managed-screen-off = The screen turns off after { $duration } without use
organization-managed-screen-stays-on = The screen stays on
organization-managed-lock-after = The screen locks { $duration } after it turns off
organization-managed-lock-at-once = The screen locks as soon as it turns off
organization-managed-updates-daily = Luft looks for updates every day
organization-managed-updates-weekly = Luft looks for updates every week
organization-managed-updates-never = Luft doesn’t look for updates by itself
organization-managed-download-on = Updates download in the background
organization-managed-download-off = Updates don’t download in the background
organization-managed-channel-stable = Luft gets stable versions
organization-managed-channel-nightly = Luft gets nightly versions
organization-managed-system-packages = System packages can’t be added
organization-managed-package-sources = Software sources can’t be added
# $sources lists where apps can come from, such as "Flathub or schelf.store"
organization-managed-app-sources = Apps can only come from { $sources }
organization-managed-no-apps = No apps can be installed
organization-managed-developer-on = Developer tools stays on
organization-managed-developer-off = Developer tools stays off
organization-managed-unreviewed-extensions = Extensions nobody reviewed don’t run
organization-managed-encryption = Luft’s disk has to be encrypted
organization-managed-home-networks = Every network counts as public
organization-managed-public-access = Nothing on this computer can be reached from public networks
organization-managed-open-ports = No ports can be opened for services
organization-managed-accounts = Accounts can’t be added, removed or made administrators
organization-managed-automatic-sign-in = Nobody signs in automatically
organization-managed-remote-login-off = Remote login stays off
organization-managed-remote-login-keys = Remote login only takes keys, not passwords
organization-managed-nearby-no-one = Nobody nearby can send to this computer
organization-managed-nearby-your-devices = Only your own devices can send to this computer
organization-managed-nearby-everyone = Everyone nearby can send to this computer
organization-managed-crash-reports-always = Crash reports are always sent
organization-managed-crash-reports-never = Crash reports are never sent
# $ways lists how people sign in, such as "a security key or a smart card"
organization-managed-sign-in-ways = People sign in with { $ways }
organization-managed-password-stays = Nobody can turn off their password
organization-managed-security-keys = Only security keys the organization chose can be added
organization-managed-key-attestation = Security keys must prove who made them
organization-managed-card-issuers = Only the organization’s smart cards can be added
organization-managed-taken-out-lock = Taking out a smart card locks the computer
organization-managed-taken-out-sign-out = Taking out a smart card signs out
# $ways lists how administrators confirm it's them, such as "a security key or a smart card"
organization-managed-administrators = Administrators confirm it’s them with { $ways }
organization-managed-way-security-key = a security key
organization-managed-way-smart-card = a smart card
organization-managed-way-fingerprint = a fingerprint
organization-managed-way-password = a password
organization-managed-usb-off = USB protection is off
organization-managed-usb-while-locked = USB devices wait while the computer is locked
organization-managed-usb-no-drives = USB drives can’t be used
organization-managed-usb-known-only = Only USB devices someone trusted can be used
organization-managed-usb-read-only = USB drives can be read but not changed
organization-managed-erase-everyone = Anyone at the computer can erase everything
organization-managed-erase-no-one = Nobody can erase everything
organization-managed-camera = Cameras are turned off
organization-managed-microphone = Microphones are turned off
organization-managed-bluetooth = Bluetooth is turned off
organization-managed-screenshots = Screenshots are turned off
organization-managed-recording = Screen recording and sharing are turned off
# $count is how many Wi-Fi networks and other connections the organization set up
organization-managed-networks = { $count ->
    [one] One network is set up for everyone
   *[other] { $count } networks are set up for everyone
}
# $count is how many certificate authorities every program trusts
organization-managed-certificates = { $count ->
    [one] Programs trust one certificate authority of the organization
   *[other] Programs trust { $count } certificate authorities of the organization
}
# $count is how many printers the organization added
organization-managed-printers = { $count ->
    [one] One printer is added for everyone
   *[other] { $count } printers are added for everyone
}
organization-managed-wallpaper = Everyone gets the same wallpaper
# $zone is a time zone, such as "Europe/Tirane"
organization-managed-time-zone = The time zone is { $zone }
# $language is a language, such as "Shqip"
organization-managed-language = Luft speaks { $language }
# $count is how many pages of Settings are hidden
organization-managed-hidden-settings = { $count ->
    [one] One page of Settings is hidden
   *[other] { $count } pages of Settings are hidden
}
# $count is how many apps are hidden
organization-managed-hidden-apps = { $count ->
    [one] One app is hidden
   *[other] { $count } apps are hidden
}
# $count is how many apps nobody but administrators can open
organization-managed-blocked-apps = { $count ->
    [one] One app only opens for administrators
   *[other] { $count } apps only open for administrators
}
# $count is how many apps every account gets
organization-managed-installed-apps = { $count ->
    [one] One app is added for everyone
   *[other] { $count } apps are added for everyone
}
organization-managed-downloaded = Only the apps that come with this computer run
# $account is the name of the account the kiosk signs in to
organization-managed-kiosk-app = { $account } signs in by itself and shows one app full screen
# $account is the name of the account the kiosk signs in to, $site a web address
organization-managed-kiosk-site = { $account } signs in by itself and shows only { $site }
# $duration is how long nobody touched the kiosk, such as "5 minutes"
organization-managed-kiosk-reset-after = The kiosk starts over after { $duration } without use
# $time is a time of day, such as "03:00"
organization-managed-kiosk-reset-at = The kiosk starts over every day at { $time }
# $count is how many accounts can only open the apps the organization chose
organization-managed-one-app = { $count ->
    [one] One account opens only the apps the organization chose
   *[other] { $count } accounts open only the apps the organization chose
}
organization-managed-one-app-documents = Apps on those accounts open and save files only in Documents
organization-managed-one-app-files-off = Apps on those accounts can’t open or save files
organization-managed-trusted-startup = Trusted startup and a personal recovery key are required
organization-managed-recovery-key = Everyone must keep a personal recovery key
