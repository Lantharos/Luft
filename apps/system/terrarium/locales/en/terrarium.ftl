## Sidebar

terrarium-new = New machine
terrarium-machines = Machines
terrarium-from-agents = From agents
terrarium-empty = No machines yet

## States

terrarium-state-preparing = Getting ready
terrarium-state-off = Off
terrarium-state-starting = Starting
terrarium-state-running = Running
terrarium-state-paused = Paused
# The machine is saving what's running to the disk before it sleeps.
terrarium-state-saving = Going to sleep
terrarium-state-asleep = Asleep
terrarium-state-stopping = Shutting down
terrarium-state-problem = Something went wrong
# The variable is a percentage, or "none" while it isn't known yet.
terrarium-step-downloading = { $percent ->
    [none] Downloading
   *[other] Downloading, { $percent }%
}
terrarium-step-installing = { $percent ->
    [none] Installing
   *[other] Installing, { $percent }%
}
# Starting the machine once to keep it ready, so later ones start in seconds.
terrarium-step-warming = Almost ready

## Header

terrarium-pause = Pause
terrarium-resume = Resume
terrarium-snapshot = Take a snapshot
terrarium-pop-out = Open in its own window
terrarium-in-own-window = Showing in its own window
terrarium-more = More
terrarium-start = Start
terrarium-wake = Wake
terrarium-sleep = Sleep
terrarium-restart = Restart
# Asks the machine's system to shut down, as its power button would.
terrarium-shut-down = Shut down
# Switches the machine off at once, without asking its system.
terrarium-turn-off = Turn off
# Switches a sleeping machine off after asking, which loses what was running.
terrarium-turn-off-asleep = Turn off…
terrarium-rename = Rename…
terrarium-fork = Duplicate…
terrarium-settings = Settings…
terrarium-delete = Delete…

## Screen

terrarium-screen = Screen
terrarium-wakes-soon = Wakes in about a second
terrarium-release-hint = Press Ctrl+Alt to release the keyboard and pointer

## Below the screen

# How much of the computer's processor time a running machine uses, such as "12%".
terrarium-processor-use = { $percent }%
# The most memory a machine can take, such as "Up to 8 GB".
terrarium-up-to = Up to { $amount }
# Memory set aside for a machine alone, such as "8 GB reserved".
terrarium-reserved = { $amount } reserved
terrarium-up-to-processors = { $count ->
    [one] Up to { $count } processor
   *[other] Up to { $count } processors
}
# How much of the machine's drive is used, such as "18 GB of 64 GB".
terrarium-disk = { $used } of { $size }
terrarium-storage = Disk
# The button that takes a snapshot, under the row of snapshots.
terrarium-snapshot-short = Snapshot
# The button after the newest snapshots that shows every one.
terrarium-snapshots-all = All
terrarium-snapshots-title = Snapshots
terrarium-done = Done
terrarium-restore = Go back to this
terrarium-delete-snapshot = Delete
terrarium-take-over = Take over
# { $user } is the account inside the machine, such as "luft".
terrarium-copy-password = Copy { $user }’s password
terrarium-password-copied = Copied

## Dialogs

terrarium-cancel = Cancel
terrarium-create = Create
terrarium-save = Save
terrarium-name = Name
terrarium-kind = Kind of machine
terrarium-kind-luft = Luft
terrarium-kind-luft-detail = Ready in seconds
terrarium-kind-windows = Windows 11
terrarium-kind-windows-detail = Installs by itself
terrarium-kind-disc = From a disc image
terrarium-kind-disc-detail = Any .iso file
terrarium-version = Version
terrarium-nightly = Nightly
terrarium-stable = Stable
# A Luft image built on this computer.
terrarium-this-build = This build
terrarium-image = Image
terrarium-disc = Disc image
terrarium-choose-disc = Choose…
terrarium-pick-disc = Choose a disc image
terrarium-disc-images = Disc images
terrarium-disc-not-local = Pick a disc image on this computer.
terrarium-memory = Memory
terrarium-processors = Processors
# Shown as a machine's memory limit when it shares the computer's memory like an app.
terrarium-no-limit = No limit
# Shown as a machine's processor limit when it can use all of them.
terrarium-all-processors = All
# Sets the machine's memory aside for it alone before it starts.
terrarium-reserve = Reserve memory
terrarium-fresh = Start fresh every time
terrarium-seamless = Show apps on the desktop
# Windows drawing with the computer's graphics card, for games and 3D apps.
terrarium-graphics = 3D graphics
terrarium-graphics-on = On
terrarium-graphics-title = Turn on 3D graphics?
terrarium-graphics-detail = 3D graphics are still experimental. Windows runs in test mode with Secure Boot off, games with anti-cheat won't start, and a Test Mode mark shows.
terrarium-graphics-action = Turn on
terrarium-rename-title = Rename machine
terrarium-rename-action = Rename
terrarium-fork-title = Copy as a new machine
terrarium-fork-action = Copy
# The suggested name of a copy of a machine.
terrarium-fork-name = { $name } copy
terrarium-settings-title = { $name } settings
terrarium-settings-off = Shut the machine down to change this
terrarium-turn-off-title = Turn off { $name }?
terrarium-turn-off-detail = What was running when it went to sleep is lost.
terrarium-delete-title = Delete { $name }?
terrarium-delete-detail = Its drive and snapshots are deleted too.
terrarium-delete-action = Delete machine
terrarium-restore-title = Go back to { $name }?
terrarium-restore-detail = What { $name } has now is replaced by the snapshot.
terrarium-restore-action = Go back
terrarium-delete-snapshot-title = Delete { $name }?
terrarium-delete-snapshot-detail = The machine stays as it is.
terrarium-delete-snapshot-action = Delete snapshot

## On Adler

terrarium-snapshots-open = Snapshots…
terrarium-power = Power
# Types the machine's password into the machine.
terrarium-type-password = Type password
# Follows the keys Ctrl and Alt, drawn as keys.
terrarium-release = to leave
# The last picture after the snapshots: the machine as it is.
terrarium-now = Now
terrarium-snapshot-name = Snapshot
# How much of the processors or memory a machine is using, such as "12% in use".
terrarium-using = { $amount } in use
# Switches the machine off at once, without asking its system.
terrarium-force-off = Force off
# Makes another machine that starts from a snapshot.
terrarium-snapshot-fork = New machine from this…
