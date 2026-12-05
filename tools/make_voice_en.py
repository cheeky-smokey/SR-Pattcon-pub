# 英語の音声ガイド（voice/en/01〜24.wav）を読み上げソフト Kokoro-82M で作る。
# 文はファームの VOICE_TEXT_EN から読むので、文を変えたらこのスクリプトで作り直す。
#
# 準備:
#   pip install kokoro-onnx soundfile        （ffmpeg も必要）
#   モデル: onnx-community/Kokoro-82M-v1.0-ONNX の onnx/model_quantized.onnx
#          （kokoro-onnx の GitHub の配布 model-files-v1.0 の kokoro-v1.0.int8.onnx でも同じ出力。2026-12-05 に 07・19 で確かめた）
#   声:     同じリポジトリの voices/am_michael.bin（npm の kokoro-js の voices/ にも同じものがある）
# 使い方:
#   python tools/make_voice_en.py --model model_quantized.onnx --voice am_michael.bin
#   （既定の出力先は voice/en。--speed で速さ、--text で文の元のスケッチ、--only 28,29 / 25-29 で作る番号を変えられる）
import argparse, os, re, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 16000                      # ファームが鳴らす形式: 16kHz・16bit・モノラル
LIMIT = 600000                  # ファームの読み込み上限（バイト）
SAY = {"SR-Pattcon": "S R Pattcon"}   # 読み方だけ変える（表示の文は変えない）

ap = argparse.ArgumentParser()
ap.add_argument("--model", required=True)
ap.add_argument("--voice", required=True, help="声の .bin（float32、510×256）")
ap.add_argument("--out", default=os.path.join(ROOT, "voice", "en"))
ap.add_argument("--only", default="", help="作る番号（例 28,29 / 25-29）。省略 = 全部")
ap.add_argument("--text", default=os.path.join(ROOT, "firmware", "KnitCtrl_M5", "KnitCtrl_M5.ino"))
ap.add_argument("--speed", type=float, default=1.0)
a = ap.parse_args()

src = open(a.text, encoding="utf-8").read()
blk = re.search(r"VOICE_TEXT_EN\[V_COUNT\]\s*=\s*\{(.*?)\};", src, re.S).group(1)
texts = re.findall(r'"((?:[^"\\]|\\.)*)"', blk)[1:]    # 先頭の "" は番号 0（使わない）
if len(texts) < 24:                                     # rev.68 で 25〜27、rev.70 で 28・29 を足した (数は決め打ちしない)
    sys.exit(f"VOICE_TEXT_EN の文が 24 個より少ない: {len(texts)}")

style = np.fromfile(a.voice, dtype=np.float32).reshape(-1, 1, 256)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
    npz = os.path.join(td, "voices.npz")          # Kokoro は声の .npz を要るので一時的に作る
    np.savez(npz, voice=style)
    tts = Kokoro(a.model, npz)

os.makedirs(a.out, exist_ok=True)
only = set()
for part in a.only.split(","):
    if "-" in part:
        lo, hi = part.split("-"); only.update(range(int(lo), int(hi) + 1))
    elif part.strip():
        only.add(int(part))
for i, t in enumerate(texts, 1):
    if only and i not in only:
        continue
    s = t
    for k, v in SAY.items():
        s = s.replace(k, v)
    audio, sr = tts.create(s, voice=style, speed=a.speed, lang="en-us")
    # 小さいスピーカーでは低音が出ないので 120 Hz 以下を落とし、16kHz にする
    with tempfile.TemporaryDirectory() as td:
        f1, f2 = os.path.join(td, "a.wav"), os.path.join(td, "b.wav")
        sf.write(f1, audio, sr, subtype="FLOAT")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", f1, "-af", "highpass=f=120:poles=2",
                        "-ar", str(SR), "-ac", "1", "-c:a", "pcm_f32le", f2], check=True)
        x, _ = sf.read(f2, dtype="float32")
    # 前後の無音を日本語の音声にそろえ（前 60 ms・後 75 ms）、ピークを −1 dB にする
    nz = np.nonzero(np.abs(x) > np.abs(x).max() * 10 ** (-40 / 20))[0]
    x = np.concatenate([np.zeros(int(SR * 0.06), np.float32), x[nz[0]:nz[-1] + 1], np.zeros(int(SR * 0.075), np.float32)])
    x *= 10 ** (-1 / 20) / np.abs(x).max()
    p = os.path.join(a.out, f"{i:02d}.wav")
    sf.write(p, x, SR, subtype="PCM_16")
    size = os.path.getsize(p)
    if size >= LIMIT:
        sys.exit(f"{p} が読み込み上限を超えた: {size}")
    print(f"{i:02d}.wav  {len(x) / SR:.1f}秒  {t}")
