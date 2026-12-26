## Notifications about cloud drives

# Shown as the source of the notifications
notification-source = Cloud
# Button on a notification, which opens the folder or the account in Settings
notification-open = Open
# $account is the account's name in Settings, such as Dropbox
notification-sign-in = Sign in to { $account } again

## Files changed in two places at once

conflict-title = Both versions of { $name } were kept
# $service is the cloud service, such as Dropbox; $copy the name the older version has now
conflict-body = It changed on this computer and in { $service } at the same time. The newer version kept its name, and the other is now “{ $copy }”.
# Names of the older version's file, without the extension. $name is the file's name; $number counts up when there is one already
conflict-copy-device = { $name } (copy from this device)
conflict-copy-device-numbered = { $name } (copy from this device { $number })
# $service is the cloud service, such as Dropbox
conflict-copy-cloud = { $name } (copy from { $service })
conflict-copy-cloud-numbered = { $name } (copy from { $service } { $number })

## Signing in to an online account

signin-missing = Enter the user name and password.
signin-missing-apple = Enter your Apple Account email and password.
signin-wrong = That user name or password isn’t right.
signin-wrong-apple = That Apple Account email or password isn’t right.
signin-password-too-long = That password is too long.
signin-not-an-address = That doesn’t look like a server’s address.
signin-unprotected = That server doesn’t protect the connection, so others could read your password. Use an address that starts with https://.
signin-not-nextcloud = There’s no Nextcloud server at that address.
signin-not-calendars = There’s no calendar server at that address.
# $service is Dropbox or Google
signin-not-set-up = This version of Luft can’t sign in to { $service }.
signin-busy = Another sign-in is still waiting in the browser. Finish or close it first.
signin-too-slow = Signing in took too long. Try again.
signin-stopped = Signing in was stopped.
signin-ended = That sign-in has ended.
signin-failed = Signing in didn’t work. Try again.
signin-code-apple = Enter the code shown on your iPhone, iPad or Mac.
# $phone is a phone number with most digits hidden, as Apple writes it
signin-code-texted = Enter the code sent to { $phone }.
signin-code-wrong = That code didn’t work. Check it, or wait for a new one.
signin-code-expired = That code didn’t work. Try again to get a new one.
signin-unconfirmed-apple = Apple didn’t confirm this computer. Try again.
signin-unknown-apple = Apple asked for something Luft doesn’t know.

# The page the browser shows after signing in
signin-page-done-title = Signed in
signin-page-done = You can close this tab and go back to Settings.
# The page the browser shows when signing in didn't work
signin-page-failed-title = Not signed in
signin-page-failed = Go back to Settings to try again.

## Why an account needs signing in to again

# $service is the cloud service, such as Dropbox
again-service = { $service } needs you to sign in again.
again-missing = The saved sign-in is missing. Sign in again.
again-google-services = Sign in to Google again to allow what this account is now used for.
again-apple = Apple asks you to confirm it’s you about once a month. Sign in again to keep iCloud Drive on this computer.
# "Settings", "iCloud" and "Access iCloud Data on the Web" are what an iPhone in your language calls them
again-apple-protected = Your Apple Account uses Advanced Data Protection. On your iPhone, open Settings, tap your name, then iCloud, and turn on Access iCloud Data on the Web. Then sign in again and approve it on your iPhone.
again-apple-calendars = iCloud calendars need an app-specific password.

## Changing an account

account-gone = That account isn’t here anymore.
account-without-use = An account has to be used for something.
account-without-calendars = That account isn’t used for calendars.
account-keyring = Luft Keyring isn’t answering. Try again.
account-failed = Something went wrong. Try again.

## Cloud drives

# $service is the cloud service, such as Dropbox
drive-offline = { $service } can’t be reached. Check your internet connection.
drive-offline-server = The server can’t be reached. Check your internet connection.
drive-problem = { $service } ran into a problem. Luft keeps trying.
drive-problem-server = The server ran into a problem. Luft keeps trying.
drive-unsynced = Some changes haven’t synced yet. Luft keeps trying.
drive-offline-changes = Connect to the internet first, so changes made on this computer can reach the cloud.
# $account is the account's name in Settings, such as Dropbox
drive-not-uploaded = Files kept on this computer may not have reached { $account } yet.
drive-gone = That isn’t in a cloud drive anymore.
drive-name-unusable = Names with line breaks or other hidden characters can’t be kept on this device.
# $folder is a folder's path, such as /home/ada/Cloud/Dropbox
drive-folder-taken = { $folder } already has files in it, so the drive can’t open there.
drive-without-links = { $service } doesn’t make share links.
drive-without-pages = { $service } has no page for this.

## Google documents

document-not-one = That isn’t a Google document.
document-format = This document can’t be saved in that format.
document-name = That name can’t be used.
