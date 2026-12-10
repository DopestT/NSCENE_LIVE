#!/bin/sh
# Generates synthetic, clearly labeled Director Mode test media. No third-party footage or music.
set -eu
out="$(dirname "$0")/../public/director/test"
font="${FONT:-/System/Library/Fonts/Supplemental/Arial Bold.ttf}"
secs=30
mkdir -p "$out"

for spec in vocalist:0x7a1f3d guitarist:0x14506b bassist:0x3d2a73 drummer:0x6b4a0f; do
  id="${spec%%:*}"; color="${spec##*:}"
  label=$(printf '%s' "$id" | tr '[:lower:]' '[:upper:]')
  ffmpeg -v error -y -f lavfi -i "color=c=$color:s=640x360:r=24:d=$secs" -vf "\
drawtext=fontfile='$font':text='TEST MEDIA':fontcolor=white:fontsize=30:x=(w-tw)/2:y=50,\
drawtext=fontfile='$font':text='$label':fontcolor=white:fontsize=76:x=(w-tw)/2:y=120,\
drawtext=fontfile='$font':text='%{pts\:hms}':fontcolor=0xFFDA77:fontsize=44:x=(w-tw)/2:y=240,\
drawbox=x=300:y=305:w=40:h=40:color=white:t=fill:enable='lt(mod(t,0.5),0.1)'" \
    -c:v libx264 -profile:v baseline -pix_fmt yuv420p -g 12 -crf 30 -an -movflags +faststart "$out/$id.mp4"
done

# Master track: a 120 BPM synthetic click and bass tone.
ffmpeg -v error -y -f lavfi -i "aevalsrc='0.5*sin(2*PI*880*t)*lt(mod(t,0.5),0.04)+0.18*sin(2*PI*(110+55*mod(floor(t/2),3))*t)':s=44100:d=$secs" \
  -c:a aac -b:a 96k -movflags +faststart "$out/master.m4a"
