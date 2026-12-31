## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimize
ui-window-maximize = Maximize
ui-window-restore = Restore
# Closes the window
ui-window-close = Close
ui-window-sidebar = Show sidebar

## Text editing context menu

ui-edit-undo = Undo
ui-edit-redo = Redo
ui-edit-cut = Cut
ui-edit-copy = Copy
ui-edit-copy-link = Copy link
ui-edit-paste = Paste
ui-edit-select-all = Select all
# Stops marking the misspelled word that was right-clicked
ui-edit-add-to-dictionary = Add to dictionary
# The Control key, before a shortcut's letter in a menu, as in Ctrl+C
ui-key-ctrl = Ctrl
ui-key-shift = Shift

## Settings rows

# Shown under a setting the person's organization decided, which can't be changed here
ui-row-managed = Managed by your organization

## Form controls

# Shown in a dropdown before anything is chosen
ui-select-placeholder = Choose
# Button that reveals the typed password (screen-reader label)
ui-password-show = Show password
ui-password-hide = Hide password
# Button that empties a search field (screen-reader label)
ui-search-clear = Clear search

## Picking from a long list

ui-picker-search = Search
ui-picker-empty = No matches
# Button that closes a notification bubble (screen-reader label)
ui-toast-dismiss = Dismiss
# Button on a notification bubble that opens the full explanation
ui-toast-details = Details

# Buttons beside a number that lower or raise it (screen-reader labels)
ui-stepper-less = Less
ui-stepper-more = More
# Button under a message that something couldn’t be loaded
ui-retry = Try again
# Opens what the system said about it
ui-details = Details
# Arrows that move a row of pictures
ui-strip-previous = Previous
ui-strip-next = Next

## Media playback controls

ui-media-play = Play
ui-media-pause = Pause
ui-media-mute = Mute
ui-media-unmute = Unmute
# Slider label (screen readers)
ui-media-volume = Volume
# Seek bar label (screen readers): the current playback position
ui-media-position = Position

## Pictures in documents

ui-remote-images-hidden = Pictures from the web are hidden
# Button that loads the hidden pictures
ui-remote-images-show = Show

## Splitting a drive between Windows and Luft

# Slider label (screen readers)
ui-split-space = Space for Luft
# $size is how much space Windows keeps, $used how much of it holds files, both like "120 GB"
ui-split-windows-size = { $size }, { $used } used

## Recovery key

# $key is the recovery key itself, read out by screen readers
ui-recovery-key-label = Recovery key { $key }
ui-recovery-key-save = Save to a file…
# Button, verb
ui-recovery-key-print = Print…
# Button, verb
ui-recovery-key-copy = Copy
# Shown after the key was saved to a file
ui-recovery-key-saved = Saved
ui-recovery-key-printing = Sent to the printer
# Shown after the key was copied to the clipboard
ui-recovery-key-copied = Copied
# Shown after the key was written down and three of its words typed back
ui-recovery-key-checked = Written down
# Dialog titles when keeping the recovery key failed
ui-recovery-key-save-failed = The key couldn’t be saved
ui-recovery-key-print-failed = The key couldn’t be printed
ui-recovery-key-copy-failed = The key couldn’t be copied
# Button, verb: opens a dialog for writing the recovery key down on paper
ui-recovery-key-write = Write it down…
ui-recovery-key-write-title = Write down your recovery key
ui-recovery-key-write-description = Write the 12 words in order, and keep the paper safe, away from this computer.
# Button: the 12 words are on paper, go on to check three of them
ui-recovery-key-written = I’ve written them down
ui-recovery-key-check-title = Check what you wrote
# $first, $second and $third are word numbers from 1 to 12, picked at random
ui-recovery-key-check = Type words { $first }, { $second } and { $third } from your paper. Four letters of each are enough.
# Label of a field for one word of the recovery key; $number is from 1 to 12
ui-recovery-key-word = Word { $number }
# The word typed isn't the one at this place in the recovery key
ui-recovery-key-word-wrong = That isn’t word { $number }

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Right index finger
    .inline = right index finger
ui-finger-left-index = Left index finger
    .inline = left index finger
ui-finger-right-thumb = Right thumb
    .inline = right thumb
ui-finger-left-thumb = Left thumb
    .inline = left thumb
ui-finger-right-middle = Right middle finger
    .inline = right middle finger
ui-finger-left-middle = Left middle finger
    .inline = left middle finger
ui-finger-right-ring = Right ring finger
    .inline = right ring finger
ui-finger-left-ring = Left ring finger
    .inline = left ring finger
ui-finger-right-little = Right little finger
    .inline = right little finger
ui-finger-left-little = Left little finger
    .inline = left little finger

# $finger is the .inline form of a finger name, like "right index finger"
ui-fingerprint-place = Place your { $finger } on the sensor.
# For readers you swipe across instead of touch. $finger is the .inline form of a finger name
ui-fingerprint-swipe = Swipe your { $finger } across the sensor.
ui-fingerprint-stage-passed = Good. Lift your finger, then place it again.
ui-fingerprint-stage-passed-swipe = Good. Swipe again.
ui-fingerprint-retry = That didn’t read well. Try again.
ui-fingerprint-swipe-too-short = Swipe a little slower.
ui-fingerprint-not-centered = Center your finger on the sensor.
ui-fingerprint-remove-and-retry = Lift your finger and try again.
ui-fingerprint-added = Fingerprint added.
ui-fingerprint-full = The reader has no room left for another fingerprint.
ui-fingerprint-disconnected = The fingerprint reader stopped answering. Try again in a moment.
ui-fingerprint-duplicate = The reader already has this finger saved, probably by Windows or another account. Use a different finger.
ui-fingerprint-failed = Couldn’t add this fingerprint. Try again.

## Sizes and times

# A moment ago, used instead of "0 seconds ago"
ui-time-just-now = just now
# A date in a list for yesterday; $time is the time of day, already formatted
ui-time-yesterday = Yesterday, { $time }
# Electrical power. $watts is an already formatted number, like "4.5"
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Cancel
# Closes a dialog
ui-dialog-close = Close
# Goes to the previous step of a dialog
ui-dialog-back = Back
ui-dialog-continue = Continue
ui-dialog-done = Done

## Passphrases

ui-passphrase-field = Passphrase
# Label of the field where the passphrase is typed a second time
ui-passphrase-confirm = Confirm
# Placeholder of the field where the passphrase is typed a second time
ui-passphrase-type-again = Type it again
# Placeholder of the passphrase field. $min is the shortest allowed length
ui-passphrase-length = { $min ->
    [one] At least { $min } character
   *[other] At least { $min } characters
}
ui-passphrase-mismatch = The passphrases don’t match

## Encryption

# Shown while checking whether a disk can be encrypted
ui-encryption-checking = Checking

## Security keys

ui-security-key-add-title = Add a security key
ui-security-key-plug-in = Plug in your security key.
ui-security-key-enter-pin = Enter your security key’s PIN.
ui-security-key-choose-pin = Your key has no PIN yet. Choose one, at least 4 characters.
ui-security-key-ready = Your key checks your fingerprint itself.
ui-security-key-waiting = Getting your key ready
ui-security-key-touch = Touch your security key.
ui-security-key-touch-again = Touch it once more.
ui-security-key-added = Your security key can now sign in and unlock.
ui-security-key-pin-confirm = Confirm PIN
ui-security-key-pin-mismatch = The PINs don’t match
ui-sign-in-add = Add
ui-sign-in-pin = PIN
ui-sign-in-not-authorized = You need to confirm it’s you first
ui-sign-in-no-key = Plug in a security key that supports FIDO2
ui-sign-in-no-card = Insert a smart card with a certificate on it
ui-sign-in-wrong-pin = That PIN didn’t work
ui-sign-in-blocked = The PIN is blocked after too many wrong tries
ui-sign-in-pin-too-simple = This PIN is too simple for your key
ui-sign-in-timed-out = The key wasn’t touched in time
ui-sign-in-already-added = This one is already added
ui-sign-in-key-not-allowed = Your organization doesn’t accept this model of key
ui-sign-in-key-unverified = Your organization couldn’t confirm who made this key
ui-sign-in-key-compromised = This model of key has a known security flaw
ui-sign-in-managed = Your organization doesn’t allow this
ui-sign-in-failed = That didn’t work. Try again.

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Use at least { $count } character
   *[other] Use at least { $count } characters
}
ui-password-strength-weak = Weak. Longer passwords with a mix of words are harder to guess.
ui-password-strength-fair = Fair. Adding a few more characters makes it stronger.
ui-password-strength-strong = Strong

## Color picker

ui-color-hue = Hue
ui-color-lightness = Lightness
