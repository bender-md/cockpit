#!/usr/bin/env bash
# Fabrique l'amorce française de Parakeet avec une voix de synthèse (espeak-ng) : amorce.sh <sortie.wav>
set -euo pipefail
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
espeak-ng -v fr -s 150 -w "$T/voix.wav" "Bonjour, je vais te dicter un message en français, tout simplement."
ffmpeg -nostdin -loglevel error -y -i "$T/voix.wav" -af "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-20" \
  -ac 1 -ar 16000 -c:a pcm_s16le "$T/amorce.wav"
install -m 644 "$T/amorce.wav" "$1"
