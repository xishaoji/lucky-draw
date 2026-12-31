#!/usr/bin/env bash
cd "$(dirname "$0")"
[ -d node_modules ] || exec bash install.sh
exec npm start
