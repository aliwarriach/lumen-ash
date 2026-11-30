#!/bin/sh
# Builds the SVGs and renders every PNG plus the preview sheet with headless Chrome.
set -e
cd "$(dirname "$0")"
python3 -I build.py
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { "$C" --headless=new --disable-gpu --hide-scrollbars $3 --window-size=$2 --screenshot="$PWD/$1.png" "file://$PWD/$1.html" >/dev/null 2>&1; }
shot background 1024,1024 ""
shot foreground 1024,1024 "--default-background-color=00000000"
shot mono 1024,1024 "--default-background-color=00000000"
shot full 1024,1024 ""
shot preview 1400,420 ""
echo rendered
