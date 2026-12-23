#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
work=${LUFT_VM:-"${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/sign-in-bootc"}
work=$(realpath "$work")
[[ -s "$work/queued-keys" && -f "$work/install.qcow2" ]]
unset SECOND ISO SHARE BIOS KERNEL INITRD DRIVES SERIAL DISK_BUS APPEND
export MEMORY=6144 XRES=1280 YRES=800 TPM=${TPM:-0} TIMEOUT=${TIMEOUT:-900}
if [[ -n ${LUFT_VM_UPDATE_ARCHIVE:-} ]]; then
    [[ -s "$LUFT_VM_UPDATE_ARCHIVE" ]]
    export DRIVES="$LUFT_VM_UPDATE_ARCHIVE:ro" MEMORY=10240
fi
export LUFT_VM="$work" DISK_CACHE=none DISK="$work/install.qcow2" SECURE_BOOT=1 NETWORK=0 HEADLESS=1 GPU=venus
cc -O2 -Wall -Wextra -Werror os/vm/homes/bootc/handoff.c $(pkg-config --cflags --libs libdrm) -o "$work/handoff"
cc -O2 os/vm/guest/readback.c -lvulkan -o "$work/readback"
for fifo in "$work"/display.{in,out}; do
    [[ -p "$fifo" ]] || mkfifo -m600 "$fifo"
done
os/vm/qemu.sh \
    -fw_cfg "name=opt/luft/handoff,file=$work/handoff" \
    -fw_cfg "name=opt/luft/scanout,file=$PWD/os/vm/guest/scanout.py" \
    -fw_cfg "name=opt/luft/readback,file=$work/readback" \
    -fw_cfg "name=opt/luft/verify,file=$PWD/os/vm/homes/bootc/verify" \
    -fw_cfg "name=opt/luft/provision,file=$PWD/os/vm/homes/bootc/trusted" \
    -fw_cfg "name=opt/luft/display,file=$PWD/os/vm/homes/session/display" \
    -device virtio-serial -chardev "pipe,id=display,path=$work/display" \
    -device virtserialport,chardev=display,name=luft.display
