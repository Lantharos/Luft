#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
image="$luft/os/image"
state="${LUFT_IMAGE_STATE:-$image/state}"
cache="${LUFT_IMAGE_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/luft-image}"
registry="${LUFT_PARTS:-localhost/luft-parts}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
signed_parts=(boot nvidia)
retries=(--retry 6 --retry-delay 20s)
signer_issuer=https://token.actions.githubusercontent.com

# shellcheck source=os/versions.env
source "$luft/os/versions.env"
bootc_minimum="1.17.5-1.fc$FEDORA"

# shellcheck source=os/image/throwaway-keys.sh
source "$image/throwaway-keys.sh"

bun_arguments=(--build-arg "BUN_VERSION=$BUN_VERSION" --build-arg "BUN_SHA256=$BUN_SHA256")

usage() {
  cat <<USAGE
Usage: os/image/build.sh [luft] [luft-nvidia] [PODMAN BUILD OPTIONS...]
       os/image/build.sh plan [luft | luft-nvidia]
       os/image/build.sh part NAME... [PODMAN BUILD OPTIONS...]
       os/image/build.sh builder [PODMAN BUILD OPTIONS...]
       os/image/build.sh sabine [PODMAN BUILD OPTIONS...]
       os/image/build.sh stage NAME FOLDER
       os/image/build.sh base
       os/image/build.sh cef
       os/image/build.sh store
       os/image/build.sh upstream

Builds the Luft images with Podman and seals them as localhost/luft:$FEDORA and
localhost/luft:$FEDORA-nvidia, with localhost/luft-system:$FEDORA(-nvidia) as the systems
before sealing (LUFT_IMAGE_NAME names them something other than localhost/luft).
The default system is split into layers by content with chunkah, so a layer
only changes when what's in it does, and the NVIDIA system is that system plus
the driver, so the two images share every layer below it. The kernel only
ships inside the startup image, so it moves out of the systems into
localhost/luft-kernel:$FEDORA, where os/image/seal.sh takes it from.

The image is put together from parts: Kestrel, the boot services, the Twemoji font, the assets (Luft's
cursors and what the FIDO Alliance's Metadata Service says about each model of
security key), the upstream programs (bootc, IBus, xdg-desktop-portal, virglrenderer, libusbmuxd and QEMU
rebuilt with Luft's patches, and Zypak), the cloud drive helper, the web runtime, Helium, the system services, each app, the
schelf.store releases it preinstalls and NVIDIA's driver. Each part is an image named after a hash of everything it's
built from, the Fedora image's digest and the CEF build included, in LUFT_PARTS (default
localhost/luft-parts), so a build only makes the parts that changed. The apps that are missing
are built together, sharing one install of their dependencies and the Rust they have in common.
Each build fetches the Metadata Service's blob from Luft's copy on get.luft.computer once, into
LUFT_IMAGE_CACHE, and makes the assets again when it changed. The Sabine CLI that builds the web
runtime and the apps is kept in LUFT_PARTS too, named after a hash of its tag and Fedora's
release, so a new Fedora image doesn't build it again. The core of NVIDIA's kernel modules, built from
NVIDIA's source with Luft's patches, is kept the same way, named after the driver, the patches and
GCC's version. LUFT_REBUILD=1 makes every part again.
Parts in a registry are signed without a key as they're pushed, as LUFT_PARTS_SIGNER (the
workflow that builds them), and a part that isn't signed by it counts as missing. Compilers keep
their caches in LUFT_IMAGE_CACHE (default ~/.cache/luft-image), shared by every checkout.

plan lists each part with its image and whether it's missing, part builds the
parts named, stage copies the files one part puts into the image to FOLDER, building
the part when it's missing, and base prints the Fedora image the parts are built on (LUFT_BASE, by
digest). cef prints the CEF build the web runtime ships, pinned with its checksum in
os/image/parts/cef.lock, which the CEF workflow moves to the newest one Sabine would install. store
prints the newest schelf.store release that's out, on any channel, of each app in
os/image/parts/store/apps.toml as ID=VERSION=PART (LUFT_STORE, or empty for none);
those apps ship from the store instead of being built into the image. upstream
prints the newest versions Fedora has of the packages Luft rebuilds and of GCC, and RPM Fusion of
NVIDIA's driver, as NAME=VERSION (LUFT_UPSTREAM).

The image says Luft is still early when os/versions.env sets EARLY=1, and that a
stable version is out when LUFT_STABLE_RELEASED=1, which the nightly sets once
there's a v$MAJOR.N tag; both land in /usr/share/luft/release.

Signs with the keys named by LUFT_SECUREBOOT_KEY, LUFT_SECUREBOOT_CERT (PEM)
and, for the TPM policy, LUFT_PCR_KEY_<generation> for each generation in
os/versions.env that the image should unlock a disk for. With
LUFT_SECUREBOOT_NEXT_KEY and LUFT_SECUREBOOT_NEXT_CERT, the boot menu and the
startup image are signed a second time with that key, and the image ships its
certificate for shim to trust as well. Without
any of them it signs with throwaway keys kept in ~/.local/state/luft/throwaway-keys
(LUFT_THROWAWAY_KEYS), shared by every checkout and the VMs, which Secure Boot
only accepts once they're enrolled.
USAGE
}

keys_set() {
  local name
  for name; do
    [[ -n "${!name:-}" ]] || return 1
  done
}

require_keys() {
  keys_set "$@" && return
  if [[ -n "${LUFT_SECUREBOOT_KEY:-}${LUFT_SECUREBOOT_CERT:-}$(pcr_keys)" ]]; then
    echo "Set $*, or none of the LUFT_ keys to sign with throwaway ones." >&2
    exit 1
  fi
  throwaway_keys
  echo "Signing with the throwaway keys in $(dirname "$LUFT_SECUREBOOT_KEY")." >&2
}

signed_by() {
  require_keys LUFT_SECUREBOOT_CERT
  openssl x509 -in "$LUFT_SECUREBOOT_CERT" -noout -fingerprint -sha256 | tr ' ' _
}

also_signed_by() {
  require_keys LUFT_SECUREBOOT_CERT
  [[ -z "${LUFT_SECUREBOOT_NEXT_CERT:-}" ]] ||
    openssl x509 -in "$LUFT_SECUREBOOT_NEXT_CERT" -noout -fingerprint -sha256 | tr ' ' _
}

resolve_fido_metadata() {
  mkdir -p "$cache/fido-metadata"
  curl -fsSL --retry 5 -o "$cache/fido-metadata/blob.jwt" https://get.luft.computer/fido/blob.jwt
  sha256sum "$cache/fido-metadata/blob.jwt" | cut -d' ' -f1
}

resolve_cef() {
  cut -d' ' -f1 "$image/parts/cef.lock"
}

resolve_store() {
  if [[ -n "${LUFT_STORE+set}" ]]; then
    printf '%s' "$LUFT_STORE"
    return
  fi
  podman run "${retries[@]}" --quiet --rm --security-opt label=disable --volume "$image/parts/store:/store:ro" \
    "$BUN_IMAGE" /store/releases.ts resolve "$(sabine_tag)"
}

store_entries() {
  tr ' ' '\n' <<<"$store" | sed '/^$/d'
}

store_replaces() {
  store_entries | awk -F= 'NF == 3 {print $3}'
}

store_versions() {
  store_entries | cut -d= -f1,2 | paste -sd,
}

resolve_base() {
  local base="${LUFT_BASE:-quay.io/fedora/fedora-bootc:$FEDORA}" digest
  if [[ "$base" == *@sha256:* ]]; then
    echo "$base"
    return
  fi
  digest="$(skopeo inspect --retry-times 3 --format '{{.Digest}}' "docker://$base")"
  echo "${base%:*}@$digest"
}

sabine_tag() {
  sed -n 's|^sabine = { git = "https://github.com/Lantharos/Sabine", tag = "\([^"]*\)" }$|\1|p' "$luft/Cargo.toml"
}

is_signed() {
  [[ " ${signed_parts[*]} " == *" $1 "* ]]
}

part_names() {
  local components
  components="$(in_bun /luft/os/image/parts/components/parts.ts /tree /luft names | { grep -vxF -f <(store_replaces) || true; })"
  grep -v '^app-' <<<"$components"
  echo upstream
  echo rclone
  [[ "$1" != luft-nvidia ]] || echo nvidia
  printf '%s\n' runtime helium twemoji vgpu3d
  [[ -z "$store" ]] || echo store
  grep '^app-' <<<"$components"
}

pull_base() {
  podman image exists "$base" || podman pull "${retries[@]}" --quiet "$base" >/dev/null
}

base_version() {
  pull_base
  podman run --rm --network none "$base" rpm -q --qf '%{VERSION}-%{RELEASE}' "$1"
}

resolve_upstream() {
  if [[ -n "${LUFT_UPSTREAM:-}" ]]; then
    echo "$LUFT_UPSTREAM"
    return
  fi
  pull_base
  local name version repo ibus="" portal="" virgl="" usbmuxd="" qemu="" rclone="" gcc="" nvidia="" rpmfusion=()
  for repo in "nonfree-fedora-$FEDORA" "nonfree-fedora-updates-released-$FEDORA"; do
    rpmfusion+=(--repofrompath="$repo,https://mirrors.rpmfusion.org" --setopt="$repo.baseurl="
      --setopt="$repo.metalink=https://mirrors.rpmfusion.org/metalink?repo=$repo&arch=$(uname -m)")
  done
  while IFS='=' read -r name version; do
    case "$name" in
      ibus) ibus="$version" ;;
      xdg-desktop-portal) portal="$version" ;;
      virglrenderer) virgl="$version" ;;
      libusbmuxd) usbmuxd="$version" ;;
      qemu) qemu="$version" ;;
      rclone) rclone="$version" ;;
      gcc) gcc="$version" ;;
      akmod-nvidia) nvidia="${version%-*}" ;;
    esac
  done < <(podman run --rm "$base" dnf repoquery --quiet --latest-limit 1 --arch "$(uname -m)" \
    "${rpmfusion[@]}" --qf '%{NAME}=%{VERSION}-%{RELEASE}\n' \
    ibus xdg-desktop-portal virglrenderer libusbmuxd qemu rclone gcc akmod-nvidia)
  [[ -n "$ibus" && -n "$portal" && -n "$virgl" && -n "$usbmuxd" && -n "$qemu" && -n "$rclone" && -n "$gcc" && -n "$nvidia" ]] || {
    echo "Failed to resolve upstream versions (ibus=$ibus portal=$portal virgl=$virgl usbmuxd=$usbmuxd qemu=$qemu rclone=$rclone gcc=$gcc nvidia=$nvidia)" >&2
    return 1
  }
  echo "IBUS=$ibus PORTAL=$portal VIRGL=$virgl USBMUXD=$usbmuxd QEMU=$qemu RCLONE=$rclone GCC=$gcc NVIDIA=$nvidia"
}

upstream_versions() {
  tr ' ' '\n' <<<"$upstream" | grep -E "^($1)=" | paste -sd ' '
}

resolve_rebuilds() {
  [[ " $* " == *" upstream "* || " $* " == *" rclone "* || " $* " == *" nvidia "* ]] || return 0
  upstream="$(resolve_upstream)"
}

bootc_version() {
  { base_version bootc; echo; echo "$bootc_minimum"; } | sort -V | tail -1
}

app_folder() {
  (cd "$luft" && compgen -G "apps/*/$1")
}

part_target() {
  case "$1" in
    app-*) echo "app APP=${1#app-}" ;;
    upstream) echo "upstream BOOTC=$(bootc_version) $(upstream_versions 'IBUS|PORTAL|VIRGL|USBMUXD|QEMU')" ;;
    rclone) echo "rclone $(upstream_versions RCLONE)" ;;
    runtime) echo "runtime CEF=$cef" ;;
    store) echo "store STORE=$(store_versions)" ;;
    assets) echo "assets MDS=$fido_metadata" ;;
    sabine) echo "sabine BASE=fedora-bootc:$FEDORA" ;;
    boot) echo "$1 SIGNED_BY=$(signed_by)$(also_signed_by)" ;;
    nvidia-core) echo "$1 BASE=fedora-bootc:$FEDORA $(upstream_versions 'GCC|NVIDIA')" ;;
    nvidia) echo "$1 SIGNED_BY=$(signed_by) $(upstream_versions 'GCC|NVIDIA')" ;;
    *) echo "$1" ;;
  esac
}

snapshot_tree() {
  local index
  index="$(mktemp)"
  cp "$(git -C "$luft" rev-parse --path-format=absolute --git-path index)" "$index"
  GIT_INDEX_FILE="$index" git -C "$luft" add --all
  tree="$(GIT_INDEX_FILE="$index" git -C "$luft" write-tree)"
  rm "$index"
  tree_listing="$(mktemp)"
  trap 'rm -f "$tree_listing"' EXIT
  git -C "$luft" ls-tree -r -t -z "$tree" >"$tree_listing"
}

in_bun() {
  podman run "${retries[@]}" --quiet --rm --interactive --network none --security-opt label=disable \
    --volume "$luft:/luft:ro" --volume "$tree_listing:/tree:ro" "$BUN_IMAGE" "$@"
}

part_refs() {
  local name globals=(BASE="$base" SABINE="$(sabine_tag)" BUN_VERSION="$BUN_VERSION" BUN_SHA256="$BUN_SHA256")
  for name in "$@"; do
    echo "$name $(part_target "$name")"
  done | in_bun /luft/os/image/parts/key.ts /luft/os/image/parts/Containerfile /tree /luft "${globals[@]}" |
    while read -r name key; do echo "$name $registry:$name-$key"; done
}

part_sources() {
  local dir="$1" paths
  shift
  mapfile -t paths < <(in_bun /luft/os/image/parts/components/parts.ts /tree /luft sources "$@")
  ((${#paths[@]})) || return 0
  git -C "$luft" archive --format=tar "$tree" -- "${paths[@]}" | tar -x -C "$dir"
}

signed_by_workflow() {
  local attempt
  for attempt in 1 2 3; do
    cosign verify --certificate-identity "${LUFT_PARTS_SIGNER:?}" --certificate-oidc-issuer "$signer_issuer" \
      "$1" >/dev/null 2>&1 && return
    sleep $((attempt * 5))
  done
  return 1
}

signed_digest() {
  local digest
  digest="$(skopeo inspect --retry-times 3 --format '{{.Digest}}' "docker://$1" 2>/dev/null)" || return
  signed_by_workflow "${1%:*}@$digest" || return
  echo "$digest"
}

part_exists() {
  if [[ "$1" == localhost/* ]]; then
    podman image exists "$1"
  else
    signed_digest "$1" >/dev/null
  fi
}

publish_part() {
  local digest
  digest="$(mktemp)"
  podman push "${retries[@]}" --quiet --digestfile "$digest" "$1"
  cosign sign --yes "${1%:*}@$(<"$digest")"
  rm "$digest"
}

pull_part() {
  local ref="$1" digest
  if [[ "$ref" == localhost/* ]]; then
    podman image exists "$ref" || { echo "$ref isn't built yet" >&2; return 1; }
  else
    digest="$(signed_digest "$ref")" || { echo "$ref isn't signed by $LUFT_PARTS_SIGNER" >&2; return 1; }
    ref="${ref%:*}@$digest"
    podman image exists "$ref" || podman pull "${retries[@]}" --quiet "$ref" >/dev/null || return
  fi
  echo "$ref"
}

cache_dirs() {
  mkdir -p "$cache"/{cargo,sccache,bun,sabine} "$@"
}

scratch_dir() {
  local need_kb=$((${1:-2} * 1024 * 1024))
  if [[ -n "${TMPDIR:-}" ]]; then
    echo "$TMPDIR"
  elif (($(df -Pk /tmp | awk 'NR==2 {print $4}') >= need_kb)); then
    echo /tmp
  else
    echo /var/tmp
  fi
}

prepare_shared() {
  local name refs ref argument arguments options=()
  refs="$(part_refs "$1")" || return
  read -r name ref <<<"$refs"
  if [[ -z "${LUFT_REBUILD:-}" ]] && part_exists "$ref"; then
    pull_part "$ref"
    return
  fi
  cache_dirs
  read -ra arguments <<<"$(part_target "$name")"
  for argument in "${arguments[@]:1}"; do
    options+=(--build-arg "$argument")
  done
  podman build "${retries[@]}" --layers --security-opt label=disable --file "$image/parts/Containerfile" --target "$name" \
    --build-context "cache=$cache" --build-arg "SABINE=$(sabine_tag)" "${options[@]}" --build-arg "BASE=$base" \
    "${bun_arguments[@]}" "${podman_options[@]}" --tag "$ref" "$luft" >&2 || return
  [[ "$ref" == localhost/* ]] || publish_part "$ref" >&2 || return
  echo "$ref"
}

build_target() {
  local work="$1" target="$2" ref="$3" sources="$4" core
  shift 4
  if [[ "$target" == runtime || "$target" == app ]]; then
    [[ -n "${sabine:-}" ]] || sabine="$(prepare_shared sabine)" || return
    set -- "$@" --build-context "sabine=container-image://$sabine"
  elif [[ "$target" == nvidia ]]; then
    core="$(prepare_shared nvidia-core)" || return
    set -- "$@" --build-context "nvidia-core=container-image://$core"
  fi
  [[ "$ref" == localhost/* ]] || set -- "$@" --label org.opencontainers.image.source=https://github.com/Lantharos/Luft
  cache_dirs "$cache/work/$work"
  podman build "${retries[@]}" --layers --security-opt label=disable --file "$image/parts/Containerfile" --target "$target" \
    --build-context "cache=$cache" --build-context "work=$cache/work/$work" --build-context "sources=$sources" \
    --build-arg "BASE=$base" --build-arg "SABINE=$(sabine_tag)" "${bun_arguments[@]}" "$@" "${podman_options[@]}" \
    --tag "$ref" "$luft" || return
  [[ "$ref" == localhost/* ]] || publish_part "$ref"
}

build_part() {
  local name="$1" ref="$2" target rest argument sources status=0 options=() arguments=()
  [[ "$name" != app-* ]] || { build_apps "$name=$ref"; return; }
  read -r target rest <<<"$(part_target "$name")"
  read -ra arguments <<<"$rest"
  for argument in "${arguments[@]}"; do
    options+=(--build-arg "$argument")
  done
  if is_signed "$name"; then
    require_keys LUFT_SECUREBOOT_KEY LUFT_SECUREBOOT_CERT
    options+=(--secret "id=secureboot-key,src=$LUFT_SECUREBOOT_KEY" --secret "id=secureboot-cert,src=$LUFT_SECUREBOOT_CERT")
    [[ -z "${LUFT_SECUREBOOT_NEXT_KEY:-}" ]] || options+=(
      --secret "id=secureboot-next-key,src=$LUFT_SECUREBOOT_NEXT_KEY" --secret "id=secureboot-next-cert,src=$LUFT_SECUREBOOT_NEXT_CERT"
    )
  fi
  [[ "$name" != assets ]] || options+=(--build-context "fido-metadata=$cache/fido-metadata")
  sources="$(mktemp -d "$(scratch_dir 2)/luft-sources.XXXXXX")"
  part_sources "$sources" "$name"
  build_target "$name" "$target" "$ref" "$sources" "${options[@]}" || status=$?
  rm -rf "$sources"
  return "$status"
}

build_apps() {
  local entry name sources status=0 names=() apps=()
  for entry; do
    name="${entry%%=*}"
    names+=("$name")
    apps+=("${name#app-}=$(app_folder "${name#app-}")")
  done
  sources="$(mktemp -d "$(scratch_dir 2)/luft-sources.XXXXXX")"
  part_sources "$sources" "${names[@]}"
  for entry; do
    name="${entry%%=*}"
    build_target apps app "${entry#*=}" "$sources" --build-arg "APP=${name#app-}" --build-arg "APPS=${apps[*]}" ||
      { status=$?; break; }
  done
  rm -rf "$sources"
  return "$status"
}

build_parts() {
  local name ref job label running=0 failed=0
  local -a jobs=() apps=() entries
  while read -r name ref; do
    if [[ "$name" == app-* ]]; then apps+=("$name=$ref"); else jobs+=("$name=$ref"); fi
  done
  ((${#apps[@]} == 0)) || jobs+=("${apps[*]}")
  ((${#jobs[@]})) || return 0
  cache_dirs
  podman build "${retries[@]}" --layers --file "$image/parts/Containerfile" --target builder --build-arg "BASE=$base" \
    "${bun_arguments[@]}" "${podman_options[@]}" "$luft"
  ! printf '%s\n' "${jobs[@]}" | grep -qE '(^| )(runtime|app-)' || sabine="$(prepare_shared sabine)"
  for job in "${jobs[@]}"; do
    if ((running >= 3)); then
      wait -n || failed=1
      running=$((running - 1))
    fi
    read -ra entries <<<"$job"
    label="${entries[0]%%=*}"
    [[ "$label" != app-* ]] || label=apps
    build_job "${entries[@]}" 2>&1 | sed -u "s/^/[$label] /" &
    running=$((running + 1))
  done
  while ((running > 0)); do
    wait -n || failed=1
    running=$((running - 1))
  done
  ((failed == 0))
}

build_job() {
  if [[ "$1" == app-* ]]; then
    build_apps "$@"
  else
    build_part "${1%%=*}" "${1#*=}"
  fi
}

extract_part() {
  local name="$1" ref="$2" dir="$state/parts/$1" stamp="$state/part-ids/$1" id container
  ref="$(pull_part "$ref")"
  id="$(podman image inspect --format '{{.Id}}' "$ref")"
  if [[ "$ref" == localhost/* && -d "$dir" && "$(cat "$stamp" 2>/dev/null)" == "$id" ]]; then
    return 0
  fi
  rm -f "$stamp"
  [[ ! -d "$dir" ]] || { chmod -R u+w "$dir"; rm -rf "$dir"; }
  mkdir -p "$dir" "$(dirname "$stamp")"
  container="$(podman create "$id" /part)"
  podman export "$container" | tar -x -p -C "$dir"
  podman rm "$container" >/dev/null
  echo "$id" > "$stamp"
}

part_files() {
  local file="$1" name
  shift
  for name; do
    [[ ! -f "$state/parts/$name/$file" ]] || cat "$state/parts/$name/$file"
  done
}

gather_parts() {
  local parts="$state/parts" name ref i generation key
  local -a names=() refs=()
  while read -r name ref; do
    names+=("$name")
    refs+=("$ref")
  done
  local running=0 failed=0
  for i in "${!names[@]}"; do
    if ((running >= 4)); then
      wait -n || failed=1
      running=$((running - 1))
    fi
    extract_part "${names[$i]}" "${refs[$i]}" &
    running=$((running + 1))
  done
  while ((running > 0)); do
    wait -n || failed=1
    running=$((running - 1))
  done
  ((failed == 0))
  [[ ! -d "$parts/apps" ]] || { chmod -R u+w "$parts/apps"; rm -rf "$parts/apps"; }
  mkdir -p "$parts/apps"
  for name in "${names[@]}"; do
    [[ "$name" != services && "$name" != store && "$name" != app-* ]] || cp -alf "$parts/$name/stage/." "$parts/apps/"
  done
  part_files needed.txt "${names[@]}" | sort -u | { grep -vxF -f <(part_files provided.txt "${names[@]}") || true; } |
    sed 's/$/()(64bit)/' > "$parts/needed.txt"
  rm -rf "$parts/keys"
  mkdir -p "$parts/keys/pcr-keys" "$parts/keys/secure-boot"
  openssl x509 -in "$LUFT_SECUREBOOT_CERT" -outform DER -out "$parts/keys/secure-boot/luft.der"
  [[ -z "${LUFT_SECUREBOOT_NEXT_CERT:-}" ]] ||
    openssl x509 -in "$LUFT_SECUREBOOT_NEXT_CERT" -outform DER -out "$parts/keys/secure-boot/luft-next.der"
  while read -r generation key; do
    openssl pkey -in "$key" -pubout -out "$parts/keys/pcr-keys/$generation.pem"
    echo "$generation" > "$parts/keys/pcr-keys/current"
  done < <(pcr_keys)
}

build_system() {
  local target="$1" tag="$2"
  shift 2
  podman build "${retries[@]}" --layers --no-hosts --no-hostname --security-opt label=disable --target "$target" --file "$image/Containerfile" \
    --build-context "parts=$state/parts" --build-arg "BASE=$base" --build-arg "MAJOR=$MAJOR" --build-arg "CEF=$cef" \
    --build-arg "MIGRATE_HOMES=${LUFT_MIGRATE_HOMES:-0}" \
    --build-arg "STORE=$store" --build-arg "EARLY=${EARLY:-}" --build-arg "STABLE_RELEASED=${LUFT_STABLE_RELEASED:-}" "$@" \
    "${podman_options[@]}" --tag "$tag" "$luft"
}

rechunk() {
  local system="$1" work id
  work="$(mktemp -d "$(scratch_dir 16)/luft-rechunk.XXXXXX")"
  CHUNKAH_CONFIG_STR="$(podman image inspect "$system")" podman run "${retries[@]}" --rm --security-opt label=disable \
    --mount "type=image,source=$system,destination=/chunkah" --volume "$work:/out" --env CHUNKAH_CONFIG_STR \
    "$CHUNKAH_IMAGE" build --rootfs /chunkah --max-layers 128 --prune /sysroot/ --prune /kernel \
    --label ostree.commit- --label ostree.final-diffid- --label rpmostree.inputhash- --output oci:/out/system
  id="$(podman pull --quiet "oci:$work/system")"
  podman tag "$id" "$system"
  podman unshare rm -rf "$work"
}

nvidia_driver() {
  local rpms=("$state/parts/nvidia/rpms"/xorg-x11-drv-nvidia-[0-9]*.rpm) version
  [[ -f "${rpms[0]}" ]] || { echo "The NVIDIA part has no driver package" >&2; return 1; }
  version="${rpms[0]##*/xorg-x11-drv-nvidia-}"
  echo "${version%%-*}"
}

build_images() {
  local variant parts=luft system="$image_name-system:$FEDORA" refs name ref names driver
  [[ " $* " != *" luft-nvidia "* ]] || parts="luft-nvidia"
  require_keys LUFT_SECUREBOOT_KEY LUFT_SECUREBOOT_CERT
  [[ -n "$(pcr_keys)" ]] || { echo "Set LUFT_PCR_KEY_<generation> for a generation in os/versions.env ($PCR_GENERATIONS)." >&2; exit 1; }
  mapfile -t names < <(part_names "$parts")
  resolve_rebuilds "${names[@]}"
  refs="$(part_refs "${names[@]}")"
  while read -r name ref; do
    [[ -z "${LUFT_REBUILD:-}" ]] && part_exists "$ref" || echo "$name $ref"
  done <<<"$refs" | build_parts
  gather_parts <<<"$refs"
  build_system luft-kernel "$image_name-kernel:$FEDORA" --build-arg "SYSTEM=$system"
  build_system luft-split "$system" --build-arg "SYSTEM=$system"
  rechunk "$system"
  local pids=() failed=0 pid
  for variant; do
    case "$variant" in
      luft)
        "$image/seal.sh" "$system" "$image_name:$FEDORA" &
        pids+=($!)
        ;;
      luft-nvidia)
        (
          driver="$(nvidia_driver)"
          build_system luft-nvidia "$system-nvidia" --build-arg "SYSTEM=$(podman image inspect --format '{{.Id}}' "$system")" \
            --build-arg "NVIDIA_DRIVER=$driver"
          "$image/seal.sh" "$system-nvidia" "$image_name:$FEDORA-nvidia"
        ) &
        pids+=($!)
        ;;
    esac
  done
  for pid in "${pids[@]}"; do
    wait "$pid" || failed=1
  done
  ((failed == 0))
}

stage_part() {
  local name ref container
  read -r name ref <<<"$(part_refs "$1")"
  part_exists "$ref" || build_part "$name" "$ref"
  ref="$(pull_part "$ref")"
  mkdir -p "$2"
  container="$(podman create "$ref" /part)"
  podman export "$container" | tar -x -p -C "$2" --strip-components=1 stage
  podman rm "$container" >/dev/null
}

plan() {
  local name ref presence signing names work i
  require_keys LUFT_SECUREBOOT_CERT
  mapfile -t names < <(part_names "${1:-luft-nvidia}")
  work="$(mktemp -d "${TMPDIR:-/tmp}/luft-plan.XXXXXX")"
  local -a pids=() lines=()
  resolve_rebuilds "${names[@]}"
  mapfile -t lines < <(part_refs "${names[@]}")
  for i in "${!lines[@]}"; do
    read -r name ref <<<"${lines[$i]}"
    (
      if [[ -z "${LUFT_REBUILD:-}" ]] && part_exists "$ref"; then presence=present; else presence=missing; fi
      if is_signed "$name"; then signing=signed; else signing=unsigned; fi
      printf '%s\t%s\t%s\t%s\n' "$name" "$ref" "$presence" "$signing" >"$work/$i"
    ) &
    pids+=($!)
  done
  for i in "${pids[@]}"; do wait "$i"; done
  for i in "${!lines[@]}"; do cat "$work/$i"; done
  rm -rf "$work"
}

[[ "${BASH_SOURCE[0]}" == "$0" ]] || return 0

case "${1:-luft}" in
  -h | --help) usage ;;
  base) resolve_base ;;
  cef) resolve_cef ;;
  store) resolve_store ;;
  upstream) base="$(resolve_base)"; resolve_upstream ;;
  plan) base="$(resolve_base)"; cef="$(resolve_cef)"; store="$(resolve_store)"; fido_metadata="$(resolve_fido_metadata)"; snapshot_tree; plan "${@:2}" ;;
  builder)
    shift
    podman_options=("$@")
    base="$(resolve_base)"
    cache_dirs
    podman build "${retries[@]}" --layers --file "$image/parts/Containerfile" --target builder --build-arg "BASE=$base" \
      "${bun_arguments[@]}" "${podman_options[@]}" "$luft"
    ;;
  sabine)
    shift
    podman_options=("$@")
    base="$(resolve_base)"
    snapshot_tree
    prepare_shared sabine
    ;;
  part)
    (($# >= 2)) || { usage >&2; exit 2; }
    shift
    names=()
    while [[ $# -gt 0 && "$1" != -* ]]; do
      names+=("$1")
      shift
    done
    podman_options=("$@")
    base="$(resolve_base)"
    [[ " ${names[*]} " != *" runtime "* ]] || cef="$(resolve_cef)"
    [[ " ${names[*]} " != *" store "* ]] || store="$(resolve_store)"
    [[ " ${names[*]} " != *" assets "* ]] || fido_metadata="$(resolve_fido_metadata)"
    for name in "${names[@]}"; do
      ! is_signed "$name" || require_keys LUFT_SECUREBOOT_KEY LUFT_SECUREBOOT_CERT
    done
    snapshot_tree
    resolve_rebuilds "${names[@]}"
    part_refs "${names[@]}" | build_parts
    ;;
  stage)
    (($# == 3)) || { usage >&2; exit 2; }
    base="$(resolve_base)"
    [[ "$2" != runtime ]] || cef="$(resolve_cef)"
    [[ "$2" != store ]] || store="$(resolve_store)"
    [[ "$2" != assets ]] || fido_metadata="$(resolve_fido_metadata)"
    podman_options=()
    ! is_signed "$2" || require_keys LUFT_SECUREBOOT_KEY LUFT_SECUREBOOT_CERT
    snapshot_tree
    resolve_rebuilds "$2"
    stage_part "$2" "$3"
    ;;
  luft | luft-nvidia)
    base="$(resolve_base)"
    cef="$(resolve_cef)"
    store="$(resolve_store)"
    fido_metadata="$(resolve_fido_metadata)"
    variants=()
    while [[ "${1:-}" == luft || "${1:-}" == luft-nvidia ]]; do
      variants+=("$1")
      shift
    done
    podman_options=("$@")
    snapshot_tree
    build_images "${variants[@]:-luft}"
    ;;
  *) usage >&2; exit 2 ;;
esac
