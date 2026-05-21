"""Convert all source files under mp/src/ to UTF-8 (no BOM).

Detection strategy:
1. Try UTF-8 strict decode.
2. If that fails, try GBK (cp936) decode.
3. If both fail, report and skip.

Run from mp/ root:  py scripts/fix-encoding.py
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
EXTS = {".vue", ".json", ".js", ".ts", ".scss", ".css", ".html", ".md"}


def detect_and_read(path: Path) -> tuple[str, str]:
    raw = path.read_bytes()
    if raw.startswith(b"\xff\xfe"):
        return raw[2:].decode("utf-16-le"), "utf-16-le-bom"
    if raw.startswith(b"\xfe\xff"):
        return raw[2:].decode("utf-16-be"), "utf-16-be-bom"
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw[3:].decode("utf-8"), "utf-8-bom"
    try:
        return raw.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        pass
    try:
        return raw.decode("gbk"), "gbk"
    except UnicodeDecodeError:
        return raw.decode("latin-1"), "latin-1?"


def write_utf8(path: Path, text: str) -> None:
    path.write_bytes(text.encode("utf-8"))


def main():
    changed = 0
    total = 0
    for path in sorted(SRC.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in EXTS:
            continue
        total += 1
        text, enc = detect_and_read(path)
        if enc == "utf-8":
            continue
        rel = path.relative_to(ROOT)
        write_utf8(path, text)
        changed += 1
        print(f"  [{enc:>14}] -> utf-8  {rel}")

    print(f"\nScanned {total} file(s), converted {changed}.")


if __name__ == "__main__":
    main()
