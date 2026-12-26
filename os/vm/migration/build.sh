#!/usr/bin/bash
set -euo pipefail
root=$1
mkdir -p "$root"/{proc,sys,dev,run,tmp,state,data,usr/bin,usr/lib64,etc}
ln -s usr/bin "$root/bin"
ln -s usr/lib64 "$root/lib64"
cargo build --release -p luft-migration --bins --example guest
cargo build --profile session -p trustd --bin trustctl
echo ID=luft >"$root/etc/initrd-release"
modules=(dm_crypt fat vfat nls_iso8859_1)
tools=(cp cmp mkfs.fat blkid bash mount umount cryptsetup btrfs mkfs.btrfs sfdisk sha256sum sync dd sleep insmod mkdir grep)
if [[ $2 == firmware ]]; then
    cargo build --release -p sushid
    cp target/release/sushid "$root/bin/"
    cp os/vm/migration/firmware/init "$root/init"
    if [[ -n ${MIGRATED_VM:-} ]]; then
        modules+=(loop)
        tools+=(chown rm rmdir mv chmod setfiles getfattr)
        cp os/vm/migration/firmware/deployment "$root/"
        echo 'owner:x:1000:1000:Owner:/var/home/owner:/bin/bash' >"$root/etc/passwd"
    fi
else
    cp os/vm/migration/{init,cut-activation} "$root/"
    modules+=(loop erofs overlay)
    tools+=(chattr chmod chown chpasswd dmsetup filefrag getcap ln lsattr mkfs.erofs mkfs.ext4 rm setcap tail unix_chkpwd unshare)
    cargo build -p pam_luft_sign_in
    cargo build -p luft-migration --example password-test
    install -s target/debug/examples/password-test "$root/bin/"
    gcc -Wall -Wextra -Werror os/vm/migration/interrupt.c -o "$root/bin/interrupt"
    gcc -Wall -Wextra -Werror os/vm/migration/login.c -lpam -o "$root/bin/login-test"
    cp target/debug/libpam_luft_sign_in.so /usr/lib64/security/pam_{unix,permit,deny}.so "$root/bin/"
    mkdir -p "$root/etc/pam.d" "$root/var/home" "$root/sysroot"
    echo 'root:x:0:0:root:/root:/bin/bash' > "$root/etc/passwd"
    echo 'owner:x:1000:1000:Owner:/var/home/owner:/bin/bash' >> "$root/etc/passwd"
    hash=$(echo owner-password | openssl passwd -6 -stdin)
    echo 'root:!:::::::' > "$root/etc/shadow"
    echo "owner:$hash:20000:0:99999:7:::" >> "$root/etc/shadow"
    cp target/release/luft-stage "$root/bin/"
    hash=$(echo guest-original | openssl passwd -6 -stdin)
    echo "guest:$hash:20000:0:99999:7:::" >> "$root/etc/shadow"
    echo "wheel:x:10:" > "$root/etc/group"
    chmod 600 "$root/etc/shadow"
    chmod 644 "$root/etc/passwd" "$root/etc/group"
    {
        echo 'account requisite /bin/pam_permit.so'
        grep -F 'pam_luft_sign_in.so startup' security/crates/keyring/data/pam/greetd | sed 's|@pamdir@/pam_|/bin/libpam_|;s/success=1/success=ok/'
        echo 'auth requisite /bin/libpam_luft_sign_in.so local'
        grep -F 'pam_luft_sign_in.so storage' security/crates/keyring/data/pam/greetd | sed 's|@pamdir@/pam_|/bin/libpam_|'
    } > "$root/etc/pam.d/greetd"
    printf '%s requisite /bin/libpam_luft_sign_in.so local\n' auth password > "$root/etc/pam.d/luft-password"
    sed 's/pam_permit/pam_deny/' "$root/etc/pam.d/greetd" > "$root/etc/pam.d/denied"
fi
install -s target/session/trustctl "$root/bin/"
cp target/release/luft-migration "$root/bin/"
cp target/release/examples/guest "$root/bin/relocate"
for tool in "${tools[@]}"; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in "${modules[@]}"; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
