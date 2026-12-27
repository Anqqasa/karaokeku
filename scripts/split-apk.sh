#!/usr/bin/env bash
# Memecah APK menjadi potongan <72KB untuk deployment Vercel.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -f update-parts/part*
split -b 73728 -d -a 1 KaraokeKu.apk update-parts/part
ls -l update-parts
sha256sum KaraokeKu.apk
