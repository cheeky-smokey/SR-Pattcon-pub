#!/usr/bin/env bash
# 回帰試験をすべて流す (tests/README.md)
#   1. ホスト版のビルド (M5キャリコン・キャリッジシミュレータ・結合プログラム。スケッチ由来の警告 0 件)
#   2. キャリッジシミュレータの単体試験 (g++)
#   3. ビューアの試験・アプリのパターン集のタグと検索の試験 (ヘッドレス Chrome。タグは rev.77)
#   4. 結合試験 (SRパタコン ⇔ M5キャリコン ⇔ キャリッジシミュレータ。M5 は Core2 と Tab5 (HOST_BOARD=tab5)。rev.68。空通しの結果の保持は rev.69。編み直し側は rev.72。
#      空通しの開始側と編み直しの端を選ばない (動かした向きで決まる・ICD の切り替わり遅れ) は rev.74)
# 使い方: bash tests/run_all.sh [--quick]   --quick は結合試験を 2 色の 1 本だけにする
# 必要なもの: g++ (C++17)、Node.js 18 以上 (tests で npm ci 済み)、Google Chrome (環境変数 CHROME で場所を変えられる)
set -uo pipefail
cd "$(dirname "$0")"
QUICK=0; [ "${1:-}" = "--quick" ] && QUICK=1
B=build; mkdir -p "$B"
fail=0; summary=()
run() {   # run 名前 コマンド…
  local name="$1"; shift
  if "$@"; then summary+=("ok  $name"); else summary+=("NG  $name"); fail=1; fi
}
[ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null

echo "== ビルド"
bash host/build.sh || { echo "ビルドに失敗しました"; exit 1; }

echo "== キャリッジシミュレータの単体試験"
cp ../firmware/SRCarriageSim/SRCarriageSim.ino "$B/sketch.inc"
g++ -std=c++17 -Wall -Wextra -Isim_unit -I"$B" -o "$B/sim_test" sim_unit/sim_test.cpp 2> "$B/sim_test_build.txt" \
  && [ ! -s "$B/sim_test_build.txt" ] || { cat "$B/sim_test_build.txt"; }
run "キャリッジシミュレータの単体試験" "$B/sim_test"

echo "== ビューア"
run "ビューア" node viewer/viewer_test.js

echo "== アプリ: パターン集のタグと検索"
run "アプリ: パターン集のタグと検索" node app/library_tags_test.js

echo "== 結合試験"
E=e2e/e2e.js; D=e2e/data
run "結合: 2 色・8 パス"                     node $E --name knit2 --passes 8
if [ $QUICK -eq 0 ]; then
  run "結合: 多色 (1 段 4 パス)・12 パス"      node $E --name multi --pattern $D/pattern_multi.json --passes 12
  run "結合: 縦2倍"                           node $E --name vx --vx --passes 8
  run "結合: 横2倍"                           node $E --name hx --hx --passes 4
  run "結合: 左端から・ポイントカム 4 個 (開始側は選ばず、動かした向きで決まる)" node $E --name left2win --side L --cams "L40 L10 R10 R40" --passes 6
  run "結合: ICD の切り替わり遅れ (dirlag 5) でも空通しが通る (右端から。rev.74)" node $E --name dirlag --dirlag 5 --passes 4
  run "結合: 左端から・dirlag 5 (rev.74)"      node $E --name dirlag-left --side L --dirlag 5 --passes 4
  run "結合: 基準目 (カーソルが区間の外・中央が針の間)" node $E --name ref-mid --cams "L40 L11 R10 R40" --passes 4
  run "結合: 基準目 (カーソルが片方の区間だけ)" node $E --name ref-mixed --cams "L40 L11 R10 R40" --on1 L20 --passes 4
  run "結合: パスの途中でストップ・スタート"    node $E --name stop --stop-at 2 --passes 6
  run "結合: 通信が 2 パス止まっても先読みで編み続ける" node $E --name stall --stall 2 --passes 8
  run "結合: 先行が両方の向き・ポイントカム 4 個 (sellag -1・seladj 1 1)" node $E --name lead-both --sellag -1 --seladj "1 1" --cams "L40 L10 R10 R40" --passes 6
  run "結合: 遅れが右行きだけ (sellag 0 1・seladj 0 -1)" node $E --name lag-right --sellag "0 1" --seladj "0 -1" --passes 6
  run "結合: ずれなし (sellag 0・seladj 0 0 = rev.65 まで)" node $E --name lag0 --sellag 0 --seladj "0 0" --passes 4
  run "結合: ポイントカム L34・R34、カーソルがポイントカムの針 (L34)" node $E --name cam-cursor --cams "L34 R34" --on1 L34 --passes 6
  run "結合: 止まると選針出力を L にする (onsidle 300)" node $E --name onsidle --ons-idle 300 --passes 6
  run "結合: キャリッジを数えずに右端へ移してからまた左へ (リリース)" node $E --name reposition --scenario reposition
  run "結合: カーソル 2 つで不一致"             node $E --name calfail --scenario calfail --on1 "R1 R20"
  run "結合: キャリッジの接続確認と home"       node $E --name car --scenario car
  run "結合: 本体で一時停止・2 段戻して編み直す (シリアル。最後の位置から進む向きで)" node $E --name rewind --scenario rewind --passes 4
  run "結合: 多色・段の途中で一時停止・2 段戻して編み直す" node $E --name rewind-multi --scenario rewind --pattern $D/pattern_multi.json --passes 6
  run "結合: 縦2倍・一時停止・2 段戻して編み直す" node $E --name rewind-vx --scenario rewind --vx --passes 4
  run "結合: 1 段だけ戻す (キャリッジが編み始める端にいる)" node $E --name rewind-odd --scenario rewind --rewind-rows 1 --passes 4
  run "結合: 編み直しの前にキャリッジを数えずに右端へ移す (端は決めず、動かした向きで編み直す。rev.74)" node $E --name rewind-moveR --scenario rewind --rewind-move R --passes 4
  run "結合: 編み直しの前にキャリッジを数えずに左端へ移す (rev.74)" node $E --name rewind-moveL --scenario rewind --rewind-move L --passes 4
  run "結合: 空通しの結果の保持 (ストップでは残す・空通しでやり直す・切断で消す)" node $E --name release --scenario release
  run "結合 (Tab5): 2 色・8 パス"               env HOST_BOARD=tab5 node $E --name t5knit2 --passes 8
  run "結合 (Tab5): 多色 (1 段 4 パス)・12 パス" env HOST_BOARD=tab5 node $E --name t5multi --pattern $D/pattern_multi.json --passes 12
  run "結合 (Tab5): 画面のボタンと段に触れて一時停止・編み直し" env HOST_BOARD=tab5 node $E --name t5rewind --scenario rewind --passes 4
  run "結合 (Tab5): 編み直しの前にキャリッジを数えずに右端へ移す (rev.74)" env HOST_BOARD=tab5 node $E --name t5rewind-moveR --scenario rewind --rewind-move R --passes 4
  run "結合 (Tab5): 空通しの結果の保持 (画面の「切断」でも消す)" env HOST_BOARD=tab5 node $E --name t5release --scenario release
fi

echo
echo "== 結果"
printf '%s\n' "${summary[@]}"
[ $fail -eq 0 ] && echo "すべて合格" || echo "不合格があります (ログは tests/build/)"
exit $fail
