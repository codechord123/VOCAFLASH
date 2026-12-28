"""Pretendard 가변 글꼴에서 앱이 쓰는 글자만 남긴다.

    pip install fonttools brotli
    python3 scripts/build-font.py <PretendardVariable.woff2> public/pretendard-1.woff2

원본은 11,172자에 2MB라 지하철에서 받기에 무겁다. 자주 쓰는 한글 2,350자
(KS X 1001)와 이 저장소의 자료·화면에 나오는 글자만 남긴다. 여기 없는
글자는 기기 글꼴로 보인다. 글꼴을 다시 만들면 파일 이름의 번호를 올린다 —
서비스 워커가 이름으로 새 파일인지 가린다.
"""
import pathlib
import sys

from fontTools import subset

src, out = sys.argv[1], sys.argv[2]
root = pathlib.Path(__file__).resolve().parent.parent

chars = set(map(chr, range(0x20, 0x7F))) | set(map(chr, range(0xA0, 0x180)))
chars |= set("‘’“”…–—·•→←↑↓↔×÷≈≠≤≥✓✗₩€′″")
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        chars.add(bytes([hi, lo]).decode("euc-kr"))
for p in (root / "src").rglob("*"):
    if p.suffix in {".js", ".jsx", ".json", ".css"}:
        chars |= set(p.read_text(encoding="utf-8"))

opts = subset.Options()
opts.flavor = "woff2"
opts.layout_features = ["kern", "calt", "ccmp", "locl", "mark", "mkmk", "tnum", "case"]
opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
font = subset.load_font(src, opts)
s = subset.Subsetter(opts)
s.populate(unicodes=[ord(c) for c in chars])
s.subset(font)
subset.save_font(font, out, opts)
print(len(chars), "글자", pathlib.Path(out).stat().st_size // 1024, "KB")
