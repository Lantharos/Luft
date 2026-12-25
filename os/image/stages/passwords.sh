#!/usr/bin/bash
set -euo pipefail

authselect create-profile luft --base-on local
for name in system-auth password-auth; do
    profile=/etc/authselect/custom/luft/$name
    for type in auth password; do
        rule="^$type[[:space:]]+sufficient[[:space:]]+pam_unix\\.so"
        [[ $(grep -Ec "$rule" "$profile") == 1 ]]
        sed -Ei "/$rule/i $type [success=done ignore=ignore default=die] pam_luft_sign_in.so local" "$profile"
    done
done
for service in sshd login; do
    rule='^account[[:space:]]+include[[:space:]]+(system|password)-auth$'
    [[ $(grep -Ec "$rule" "/etc/pam.d/$service") == 1 ]]
    sed -Ei "/$rule/i account requisite pam_luft_sign_in.so home" "/etc/pam.d/$service"
done
authselect select custom/luft with-silent-lastlog with-mdns4 with-fingerprint
