# locksmith

Applies the parts of [Luft's policy](https://docs.luft.computer/organizations/policy/) that no service of Luft's own owns. At startup, and whenever a policy folder changes, it:

- compiles the desktop settings the policy decides, such as the screen lock and the wallpaper, into the dconf system database `/etc/dconf/db/luft_policy` with each key locked, and tells running sessions to read it again,
- writes the polkit rules `/run/polkit-1/rules.d/00-luft-policy.rules` for accounts, erasing, the time zone and the language,
- raises the flags in `/run/luft/policy` that `data/72-luft-policy.rules` follows for read-only USB drives, cameras and microphones, and turns Bluetooth off,
- keeps the policy's Wi-Fi networks, connections and certificate authorities in place, sets the time zone and language, and hides apps from Start, search and Open with,
- starts `luft-kiosk` for a kiosk or one-app accounts, the kiosk's nightly reset, and limits the browser to a web kiosk's site,
- publishes the whole policy, without secrets, as JSON in `/run/luft/policy/policy.json` for Kestrel.

`locksmith printers`, run by `locksmith-printers.service` once the network is up, adds the policy's printers. How each part is enforced is in [How policy is enforced](https://docs.luft.computer/developers/system/policy/).

`cargo test` here covers which keys a policy locks, the polkit rules it writes and the Wi-Fi networks it sets up. `vm/run.sh` checks it in a VM with SELinux enforcing.
