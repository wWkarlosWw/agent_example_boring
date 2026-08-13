#!/usr/bin/env bash
# Reinicia el worker de voz.
set -uo pipefail
cd "$(dirname "$0")"
./stop.sh
sleep 2
./start.sh
