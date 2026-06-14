from __future__ import annotations

import math
import os
import struct
import zipfile
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "青铜钱病害图输出_PSD"
SYM_DIR = ROOT / "标准截图"


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("C:/Windows/Fonts/simhei.ttf"),
        Path("C:/Windows/Fonts/msyh.ttc"),
        Path("C:/Windows/Fonts/simsun.ttc"),
    ]
    for p in candidates:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def text_layer(size: tuple[int, int], lines: list[str], xy=(32, 32), fill=(0, 0, 0, 255), size_px=24) -> Image.Image:
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    y = xy[1]
    f = font(size_px)
    for line in lines:
        d.text((xy[0], y), line, font=f, fill=fill)
        y += int(size_px * 1.45)
    return layer


def load_symbol(name: str, target: int) -> Image.Image:
    im = Image.open(SYM_DIR / f"{name}.png").convert("RGBA")
    arr = np.asarray(im)
    rgb = arr[:, :, :3].astype(np.int16)
    alpha0 = arr[:, :, 3]
    lum = (rgb[:, :, 0] * 30 + rgb[:, :, 1] * 59 + rgb[:, :, 2] * 11) // 100
    # The standard screenshots are mostly black symbols on white/transparent background.
    alpha = np.where((lum < 185) & (alpha0 > 10), 255, 0).astype(np.uint8)
    bbox = Image.fromarray(alpha, "L").getbbox()
    if bbox:
        alpha_img = Image.fromarray(alpha, "L").crop(bbox)
    else:
        alpha_img = im.getchannel("A")
    w, h = alpha_img.size
    scale = target / max(w, h)
    nw, nh = max(4, int(w * scale)), max(4, int(h * scale))
    alpha_img = alpha_img.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
    out.putalpha(alpha_img)
    return out


def robust_bbox(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(mask)
    if len(xs) == 0:
        raise RuntimeError("coin mask is empty")
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def detect_coin_bbox(im: Image.Image) -> tuple[int, int, int, int]:
    arr = np.asarray(im.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    sat = arr.max(2) - arr.min(2)
    mask = (sat > 25) & ((((g + b) // 2) - r) > 5) & (b > 60) & (g > 60)
    x0, y0, x1, y1 = robust_bbox(mask)
    margin = 170
    return max(0, x0 - margin), max(0, y0 - margin), min(im.width, x1 + margin), min(im.height, y1 + margin)


def circle_and_hole(crop: Image.Image) -> tuple[tuple[float, float, float], tuple[int, int, int, int]]:
    arr = np.asarray(crop.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    sat = arr.max(2) - arr.min(2)
    coin_seed = (sat > 25) & ((((g + b) // 2) - r) > 5) & (b > 60) & (g > 60)
    x0, y0, x1, y1 = robust_bbox(coin_seed)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    radius = max(x1 - x0, y1 - y0) / 2
    # The square hole is original structure. Estimate it as the largest central background region.
    yy, xx = np.ogrid[:crop.height, :crop.width]
    central = (np.abs(xx - cx) < radius * 0.38) & (np.abs(yy - cy) < radius * 0.38)
    bg_like = central & (~coin_seed)
    ys, xs = np.where(bg_like)
    if len(xs) > 30:
        hx0, hy0, hx1, hy1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    else:
        side = int(radius * 0.28)
        hx0, hy0, hx1, hy1 = int(cx - side / 2), int(cy - side / 2), int(cx + side / 2), int(cy + side / 2)
    pad = 8
    return (cx, cy, radius), (hx0 - pad, hy0 - pad, hx1 + pad, hy1 + pad)


def masks_for(crop: Image.Image, circle, hole_rect, side: str):
    arr = np.asarray(crop.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = arr.max(2), arr.min(2)
    sat = maxc - minc
    cx, cy, rad = circle
    yy, xx = np.ogrid[:crop.height, :crop.width]
    outer = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (rad * 0.98) ** 2
    hx0, hy0, hx1, hy1 = hole_rect
    center_hole = (xx >= hx0) & (xx <= hx1) & (yy >= hy0) & (yy <= hy1)
    coin = outer & (~center_hole)
    greenblue = coin & (sat > 34) & ((((g + b) // 2) - r) > 12) & (g > 85) & (b > 75)
    encrust = coin & (maxc > 118) & (sat < 58) & (g >= r - 8) & (b >= r - 18)
    dark = coin & (maxc < 82) & (sat > 10)
    # Avoid treating the shadowed rim as pitting; keep compact dark marks only by sparse sampling later.
    pitting = dark & (((xx - cx) ** 2 + (yy - cy) ** 2) < (rad * 0.82) ** 2)
    hole = np.zeros_like(coin, dtype=bool)
    if side == "back":
        dark_holes = coin & (maxc < 45) & (sat > 8)
        centers = connected_centers(dark_holes, min_area=5, max_area=3000, limit=20)
        if centers:
            # Pick the most visually obvious dark through-hole outside the original square hole.
            def score(pt):
                x, y = pt
                patch = maxc[max(0, y - 16):min(crop.height, y + 17), max(0, x - 16):min(crop.width, x + 17)]
                return float(patch.mean()) if patch.size else 255.0
            hx, hy = min(centers, key=score)
            hole = ((xx - hx) ** 2 + (yy - hy) ** 2) <= (rad * 0.075) ** 2
    return coin, greenblue, encrust, pitting, hole


def connected_centers(mask: np.ndarray, min_area=20, max_area=4000, limit=45) -> list[tuple[int, int]]:
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    centers: list[tuple[int, int]] = []
    for y in range(0, h, 3):
        for x in range(0, w, 3):
            if not mask[y, x] or seen[y, x]:
                continue
            q = deque([(x, y)])
            seen[y, x] = True
            pts = []
            while q:
                px, py = q.popleft()
                pts.append((px, py))
                for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                    if 0 <= nx < w and 0 <= ny < h and (not seen[ny, nx]) and mask[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            if min_area <= len(pts) <= max_area:
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                centers.append((int(sum(xs) / len(xs)), int(sum(ys) / len(ys))))
    centers.sort(key=lambda p: (p[1], p[0]))
    if len(centers) > limit:
        step = len(centers) / limit
        centers = [centers[int(i * step)] for i in range(limit)]
    return centers


def grid_points(mask: np.ndarray, spacing: int, margin: int = 20) -> list[tuple[int, int]]:
    h, w = mask.shape
    pts = []
    for y in range(margin, h - margin, spacing):
        for x in range(margin, w - margin, spacing):
            y0, y1 = max(0, y - spacing // 3), min(h, y + spacing // 3)
            x0, x1 = max(0, x - spacing // 3), min(w, x + spacing // 3)
            if mask[y0:y1, x0:x1].mean() > 0.18:
                pts.append((x, y))
    return pts


def paste_symbol(layer: Image.Image, sym: Image.Image, center: tuple[int, int]):
    x = int(center[0] - sym.width / 2)
    y = int(center[1] - sym.height / 2)
    layer.alpha_composite(sym, (x, y))


def build_symbol_layers(size, masks, side: str):
    coin, layered, encrust, pitting, hole = masks
    layers = {
        "03_层状堆积": Image.new("RGBA", size, (0, 0, 0, 0)),
        "04_表面硬结物": Image.new("RGBA", size, (0, 0, 0, 0)),
        "05_点腐蚀": Image.new("RGBA", size, (0, 0, 0, 0)),
        "06_孔洞": Image.new("RGBA", size, (0, 0, 0, 0)),
    }
    syms = {
        "03_层状堆积": load_symbol("层状堆积", 36),
        "04_表面硬结物": load_symbol("表面硬结物", 28),
        "05_点腐蚀": load_symbol("点腐蚀", 28),
        "06_孔洞": load_symbol("孔洞", 46),
    }
    for p in grid_points(layered, 58):
        paste_symbol(layers["03_层状堆积"], syms["03_层状堆积"], p)
    for p in grid_points(encrust, 72):
        paste_symbol(layers["04_表面硬结物"], syms["04_表面硬结物"], p)
    pitting_centers = connected_centers(pitting, min_area=10, max_area=1400, limit=28 if side == "front" else 22)
    for p in pitting_centers:
        paste_symbol(layers["05_点腐蚀"], syms["05_点腐蚀"], p)
    if hole.any():
        ys, xs = np.where(hole)
        paste_symbol(layers["06_孔洞"], syms["06_孔洞"], (int(xs.mean()), int(ys.mean())))
    return layers


def outline_layer(size, circle, hole_rect):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy, rad = circle
    d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(0, 0, 0, 220), width=3)
    d.rectangle(hole_rect, outline=(0, 0, 0, 220), width=3)
    return layer


def legend_layer(size):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(23)
    x, y = 28, size[1] - 305
    d.rectangle((x - 14, y - 16, x + 420, y + 230), fill=(255, 255, 255, 220), outline=(0, 0, 0, 180), width=1)
    entries = [("层状堆积", "层状堆积"), ("表面硬结物", "表面硬结物"), ("点腐蚀", "点腐蚀"), ("孔洞", "孔洞")]
    for i, (label, file) in enumerate(entries):
        yy = y + i * 42
        sym = load_symbol(file, 30)
        layer.alpha_composite(sym, (x, yy - 4))
        d.text((x + 54, yy), label, font=f, fill=(0, 0, 0, 255))
    notes = [
        "依据：GB/T 30686—2014《馆藏青铜质和铁质文物病害与图示》",
        "中心方孔为器物原有结构，未作为病害标注",
        "照片判读结果仅基于可见图像信息",
    ]
    tf = font(19)
    yy = y + 178
    for line in notes:
        d.text((x, yy), line, font=tf, fill=(0, 0, 0, 255))
        yy += 25
    return layer


def composite(base: Image.Image, layer_items: list[tuple[str, Image.Image]]) -> Image.Image:
    out = base.convert("RGBA")
    for _, layer in layer_items:
        out.alpha_composite(layer)
    return out.convert("RGB")


def write_psd(path: Path, size: tuple[int, int], layers: list[tuple[str, Image.Image]], composite_rgb: Image.Image):
    width, height = size

    def u32(n): return struct.pack(">I", n)
    def i32(n): return struct.pack(">i", n)
    def u16(n): return struct.pack(">H", n)
    def i16(n): return struct.pack(">h", n)

    records = bytearray()
    channel_data = bytearray()
    for name, im in layers:
        rgba = im.convert("RGBA")
        arr = np.asarray(rgba)
        chs = [arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]]
        lengths = [2 + width * height] * 4
        records += i32(0) + i32(0) + i32(height) + i32(width)
        records += u16(4)
        for cid, ln in zip([0, 1, 2, -1], lengths):
            records += i16(cid) + u32(ln)
        records += b"8BIM" + b"norm" + bytes([255, 0, 8, 0])
        extra = bytearray()
        extra += u32(0) + u32(0)
        fallback = name.encode("ascii", "ignore")[:255] or b"layer"
        pascal = bytes([len(fallback)]) + fallback
        while len(pascal) % 4:
            pascal += b"\0"
        extra += pascal
        unicode_name = struct.pack(">I", len(name)) + name.encode("utf-16be")
        tagged = b"8BIM" + b"luni" + u32(len(unicode_name)) + unicode_name
        if len(unicode_name) % 2:
            tagged += b"\0"
        extra += tagged
        records += u32(len(extra)) + extra
        for ch in chs:
            channel_data += u16(0) + ch.tobytes(order="C")
    layer_info = i16(len(layers)) + records + channel_data
    layer_info_section = u32(len(layer_info)) + layer_info + u32(0)
    comp = np.asarray(composite_rgb.convert("RGB"))
    image_data = u16(0) + comp[:, :, 0].tobytes() + comp[:, :, 1].tobytes() + comp[:, :, 2].tobytes()
    with path.open("wb") as f:
        f.write(b"8BPS" + u16(1) + b"\0" * 6 + u16(3) + u32(height) + u32(width) + u16(8) + u16(3))
        f.write(u32(0))
        f.write(u32(0))
        f.write(u32(len(layer_info_section)) + layer_info_section)
        f.write(image_data)


def make_one(filename: str, label: str, side: str):
    src = ImageOps.exif_transpose(Image.open(ROOT / filename)).convert("RGB")
    bbox = detect_coin_bbox(src)
    crop = src.crop(bbox)
    circle, hole_rect = circle_and_hole(crop)
    size = crop.size
    masks = masks_for(crop, circle, hole_rect, side)
    outline = outline_layer(size, circle, hole_rect)
    sym_layers = build_symbol_layers(size, masks, side)
    legend = legend_layer(size)
    named_layers = [
        ("01_原始照片", crop.convert("RGBA")),
        ("02_器物轮廓", outline),
        ("03_层状堆积", sym_layers["03_层状堆积"]),
        ("04_表面硬结物", sym_layers["04_表面硬结物"]),
        ("05_点腐蚀", sym_layers["05_点腐蚀"]),
        ("06_孔洞", sym_layers["06_孔洞"]),
        ("07_图例与说明", legend),
    ]
    overlay = composite(crop, named_layers[1:])
    overlay.save(OUT / f"铜钱{label}_标准符号叠加图.png")

    bw_base = Image.new("RGBA", size, (248, 248, 246, 255))
    bw_layers = [("02_器物轮廓", outline)] + list(sym_layers.items()) + [("07_图例与说明", legend)]
    bw = composite(bw_base, bw_layers)
    bw.save(OUT / f"铜钱{label}_黑白病害图.png")
    write_psd(OUT / f"铜钱{label}_病害标注分层.psd", size, named_layers, overlay)
    # Save transparent layer fallbacks for inspection and future editing.
    layer_dir = OUT / f"铜钱{label}_分层PNG"
    layer_dir.mkdir(exist_ok=True)
    for name, im in named_layers:
        im.save(layer_dir / f"{name}.png")
    return {
        "label": label,
        "bbox": bbox,
        "size": size,
        "layered_symbols": int(np.asarray(sym_layers["03_层状堆积"].getchannel("A")).max() > 0),
        "encrust_symbols": int(np.asarray(sym_layers["04_表面硬结物"].getchannel("A")).max() > 0),
        "pitting_symbols": int(np.asarray(sym_layers["05_点腐蚀"].getchannel("A")).max() > 0),
        "hole_symbols": int(np.asarray(sym_layers["06_孔洞"].getchannel("A")).max() > 0),
    }


def psd_layer_count(path: Path) -> int:
    data = path.read_bytes()
    off = 26
    color_len = struct.unpack(">I", data[off:off + 4])[0]; off += 4 + color_len
    res_len = struct.unpack(">I", data[off:off + 4])[0]; off += 4 + res_len
    lm_len = struct.unpack(">I", data[off:off + 4])[0]; off += 4
    li_len = struct.unpack(">I", data[off:off + 4])[0]; off += 4
    if lm_len == 0 or li_len == 0:
        return 0
    return abs(struct.unpack(">h", data[off:off + 2])[0])


def main():
    OUT.mkdir(exist_ok=True)
    front = make_one("正面.jpg", "正面", "front")
    back = make_one("背面.jpg", "背面", "back")
    files = [
        "铜钱正面_病害标注分层.psd",
        "铜钱正面_标准符号叠加图.png",
        "铜钱正面_黑白病害图.png",
        "铜钱背面_病害标注分层.psd",
        "铜钱背面_标准符号叠加图.png",
        "铜钱背面_黑白病害图.png",
        "README_病害图说明.md",
    ]
    readme = f"""# 青铜钱病害图说明

## 标准依据

GB/T 30686—2014《馆藏青铜质和铁质文物病害与图示》。

标准适用于博物馆、考古所等文物收藏保管单位收藏的青铜质和铁质文物病害记录与图示。病害类型包括残缺、断裂、裂隙、变形、层状堆积、孔洞、表面硬结物、矿化、点腐蚀、微生物损害。本次按照片可见证据和标准表 1 图示关系进行标注。

## 本次标注病害

- 层状堆积：蓝绿色、青绿色腐蚀产物较集中且呈堆积的区域，使用“层状堆积.png”的斜向平行短线符号。
- 表面硬结物：灰白色、灰绿色覆盖性硬质结壳区域，使用“表面硬结物.png”的菱形符号。
- 点腐蚀：可见暗色小点、黑色点坑，使用“点腐蚀.png”的 V 形符号。
- 孔洞：仅背面右下附近可见小黑穿孔，使用“孔洞.png”的圆圈加点符号。

## 未标注区域和原因

- 中心方孔为铜钱原有结构，不属于腐蚀形成的穿孔，未作为孔洞或残缺标注。
- 背景布料、阴影、拍摄噪点和压缩痕迹未标注。
- 裂隙、残缺、断裂、变形、矿化、微生物损害未见足够明确视觉证据，未强行标注。

## PSD 图层

每个 PSD 含 7 个栅格图层：01_原始照片、02_器物轮廓、03_层状堆积、04_表面硬结物、05_点腐蚀、06_孔洞、07_图例与说明。文字以透明栅格图层绘制，图层命名保留说明。

## 质量检查

- 正面 PSD 图层数：{psd_layer_count(OUT / "铜钱正面_病害标注分层.psd")}
- 背面 PSD 图层数：{psd_layer_count(OUT / "铜钱背面_病害标注分层.psd")}
- 正面裁切范围：{front["bbox"]}，输出尺寸：{front["size"]}
- 背面裁切范围：{back["bbox"]}，输出尺寸：{back["size"]}
- 背面右下小孔已作为孔洞标出；中心方孔仅作为结构轮廓处理。

## 输出清单

""" + "\n".join(f"- {x}" for x in files)
    (OUT / "README_病害图说明.md").write_text(readme, encoding="utf-8")
    zip_path = OUT / "青铜钱病害图输出_PSD.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(OUT / f, arcname=f)
        for layer_dir in [OUT / "铜钱正面_分层PNG", OUT / "铜钱背面_分层PNG"]:
            for p in layer_dir.glob("*.png"):
                z.write(p, arcname=f"{layer_dir.name}/{p.name}")
    for f in files:
        if not (OUT / f).exists():
            raise RuntimeError(f"missing output: {f}")
    print("front", front)
    print("back", back)
    print("front psd layers", psd_layer_count(OUT / "铜钱正面_病害标注分层.psd"))
    print("back psd layers", psd_layer_count(OUT / "铜钱背面_病害标注分层.psd"))
    print("zip", zip_path, zip_path.stat().st_size)


if __name__ == "__main__":
    main()
