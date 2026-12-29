# luft-sleep

Keeps a sleeping laptop from running its battery flat. Luft can't hibernate (Secure Boot's lockdown rules it out), so instead the computer wakes briefly on a timer while it sleeps on battery, checks the battery, and either goes straight back to sleep or shuts down the usual way, so apps and sessions close as they would from the power menu. Waking well before a check was due, or more than a minute after, counts as someone waking the computer, since some laptops can't be woken by the timer. Computers without a battery sleep normally.

It shuts down when the battery falls to 5%, and otherwise stays asleep, so open windows are kept. Each check is set halfway to 5% at the pace the battery drains while asleep, between 10 minutes and a day away. That pace is measured on battery over at least an hour, kept in `/var/lib/luft-sleep/drain` for the next sleep, and assumed to be 2% an hour until it has been. Plugged in, checks are planned the same way, in case the charger comes out. Going to sleep with the battery already at 5% or below, it checks after 10 minutes.

`luft-sleep suspend` replaces `systemd-sleep suspend` in `systemd-suspend.service` and sleeps in a loop until something other than its own timer wakes the computer. After its own timer wakes the computer it waits 3 seconds before sleeping again, since some laptops' embedded controllers (Lenovo's AMD ones among them) don't wake up again when put back to sleep at once. Everyone's session stays frozen through the checks, so the screen stays dark and no app runs, until `systemd-suspend.service` thaws it as it stops. NVIDIA's driver turns that freezing off, and then sessions run during a check.

| File in `data` | Goes to |
| --- | --- |
| `luft-sleep-power-off.service` | `/usr/lib/systemd/system/` |
| `systemd-suspend-luft.conf` | `/usr/lib/systemd/system/systemd-suspend.service.d/luft-sleep.conf` |

`cargo test` here covers reading batteries and when to check or shut down. `vm/run.sh` sleeps a VM made from `localhost/luft:45`, with this checkout's system services and a stand-in battery: woken by another timer it stays on, without a battery it simply sleeps, and left alone on a low battery it wakes on its own timer after 10 minutes and shuts down through logind. It needs Podman and QEMU with KVM.
