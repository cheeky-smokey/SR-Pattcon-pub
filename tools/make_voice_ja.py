# 日本語の音声ガイド（voice/NN.wav）を VOICEVOX の「青山龍星（ノーマル）」で作る。
# 文はファームの VOICE_TEXT から読むので、文を変えたらこのスクリプトで作り直す。
#
# 準備: VOICEVOX（アプリかエンジン）を起動しておく（既定の http://127.0.0.1:50021）。Python 3 だけで動く（追加のパッケージ不要）。
# 使い方:
#   python tools/make_voice_ja.py --only 28,29        （28・29 だけ作る）
#   python tools/make_voice_ja.py --only 25-29        （25〜29）
#   python tools/make_voice_ja.py                     （全部作り直す）
#   --host で別のエンジン、--speaker で別の声（既定 13 = 青山龍星 ノーマル）、--speed で速さ
# 出力: voice/NN.wav（16kHz・16bit・モノラル。120 Hz 以下を落とし、ピーク −1 dB）。voice/voice_list.txt の行も書き換える。
# 読み: 下の SAY で読み方だけ変える（表示の文は変えない）。生成のたびに VOICEVOX が付けた読み仮名を表示するので確かめる。
# クレジット: 生成した音声を使うときは「VOICEVOX:青山龍星」と記載する。
import argparse, io, json, math, os, re, sys, urllib.parse, urllib.request, wave
from array import array

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 16000                      # ファームが鳴らす形式: 16kHz・16bit・モノラル
LIMIT = 600000                  # ファームの読み込み上限（バイト）
SAY = {"SRパタコン": "エスアールパタコン", "空通し位置": "からどおしの位置", "空通し": "からどおし", "平編み": "ひらあみ"}   # 「空通し位置」は続けて読むと切れ切れになるので「の」を入れる (rev.72)

ap = argparse.ArgumentParser()
ap.add_argument("--host", default="http://127.0.0.1:50021")
ap.add_argument("--speaker", type=int, default=13, help="スタイル ID（13 = 青山龍星 ノーマル）")
ap.add_argument("--speed", type=float, default=1.0)
ap.add_argument("--only", default="", help="作る番号（例 28,29 / 25-29）。省略 = 全部")
ap.add_argument("--text", default=os.path.join(ROOT, "firmware", "KnitCtrl_M5", "KnitCtrl_M5.ino"))
ap.add_argument("--out", default=os.path.join(ROOT, "voice"))
a = ap.parse_args()

src = open(a.text, encoding="utf-8").read()
blk = re.search(r"VOICE_TEXT\[V_COUNT\]\s*=\s*\{(.*?)\};", src, re.S).group(1)
texts = re.findall(r'"((?:[^"\\]|\\.)*)"', blk)[1:]    # 先頭の "" は番号 0（使わない）

def parse_only(s, n):
    if not s:
        return list(range(1, n + 1))
    nums = set()
    for part in s.split(","):
        if "-" in part:
            lo, hi = part.split("-"); nums.update(range(int(lo), int(hi) + 1))
        elif part.strip():
            nums.add(int(part))
    bad = [k for k in nums if not 1 <= k <= n]
    if bad:
        sys.exit(f"番号が範囲外（1〜{n}）: {bad}")
    return sorted(nums)

def post(path, params, body=None):
    url = a.host.rstrip("/") + path + "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else b""
    req = urllib.request.Request(url, data=data, method="POST", headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def highpass(x, fc=120.0, sr=SR):
    # 2 次のバターワース (RBJ の biquad)。小さいスピーカーでは低音が出ないので落とす
    w0 = 2 * math.pi * fc / sr; al = math.sin(w0) / (2 * (1 / math.sqrt(2)))
    b0 = (1 + math.cos(w0)) / 2; b1 = -(1 + math.cos(w0)); b2 = b0
    a0 = 1 + al; a1 = -2 * math.cos(w0); a2 = 1 - al
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    y = [0.0] * len(x); x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y[i] = o
    return y

try:
    urllib.request.urlopen(a.host.rstrip("/") + "/version", timeout=5).read()
except Exception as e:
    sys.exit(f"VOICEVOX に接続できません（{a.host}）: {e}\nVOICEVOX のアプリかエンジンを起動してから流してください。")

os.makedirs(a.out, exist_ok=True)
made = {}
for i in parse_only(a.only, len(texts)):
    t = texts[i - 1]
    s = t
    for k, v in SAY.items():
        s = s.replace(k, v)
    q = json.loads(post("/audio_query", {"text": s, "speaker": a.speaker}))
    q["speedScale"] = a.speed
    q["outputSamplingRate"] = SR
    q["outputStereo"] = False
    wav = post("/synthesis", {"speaker": a.speaker}, q)
    with wave.open(io.BytesIO(wav)) as w:
        if w.getframerate() != SR or w.getnchannels() != 1 or w.getsampwidth() != 2:
            sys.exit(f"{i:02d}: 思っていた形式ではない ({w.getframerate()} Hz, {w.getnchannels()} ch, {w.getsampwidth() * 8} bit)")
        pcm = array("h", w.readframes(w.getnframes()))
    x = highpass([v / 32768.0 for v in pcm])
    peak = max(abs(v) for v in x) or 1.0
    # 前後の無音を 01〜24 にそろえる（前 60 ms・後 75 ms。英語の make_voice_en.py と同じ。−40 dB より小さいところを無音とする）
    th = peak * 10 ** (-40 / 20)
    nz = [k for k, v in enumerate(x) if abs(v) > th]
    x = [0.0] * int(SR * 0.06) + x[nz[0]:nz[-1] + 1] + [0.0] * int(SR * 0.075)
    g = 10 ** (-1 / 20) / peak                              # ピークを −1 dB にそろえる
    out = array("h", (max(-32768, min(32767, int(round(v * g * 32767)))) for v in x))
    p = os.path.join(a.out, f"{i:02d}.wav")
    with wave.open(p, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(out.tobytes())
    size = os.path.getsize(p)
    if size >= LIMIT:
        sys.exit(f"{p} が読み込み上限を超えた: {size}")
    sec = len(out) / SR
    made[i] = (t, sec)
    print(f"{i:02d}.wav  {sec:.1f}秒  {t}\n        読み: {q.get('kana', '')}")

# voice_list.txt の行を書き換える（なければ足す。番号の順に並べる）
lst = os.path.join(a.out, "voice_list.txt")
if os.path.exists(lst) and made:
    lines = open(lst, encoding="utf-8").read().splitlines()
    rows = {int(m.group(1)): k for k, l in enumerate(lines) if (m := re.match(r"(\d\d)\.wav\s", l))}
    for i, (t, sec) in sorted(made.items()):
        row = f"{i:02d}.wav  {t}  ({sec:.1f}秒)"
        if i in rows:
            lines[rows[i]] = row
        else:
            prev = [k for k in rows if k < i]
            at = rows[max(prev)] + 1 if prev else len(lines)
            lines.insert(at, row)
            rows = {int(m.group(1)): k for k, l in enumerate(lines) if (m := re.match(r"(\d\d)\.wav\s", l))}
    open(lst, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"{lst} を書き換えました")
print("クレジット: VOICEVOX:青山龍星")
