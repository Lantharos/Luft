#!/bin/sh
T=/workspace/driver/toolchain
I=$T/wdk/c/Include/10.0.26100.0
S=$T/sdk/c/Include/10.0.26100.0
exec clang-19 --driver-mode=cl --target=x86_64-pc-windows-msvc -fms-compatibility-version=19.40 /X /Brepro \
  /D_WIN32_WINNT=0x0A00 /DWINVER=0x0A00 /DNTDDI_VERSION=0x0A000010 -Wno-incompatible-function-pointer-types \
  -Wno-microsoft -Wno-unknown-pragmas -Wno-pragma-pack -Wno-ignored-attributes -Wno-nonportable-include-path \
  -imsvc $T/casefix -imsvc $I/km/crt -imsvc $I/km -imsvc $I/shared -imsvc $S/shared -imsvc $S/um "$@"
