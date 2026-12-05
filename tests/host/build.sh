#!/usr/bin/env bash
# 結合試験のホスト版をビルドする: M5キャリコン (m5.so)・キャリッジシミュレータ (sim.so)・結合プログラム (host)
#   出力: tests/build/   必要なもの: g++ (C++17)
set -euo pipefail
cd "$(dirname "$0")/../.."
H=tests/host
B=tests/build
mkdir -p "$B"
CXX="${CXX:-g++} -std=gnu++17 -O1 -fPIC -fvisibility=hidden -Wall -Wextra"
# スケッチ (.ino) を C++ としてビルドする。M5 は Arduino IDE と同じく先頭で Arduino.h を読む
# M5 のスケッチは同じフォルダの config.h を読むので、そのフォルダをインクルードパスに入れる (rev.65)
FW=firmware/KnitCtrl_M5
{ echo '#include <Arduino.h>'; cat firmware/KnitCtrl_M5/KnitCtrl_M5.ino; } > "$B/m5_sketch.cpp"
cp firmware/SRCarriageSim/SRCarriageSim.ino "$B/sim_sketch.cpp"
# スケッチ由来 (config.h を含む) の警告は 0 件であること (スタブ由来は数えない)
$CXX -DDEV_ID=0 -DSERIAL_LOG_DEFAULT=true -I$FW -I$H/common -I$H/m5inc -c "$B/m5_sketch.cpp" -o "$B/m5_sketch.o" 2> "$B/m5_build.txt" || { cat "$B/m5_build.txt"; exit 1; }
$CXX -DDEV_ID=0 -I$H/common -I$H/m5inc -c $H/m5inc/m5globals.cpp -o "$B/m5globals.o"
$CXX -DDEV_ID=0 -c $H/common/entry.cpp -o "$B/m5_entry.o"
${CXX%% *} -shared -o "$B/m5.so" "$B/m5_sketch.o" "$B/m5globals.o" "$B/m5_entry.o" -Wl,-Bsymbolic
$CXX -DDEV_ID=1 -I$H/common -I$H/siminc -c "$B/sim_sketch.cpp" -o "$B/sim_sketch.o" 2> "$B/sim_build.txt" || { cat "$B/sim_build.txt"; exit 1; }
$CXX -DDEV_ID=1 -I$H/common -I$H/siminc -c $H/siminc/simglobals.cpp -o "$B/simglobals.o"
$CXX -DDEV_ID=1 -c $H/common/entry.cpp -o "$B/sim_entry.o"
${CXX%% *} -shared -o "$B/sim.so" "$B/sim_sketch.o" "$B/simglobals.o" "$B/sim_entry.o" -Wl,-Bsymbolic
${CXX%% *} -std=gnu++17 -O2 -rdynamic -o "$B/host" $H/host.cpp -ldl
w=$(cat "$B/m5_build.txt" "$B/sim_build.txt" | grep -cE "(_sketch\.cpp|config\.h):[0-9]+:[0-9]+: warning" || true)
echo "ホスト版をビルドしました ($B)。スケッチ由来の警告 $w 件"
[ "$w" -eq 0 ] || { grep -hE "(_sketch\.cpp|config\.h):[0-9]+:[0-9]+: warning" "$B/m5_build.txt" "$B/sim_build.txt"; exit 1; }
