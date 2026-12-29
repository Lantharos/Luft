#!/usr/bin/bash
# shellcheck disable=SC2154

check() {
    require_binaries trustctl cryptsetup || return 1
    return 0
}

depends() {
    echo crypt systemd-pcrextend tpm2-tss
    return 0
}

installkernel() {
    hostonly='' instmods dm_crypt
}

install() {
    inst_multiple trustctl systemd-creds cryptsetup cat mount umount cp blkid btrfs
    inst_rules 61-trustd-drives.rules
    inst_simple "$moddir/trustd-protect.service" "$systemdsystemunitdir/trustd-protect.service"
    mkdir -p "$initdir$systemdsystemunitdir/initrd-root-fs.target.requires"
    ln_r "$systemdsystemunitdir/trustd-protect.service" "$systemdsystemunitdir/initrd-root-fs.target.requires/trustd-protect.service"
    inst_simple "$moddir/trustd-machine.service" "$systemdsystemunitdir/trustd-machine.service"
    $SYSTEMCTL -q --root "$initdir" add-wants initrd.target trustd-machine.service
    inst_simple "$moddir/trustd-unclaimed.service" "$systemdsystemunitdir/trustd-unclaimed.service"
    ln_r "$systemdsystemunitdir/trustd-unclaimed.service" "$systemdsystemunitdir/initrd-root-fs.target.requires/trustd-unclaimed.service"
    inst_multiple "$systemdsystemunitdir/systemd-pcrextend.socket" "$systemdsystemunitdir/systemd-pcrextend@.service" \
        "$systemdutildir/systemd-tpm2-setup" "$systemdsystemunitdir/systemd-tpm2-setup-early.service"
    $SYSTEMCTL -q --root "$initdir" add-wants sockets.target systemd-pcrextend.socket
    $SYSTEMCTL -q --root "$initdir" add-wants sysinit.target systemd-tpm2-setup-early.service
}
