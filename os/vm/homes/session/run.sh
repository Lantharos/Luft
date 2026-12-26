#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${KERNEL:?Set KERNEL to the VM kernel matching the installed modules}"
variant=luft-login-vm
if [[ ${AUTHENTICATOR:-0} == 1 ]]; then
    [[ ${GRAPHICAL:-0} == 0 ]]
    variant=luft-login-key-vm
fi
if [[ ${SMART_CARD:-0} == 1 ]]; then
    [[ ${GRAPHICAL:-0} == 0 && ${AUTHENTICATOR:-0} == 0 && ${TRUSTED:-0} == 0 ]]
    variant=luft-login-card-vm
fi
if [[ ${TRUSTED:-0} == 1 ]]; then
    [[ ${AUTHENTICATOR:-0} == 0 ]]
    variant=luft-login-tpm-vm
fi
if [[ ${MIGRATION_GATE:-0} == 1 ]]; then
    [[ $variant == luft-login-vm && ${INSTALLER:-0} == 0 ]]
    variant=luft-login-gate-vm
fi
work=${LUFT_SESSION_VM:-"${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/$variant"}
mkdir -p "$work"
work=$(realpath "$work")
image=${LUFT_VM_CHECK_IMAGE:-localhost/luft:45}
id=$(podman image inspect --format '{{.Id}}' "$image")
cargo build -p trustd -p pam_luft_sign_in -p packager -p luft-sign-in -p luft-greeter-service
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
root="$scratch/root"
here=os/vm/homes/session
usr="$root/files/usr"
units="$usr/lib/systemd/system"
mkdir -p "$root"/{bin,proc,dev,sys,lib64,target} "$usr"/{bin,libexec,lib64/security,lib/pam.d} "$units/user-runtime-dir@.service.d"
for unit in NetworkManager NetworkManager-wait-online; do
    install -Dm644 security/data/trust/network.conf "$units/$unit.service.d/luft.conf"
done
install -Dm644 security/data/trust/journal.conf "$units/systemd-journal-flush.service.d/luft.conf"
for unit in ldconfig systemd-hwdb-update; do
    install -Dm644 security/data/trust/image-cache.conf "$units/$unit.service.d/luft.conf"
done
install -Dm644 security/data/trust/crashes.conf "$units/crashd.service.d/luft.conf"
install -Dm644 security/data/trust/crashes.conf "$units/crashd.socket.d/luft.conf"
install -Dm644 security/data/trust/systemd/trustd-diagnostics.service "$units/trustd-diagnostics.service"
install -Dm644 security/data/trust/fingerprint.conf "$units/fprintd.service.d/luft.conf"
install -Dm644 security/data/trust/bluetooth.conf "$units/bluetooth.service.d/luft.conf"
install -Dm644 security/data/trust/bolt.conf "$units/bolt.service.d/luft.conf"
install -Dm644 security/data/trust/cups.conf "$units/cups.service.d/luft.conf"
install -Dm644 security/data/trust/cups.conf "$units/cups.socket.d/luft.conf"
install -Dm644 services/organization/data/luft-organization.tmpfiles "$usr/lib/tmpfiles.d/luft-organization.conf"
install -Dm644 security/data/trust/com.lantharos.trust.policy "$usr/share/polkit-1/actions/com.lantharos.trust.policy"
install -m755 "$here/init" "$root/init"
install -m755 os/image/stages/passwords.sh "$usr/libexec/login-passwords"
install -Dm644 security/data/trust/61-trustd-drives.rules "$usr/lib/udev/rules.d/61-trustd-drives.rules"
if [[ ${TRUSTED:-0} == 1 ]]; then
    install -m644 security/data/trust/dracut/trustd-machine.service "$units/"
    test_bin=$(cargo test --locked -p trustd --lib --no-run --message-format=json |
        python3 -c 'import json,sys; binary, = [m["executable"] for m in map(json.loads,sys.stdin) if m.get("executable")]; print(binary)')
    install -s "$test_bin" "$usr/libexec/login-policy"
    install -m755 "$here/trusted" "$usr/libexec/login-trusted"
    install -Dm755 /usr/lib/systemd/systemd-measure "$usr/lib/systemd/systemd-measure"
    install -m755 /usr/bin/tpm2 "$usr/bin/tpm2"
fi
if [[ ${MIGRATION_GATE:-0} == 1 ]]; then
    cargo build -p luft-migration --bin luft-stage
    install -s target/debug/luft-stage "$usr/libexec/"
    install -m644 os/migration/luft-migration{.socket,@.service} "$units/"
    install -Dm644 os/migration/luft-migration.cil "$usr/share/selinux/packages/luft/luft-migration.cil"
fi
gcc -O2 -Wall -Wextra -Werror "$here/passwords.c" -lpam -o "$usr/libexec/login-password-check"
install -m755 "$here/check" "$usr/libexec/login-check"
install -m755 "$here/greeter.py" "$usr/libexec/login-greeter"
install -m755 "$here/logins.py" "$usr/libexec/login-others"
install -m755 "$here/probe" "$usr/libexec/login-probe"
install -m644 "$here/login-check.toml" "$usr/libexec/"
install -Dm644 security/data/sign-in/luft-sign-in.cil "$usr/share/selinux/packages/luft/luft-sign-in.cil"
install -m644 "$here/luft-login-check.service" security/data/trust/systemd/trustd-{password,login,accounts,space,startup-keys,storage,kiosk}* services/packages/data/*.service "$units/"
install -m644 security/data/trust/lock-home.conf "$units/user-runtime-dir@.service.d/luft-home.conf"
install -s target/debug/trustctl "$usr/bin/"
if [[ ${INSTALLER:-0} == 1 || ${TRUSTED:-0} == 1 ]]; then
    cargo build --locked -p appguard -p locksmith -p portguard -p remoted -p luft-organization-service -p luft-kiosk -p shield
    install -s target/debug/{appguard,locksmith,portguard,remoted,luft-organization,luft-kiosk,shield} "$usr/libexec/"
fi
if [[ ${INSTALLER:-0} == 1 ]]; then
    test_bin=$(cargo test --locked -p installer --no-run --message-format=json |
        python3 -c 'import json,sys; binary, = [m["executable"] for m in map(json.loads,sys.stdin) if m.get("executable") and m["target"]["name"] == "installer"]; print(binary)')
    install -s "$test_bin" "$usr/libexec/login-installer"
fi
install -s target/debug/{trustd,packager,luft-sign-in,luft-greeter-service} "$usr/libexec/"
install -s target/debug/libpam_luft_sign_in.so "$usr/lib64/security/pam_luft_sign_in.so"
gcc -O2 -fPIC -shared -DLUFT_AUTHENTICATE='"/usr/libexec/luft-authenticate"' desktop/authenticate/pam_luft_authenticate.c -lpam -o "$usr/lib64/security/pam_luft_authenticate.so"
for service in greetd luft-password; do
    sed 's|@pamdir@|/usr/lib64/security|g' "security/crates/keyring/data/pam/$service" > "$usr/lib/pam.d/$service"
done
if [[ ${GRAPHICAL:-0} == 1 ]]; then
    cc -O2 -Wall -Wextra -Werror os/vm/homes/bootc/handoff.c $(pkg-config --cflags --libs libdrm) -o "$usr/libexec/login-handoff"
    "$here/desktop.sh" "$root/files" "$work/desktop"
    install -m755 "$here/display" "$usr/libexec/login-display"
    for module in virtio_dma_buf virtio_gpu virtio_input qemu_fw_cfg; do
        xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
    done
fi
if [[ ${AUTHENTICATOR:-0} == 1 || ${SMART_CARD:-0} == 1 ]]; then
    guest=security/vm/sign-in/guest
    mkdir -p "$usr/libexec/login-key"
    sed 's/subject.user === "luft"/subject.user === "owner"/' "$guest/49-sign-in-check.rules" > "$usr/libexec/login-key/49-sign-in-check.rules"
fi
if [[ ${AUTHENTICATOR:-0} == 1 ]]; then
    install -m755 "$guest/authenticator.py" "$usr/libexec/login-key/"
    lib=$(python3 -c 'import cryptography, pathlib; print(pathlib.Path(cryptography.__file__).parent.parent)')
    cp -a "$lib/cryptography" "$lib"/_cffi_backend.*.so "$usr/libexec/login-key/"
    xz -dc "$(modinfo -n uhid)" > "$root/uhid.ko"
fi
for tool in bash chroot cp mount grep insmod mkfs.ext4 sfdisk tar mkdir ln switch_root; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in dm_crypt loop erofs overlay; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
(cd "$root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) > "$scratch/initrd"
unset DRIVES SECOND ISO SHARE SERIAL
disk=$id
if [[ ${PLAINTEXT:-0} == 1 ]]; then [[ ${MIGRATION_GATE:-0} == 1 ]]; disk+=-plain; fi
export LUFT_VM="$work" INITRD="$scratch/initrd" DISK="$work/$disk.raw" BIOS=1 HEADLESS=1 NETWORK=0 TPM=0 MEMORY=4096 TIMEOUT="${TIMEOUT:-1200}"
export APPEND="console=ttyS0 panic=1 quiet luft.login-vm composefs.digest=sha256:login-vm selinux=1 enforcing=1 audit=1 systemd.unit=multi-user.target systemd.mask=luft-swap.service systemd.mask=efi.mount systemd.mask=efi.automount systemd.mask=boot.mount systemd.mask=boot.automount systemd.journald.forward_to_console=1 systemd.show_status=0"
if [[ ${TRUSTED:-0} == 1 ]]; then
    export TPM=2 APPEND="$APPEND luft.trusted-vm"
fi
if [[ ! -f "$DISK" ]]; then
    (
        container=$(podman create --network none "$id")
        trap 'podman rm "$container" >/dev/null' EXIT
        podman export -o "$scratch/system.tar" "$container"
    )
    if [[ ${MIGRATION_GATE:-0} == 1 ]]; then truncate -s 38G "$DISK"; else truncate -s 18G "$DISK"; fi
    export DRIVES="$scratch/system.tar:ro" APPEND="$APPEND install"
    if [[ ${INSTALLER:-0} == 1 ]]; then APPEND+=" luft.install-owner"; fi
fi
if [[ ${MIGRATION_GATE:-0} == 1 ]]; then
    APPEND+=" luft.migration-gate"
    if [[ ${PLAINTEXT:-0} == 1 ]]; then APPEND+=" luft.plain"; fi
    if [[ ${GRAPHICAL:-0} != 1 ]]; then
        os/vm/qemu.sh -no-reboot
        grep -aF 'Migration required before sign-in' "$work/serial.log"
        exit
    fi
fi
if [[ ${GRAPHICAL:-0} == 1 ]]; then
    if [[ ${RECOVER:-0} == 1 ]]; then
        [[ ${TRUSTED:-0} == 1 && -z ${DRIVES:-} ]]
        export APPEND="$APPEND luft.recover"
    fi
    export APPEND="$APPEND luft.monument systemd.mask=getty@tty1.service vt.global_cursor_default=0 fbcon=vc:0-5" GPU=venus MEMORY=6144 XRES=1280 YRES=800
    cc -O2 os/vm/guest/readback.c -lvulkan -o "$work/readback"
    for fifo in "$work"/display.{in,out}; do
        [[ -p "$fifo" ]] || mkfifo -m600 "$fifo"
    done
    case ${DUAL:-0} in
        1)
            APPEND+=" video=Virtual-2:1280x800@60e"
            export GPU_OUTPUTS='[{"name":"Primary"},{"name":"Secondary"}]'
            ;;
        1080p)
            export GPU_OUTPUTS='[{"name":"Primary"},{"name":"Secondary","xres":1920,"yres":1080}]'
            ;;
    esac
    os/vm/qemu.sh -no-reboot \
        -fw_cfg "name=opt/luft/scanout,file=$PWD/os/vm/guest/scanout.py" \
        -fw_cfg "name=opt/luft/readback,file=$work/readback" \
        -device virtio-serial -chardev "pipe,id=display,path=$work/display" \
        -device virtserialport,chardev=display,name=luft.display
    grep -aF 'Graphical check finished' "$work/serial.log"
    if [[ -n ${GPU_OUTPUTS:-} ]] && grep -aq 'Measuring .* active displays' "$work/serial.log"; then
        grep -aF 'Measuring 2 active displays' "$work/serial.log"
    fi
    exit
fi
if [[ ${SMART_CARD:-0} == 1 ]]; then
    card="$work/card"
    if [[ ! -f "$card/authentication.pem" ]]; then
        security/vm/sign-in/card.sh "$scratch/card" 12345678
        mv -T "$scratch/card" "$card"
    fi
    base="$APPEND"
    for stage in enroll use; do
        APPEND="$base luft.$stage-card" os/vm/qemu.sh -no-reboot \
            -device "piix3-usb-uhci,id=check" \
            -device "usb-ccid,bus=check.0,port=2,id=reader" \
            -device "ccid-card-emulated,backend=certificates,db=sql:$card,cert1=authentication,cert2=signing,cert3=encryption,id=card,bus=reader.0"
        grep -aF 'Luft sign-in verified' "$work/serial.log" || { tail -36 "$work/serial.log"; exit 1; }
        cp "$work/serial.log" "$work/$stage-card.log"
        unset DRIVES
        base="${base% install}"
    done
    exit
fi
if [[ ${AUTHENTICATOR:-0} == 1 ]]; then
    base="$APPEND"
    APPEND="$base luft.enroll-key"
    os/vm/qemu.sh -no-reboot
    grep -aF 'Security key enrolled' "$work/serial.log" || { tail -35 "$work/serial.log"; exit 1; }
    cp "$work/serial.log" "$work/enroll.log"
    unset DRIVES
    APPEND="${base% install} luft.use-key"
    for mode in pin verify block; do
        APPEND="$APPEND luft.$mode-key" os/vm/qemu.sh -no-reboot
        cp "$work/serial.log" "$work/$mode.log"
        grep -aF 'Luft sign-in verified' "$work/serial.log" || { tail -36 "$work/serial.log"; exit 1; }
    done
    exit
fi
os/vm/qemu.sh -no-reboot
grep -aF 'Luft sign-in verified' "$work/serial.log" || { grep -aE 'login-check|pam_luft|greetd\[|packager\[|luft-keyring-unlock\[' "$work/serial.log" |tail -40; exit 1; }
if [[ ${TRUSTED:-0} == 1 ]]; then
    cp "$work/serial.log" "$work/trusted.log"
    unset DRIVES
    APPEND="${APPEND% luft.install-owner}"
    APPEND="${APPEND% install}"
    APPEND="$APPEND luft.fingerprint" os/vm/qemu.sh -no-reboot
    grep -aF 'Luft sign-in verified' "$work/serial.log" || { tail -36 "$work/serial.log"; exit 1; }
    cp "$work/serial.log" "$work/fingerprint.log"
    APPEND="$APPEND luft.kiosk" os/vm/qemu.sh -no-reboot
    grep -aF 'The kiosk has its home on encrypted storage' "$work/serial.log"
    grep -aF 'Luft sign-in verified' "$work/serial.log" || { tail -36 "$work/serial.log"; exit 1; }
    cp "$work/serial.log" "$work/kiosk.log"
    APPEND+=" luft.recover"
    os/vm/qemu.sh -no-reboot
    grep -aF 'TPM refused the changed startup' "$work/serial.log"
    grep -aF 'Trusted startup accepted personal recovery for password reset' "$work/serial.log"
    grep -aF 'Recovery left the changed startup untrusted' "$work/serial.log"
    grep -aF 'Luft sign-in verified' "$work/serial.log"
fi
