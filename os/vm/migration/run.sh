#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${KERNEL:?Set KERNEL to a VM kernel matching the installed modules}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/root"
mkdir -p "$root"/{proc,sys,dev,run,tmp,state,data,usr/bin,usr/lib64,etc}
ln -s usr/bin "$root/bin"
ln -s usr/lib64 "$root/lib64"
cargo build --release -p luft-migration --example guest
cargo build -p trustd --bin trustctl
cargo build -p pam_luft_sign_in
rustc --edition 2024 os/vm/migration/password.rs -o "$root/bin/password-test"
gcc -Wall -Wextra -Werror os/vm/migration/interrupt.c -o "$root/bin/interrupt"
gcc -Wall -Wextra -Werror os/vm/migration/login.c -lpam -o "$root/bin/login-test"
cp target/debug/libpam_luft_sign_in.so /usr/lib64/security/pam_{unix,permit,deny}.so "$root/bin/"
mkdir -p "$root/etc/pam.d" "$root/var/home" "$root/sysroot"
echo ID=luft >"$root/etc/initrd-release"
echo 'root:x:0:0:root:/root:/bin/bash' > "$root/etc/passwd"
echo 'owner:x:1000:1000:Owner:/var/home/owner:/bin/bash' >> "$root/etc/passwd"
hash=$(echo owner-password | openssl passwd -6 -stdin)
echo "owner:$hash:20000:0:99999:7:::" > "$root/etc/shadow"
chmod 600 "$root/etc/shadow"
{
    echo 'auth requisite /bin/pam_unix.so'
    grep -E 'pam_luft_sign_in.so (startup|storage)' security/crates/keyring/data/pam/greetd | sed 's|@pamdir@/pam_|/bin/libpam_|'
    echo 'account required /bin/pam_permit.so'
} > "$root/etc/pam.d/greetd"
echo 'password requisite /bin/pam_unix.so sha512' > "$root/etc/pam.d/change"
sed 's/pam_permit/pam_deny/' "$root/etc/pam.d/greetd" > "$root/etc/pam.d/denied"
cp target/debug/trustctl "$root/bin/"
cp os/vm/migration/init "$root/init"
cp target/release/examples/guest "$root/bin/relocate"
for tool in cmp blkid chpasswd chown ln unix_chkpwd bash mount umount cryptsetup mkfs.erofs btrfs mkfs.btrfs mkfs.ext4 sfdisk sha256sum sync dd sleep insmod mkdir grep; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in dm_crypt loop erofs overlay; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
(cd "$root" && find . -print0 | cpio --quiet -o -0 -H newc) > "$work/initrd"
truncate -s 768M "$work/drive.raw"
unset DRIVES SECOND ISO SHARE SERIAL
export LUFT_VM="$work" INITRD="$work/initrd" DISK="" BIOS=1 HEADLESS=1 NETWORK=0 TPM=0 MEMORY=3072 TIMEOUT=480
sector=${SECTOR_SIZE:-512}
[[ "$sector" == 512 || "$sector" == 4096 ]]
for stage in prepare clear entries backup primary finish rotate import verify; do
    export APPEND="console=ttyS0 panic=1 quiet luft.migration-vm $stage"
    if [[ "$stage" != verify ]]; then APPEND+=" gpt"; fi
    os/vm/qemu.sh -no-reboot -drive "file=$work/drive.raw,format=raw,cache=none,if=none,id=system" \
        -device "virtio-blk-pci,drive=system,logical_block_size=$sector,physical_block_size=$sector"
    case "$stage" in
        prepare) mark="Interrupting migration at halfway" ;;
        clear) mark="Interrupting migration at clearing the front" ;;
        entries) mark="Interrupting migration at backup entries" ;;
        backup) mark="Interrupting migration at backup header" ;;
        primary) mark="Interrupting migration at primary entries" ;;
        finish) mark="Interrupting migration at completed table" ;;
        rotate) mark="Interrupting migration after key change initialization" ;;
        import) mark="Interrupting migration after releasing home data" ;;
        verify) mark="Migration verified" ;;
    esac
    grep -F "$mark" "$work/serial.log" || { tail -80 "$work/serial.log"; exit 1; }
done
