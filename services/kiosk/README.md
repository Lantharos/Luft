# luft-kiosk

Looks after [kiosks and one-app accounts](https://docs.luft.computer/organizations/kiosks/) while the policy has any. It makes the kiosk's account, serves `com.lantharos.Kiosk1` for Kestrel's way out of kiosk and one-app sessions, and starts the kiosk over clean: it ends the kiosk's session, clears its home back to `/etc/skel`, keeping its installed apps, and restarts the login screen, which signs it in again. How it fits with appguard, the greeter and Kestrel is in [How policy is enforced](https://docs.luft.computer/inside/organizations/policy/#kiosks-and-one-app-accounts).

`cargo test` covers clearing a home without following links. `vm/run.sh` checks the kiosk and one-app accounts in a VM with SELinux enforcing.
