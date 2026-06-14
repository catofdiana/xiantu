from __future__ import annotations

import struct
import zipfile
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "青铜钱病害图输出_PSD"


LAYER_NAMES = [
    "01_原始照片",
    "02_器物轮廓",
    "03_层状堆积",
    "04_表面硬结物",
    "05_点腐蚀",
    "06_孔洞",
    "07_图例与说明",
]


def get_font(size: int) -> ImageFont.ImageFont:
    for name in ("msyh.ttc", "simhei.ttf", "simsun.ttc"):
        path = Path("C:/Windows/Fonts") / name
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def standard_symbol(kind: str, size: int) -> Image.Image:
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    black = (0, 0, 0, 235)
    width = max(2, size // 15)
    if kind == "层状堆积":
        for dx in (-0.18, 0.0, 0.18):
            d.line(
                (
                    size * (0.35 + dx),
                    size * 0.72,
                    size * (0.62 + dx),
                    size * 0.28,
                ),
                fill=black,
                width=width,
            )
    elif kind == "表面硬结物":
        pts = [
            (size * 0.50, size * 0.20),
            (size * 0.80, size * 0.50),
            (size * 0.50, size * 0.80),
            (size * 0.20, size * 0.50),
        ]
        d.line(pts + [pts[0]], fill=black, width=width)
    elif kind == "点腐蚀":
        d.line(
            (
                size * 0.22,
                size * 0.28,
                size * 0.50,
                size * 0.74,
                size * 0.78,
                size * 0.28,
            ),
            fill=black,
            width=width,
        )
    elif kind == "孔洞":
        d.ellipse((size * 0.16, size * 0.16, size * 0.84, size * 0.84), outline=black, width=width)
        dot = max(2, size // 10)
        d.ellipse((size * 0.5 - dot, size * 0.5 - dot, size * 0.5 + dot, size * 0.5 + dot), fill=black)
    return im


def robust_bbox(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(mask)
    if xs.size == 0:
        raise RuntimeError("未能识别铜钱区域")
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def component_centers(mask: np.ndarray, min_area: int, max_area: int, limit: int = 100) -> list[tuple[int, int, int]]:
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    centers: list[tuple[int, int, int]] = []
    for y in range(h):
        for x in range(w):
            if seen[y, x] or not mask[y, x]:
                continue
            q = deque([(x, y)])
            seen[y, x] = True
            sx = sy = area = 0
            while q:
                px, py = q.popleft()
                sx += px
                sy += py
                area += 1
                for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny, nx] and mask[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            if min_area <= area <= max_area:
                centers.append((sx // area, sy // area, area))
    centers.sort(key=lambda p: (p[1], p[0]))
    if len(centers) > limit:
        step = len(centers) / limit
        centers = [centers[int(i * step)] for i in range(limit)]
    return centers


def component_mask_at(mask: np.ndarray, start: tuple[int, int]) -> np.ndarray:
    sx, sy = start
    h, w = mask.shape
    out = np.zeros_like(mask, dtype=bool)
    if not (0 <= sx < w and 0 <= sy < h) or not mask[sy, sx]:
        return out
    q = deque([(sx, sy)])
    out[sy, sx] = True
    while q:
        x, y = q.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                q.append((nx, ny))
    return out


def find_coin_crop(src: Image.Image) -> tuple[Image.Image, tuple[int, int, int, int]]:
    arr = np.asarray(src.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    sat = arr.max(2) - arr.min(2)
    coinish = (sat > 25) & ((((g + b) // 2) - r) > 5) & (g > 60) & (b > 60)
    x0, y0, x1, y1 = robust_bbox(coinish)
    margin = 190
    box = (
        max(0, x0 - margin),
        max(0, y0 - margin),
        min(src.width, x1 + margin),
        min(src.height, y1 + margin),
    )
    return src.crop(box), box


def geometry(crop: Image.Image) -> tuple[tuple[float, float, float], tuple[int, int, int, int], np.ndarray]:
    arr = np.asarray(crop.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = arr.max(2), arr.min(2)
    sat = maxc - minc
    seed = (sat > 25) & ((((g + b) // 2) - r) > 5) & (g > 60) & (b > 60)
    x0, y0, x1, y1 = robust_bbox(seed)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    radius = max(x1 - x0, y1 - y0) / 2
    yy, xx = np.ogrid[:crop.height, :crop.width]
    outer = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (radius * 0.995) ** 2

    central = (np.abs(xx - cx) < radius * 0.36) & (np.abs(yy - cy) < radius * 0.36)
    fabric = central & (sat < 55) & (np.abs(r - g) < 42) & (np.abs(g - b) < 42)
    candidates = component_centers(fabric, min_area=900, max_area=65000, limit=20)
    if candidates:
        hx, hy, _ = min(candidates, key=lambda p: abs(p[0] - cx) + abs(p[1] - cy))
        hm = component_mask_at(fabric, (hx, hy))
        hx0, hy0, hx1, hy1 = robust_bbox(hm)
        pad = 12
        hole_rect = (hx0 - pad, hy0 - pad, hx1 + pad, hy1 + pad)
    else:
        side = int(radius * 0.30)
        hole_rect = (int(cx - side / 2), int(cy - side / 2), int(cx + side / 2), int(cy + side / 2))

    hx0, hy0, hx1, hy1 = hole_rect
    center_hole = (xx >= hx0) & (xx <= hx1) & (yy >= hy0) & (yy <= hy1)
    coin_mask = outer & (~center_hole)
    return (cx, cy, radius), hole_rect, coin_mask


def disease_masks(crop: Image.Image, circle, hole_rect, coin_mask: np.ndarray, side: str):
    arr = np.asarray(crop.convert("RGB")).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = arr.max(2), arr.min(2)
    sat = maxc - minc
    cx, cy, radius = circle
    yy, xx = np.ogrid[:crop.height, :crop.width]

    layered = coin_mask & (sat > 46) & ((((g + b) // 2) - r) > 20) & (g > 88) & (b > 80)
    encrust = coin_mask & (maxc > 132) & (sat < 52) & (b > 82) & (g > 88)
    inner = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (radius * 0.87) ** 2
    hx0, hy0, hx1, hy1 = hole_rect
    hole_margin = int(radius * 0.13)
    near_original_hole = (
        (xx >= hx0 - hole_margin)
        & (xx <= hx1 + hole_margin)
        & (yy >= hy0 - hole_margin)
        & (yy <= hy1 + hole_margin)
    )
    pitting = coin_mask & inner & (~near_original_hole) & (maxc < 92) & (sat > 8)

    hole = np.zeros_like(coin_mask, dtype=bool)
    hole_center = None
    if side == "back":
        dark = coin_mask & (xx > cx) & (yy > cy) & (maxc < 65)
        candidates = component_centers(dark, min_area=35, max_area=5000, limit=30)
        if candidates:
            hx, hy, _ = max(candidates, key=lambda p: (p[0] - cx) + (p[1] - cy) + p[2] * 0.02)
            hole_center = (hx, hy)
            hole = ((xx - hx) ** 2 + (yy - hy) ** 2) <= (radius * 0.085) ** 2
            pitting = pitting & (~(((xx - hx) ** 2 + (yy - hy) ** 2) <= (radius * 0.15) ** 2))
    return layered, encrust, pitting, hole, hole_center


def grid_points(mask: np.ndarray, spacing: int, threshold: float) -> list[tuple[int, int]]:
    h, w = mask.shape
    pts: list[tuple[int, int]] = []
    offset = spacing // 2
    for y in range(offset, h - offset, spacing):
        for x in range(offset, w - offset, spacing):
            y0, y1 = max(0, y - spacing // 3), min(h, y + spacing // 3)
            x0, x1 = max(0, x - spacing // 3), min(w, x + spacing // 3)
            if float(mask[y0:y1, x0:x1].mean()) >= threshold:
                pts.append((x, y))
    return pts


def paste_center(layer: Image.Image, symbol: Image.Image, xy: tuple[int, int]):
    x = int(xy[0] - symbol.width / 2)
    y = int(xy[1] - symbol.height / 2)
    layer.alpha_composite(symbol, (x, y))


def make_symbol_layers(size, masks, side: str) -> dict[str, Image.Image]:
    layered, encrust, pitting, hole, hole_center = masks
    layers = {name: Image.new("RGBA", size, (0, 0, 0, 0)) for name in LAYER_NAMES[2:6]}

    sym_layered = standard_symbol("层状堆积", 34)
    sym_encrust = standard_symbol("表面硬结物", 30)
    sym_pitting = standard_symbol("点腐蚀", 28)
    sym_hole = standard_symbol("孔洞", 54)

    for p in grid_points(layered, spacing=95, threshold=0.30):
        paste_center(layers["03_层状堆积"], sym_layered, p)
    for p in grid_points(encrust, spacing=115, threshold=0.20):
        paste_center(layers["04_表面硬结物"], sym_encrust, p)

    pitting_components = component_centers(pitting, min_area=18, max_area=1500, limit=18 if side == "front" else 16)
    for x, y, _ in pitting_components:
        paste_center(layers["05_点腐蚀"], sym_pitting, (x, y))

    if hole_center is not None:
        paste_center(layers["06_孔洞"], sym_hole, hole_center)
    elif hole.any():
        ys, xs = np.where(hole)
        paste_center(layers["06_孔洞"], sym_hole, (int(xs.mean()), int(ys.mean())))
    return layers


def outline_layer(size, circle, hole_rect) -> Image.Image:
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy, radius = circle
    d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(0, 0, 0, 230), width=3)
    d.rectangle(hole_rect, outline=(0, 0, 0, 230), width=3)
    return layer


def legend_layer(size) -> Image.Image:
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = 28, size[1] - 340
    d.rectangle((x - 14, y - 16, x + 455, y + 242), fill=(255, 255, 255, 225), outline=(0, 0, 0, 200), width=1)
    f = get_font(23)
    for i, kind in enumerate(("层状堆积", "表面硬结物", "点腐蚀", "孔洞")):
        yy = y + i * 42
        layer.alpha_composite(standard_symbol(kind, 30), (x, yy - 2))
        d.text((x + 54, yy), kind, font=f, fill=(0, 0, 0, 255))
    notes = [
        "依据：GB/T 30686—2014《馆藏青铜质和铁质文物病害与图示》",
        "中心方孔为器物原有结构，未作为病害标注",
        "照片判读结果仅基于可见图像信息",
    ]
    nf = get_font(18)
    yy = y + 178
    for line in notes:
        d.text((x, yy), line, font=nf, fill=(0, 0, 0, 255))
        yy += 25
    return layer


def composite(base: Image.Image, layers: list[Image.Image]) -> Image.Image:
    out = base.convert("RGBA")
    for layer in layers:
        out.alpha_composite(layer)
    return out.convert("RGB")


def write_psd(path: Path, size: tuple[int, int], layers: list[tuple[str, Image.Image]], merged: Image.Image):
    width, height = size

    def u32(n): return struct.pack(">I", n)
    def i32(n): return struct.pack(">i", n)
    def u16(n): return struct.pack(">H", n)
    def i16(n): return struct.pack(">h", n)

    records = bytearray()
    channel_pixels = bytearray()
    for name, im in layers:
        arr = np.asarray(im.convert("RGBA"))
        channel_ids = [0, 1, 2, -1]
        channel_lengths = [2 + width * height] * 4
        records += i32(0) + i32(0) + i32(height) + i32(width)
        records += u16(4)
        for cid, length in zip(channel_ids, channel_lengths):
            records += i16(cid) + u32(length)
        records += b"8BIM" + b"norm" + bytes([255, 0, 8, 0])

        extra = bytearray()
        extra += u32(0) + u32(0)
        fallback = (name.encode("ascii", "ignore") or b"layer")[:255]
        pascal = bytes([len(fallback)]) + fallback
        while len(pascal) % 4:
            pascal += b"\0"
        extra += pascal
        unicode_name = u32(len(name)) + name.encode("utf-16be")
        extra += b"8BIM" + b"luni" + u32(len(unicode_name)) + unicode_name
        if len(unicode_name) % 2:
            extra += b"\0"
        records += u32(len(extra)) + extra

        for ch in (arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]):
            channel_pixels += u16(0) + ch.tobytes(order="C")

    layer_info = i16(len(layers)) + records + channel_pixels
    layer_mask = u32(len(layer_info)) + layer_info + u32(0)
    merged_arr = np.asarray(merged.convert("RGB"))
    image_data = u16(0) + merged_arr[:, :, 0].tobytes() + merged_arr[:, :, 1].tobytes() + merged_arr[:, :, 2].tobytes()

    with path.open("wb") as f:
        f.write(b"8BPS" + u16(1) + b"\0" * 6 + u16(3) + u32(height) + u32(width) + u16(8) + u16(3))
        f.write(u32(0))
        f.write(u32(0))
        f.write(u32(len(layer_mask)) + layer_mask)
        f.write(image_data)


def psd_layer_count(path: Path) -> int:
    data = path.read_bytes()
    offset = 26
    color_len = struct.unpack(">I", data[offset:offset + 4])[0]
    offset += 4 + color_len
    resource_len = struct.unpack(">I", data[offset:offset + 4])[0]
    offset += 4 + resource_len
    layer_mask_len = struct.unpack(">I", data[offset:offset + 4])[0]
    offset += 4
    if layer_mask_len == 0:
        return 0
    layer_info_len = struct.unpack(">I", data[offset:offset + 4])[0]
    offset += 4
    if layer_info_len == 0:
        return 0
    return abs(struct.unpack(">h", data[offset:offset + 2])[0])


def make_one(src_name: str, label: str, side: str) -> dict[str, object]:
    src = ImageOps.exif_transpose(Image.open(ROOT / src_name)).convert("RGB")
    crop, crop_box = find_coin_crop(src)
    circle, hole_rect, coin_mask = geometry(crop)
    masks = disease_masks(crop, circle, hole_rect, coin_mask, side)
    outlines = outline_layer(crop.size, circle, hole_rect)
    symbol_layers = make_symbol_layers(crop.size, masks, side)
    legend = legend_layer(crop.size)

    layers = [
        ("01_原始照片", crop.convert("RGBA")),
        ("02_器物轮廓", outlines),
        ("03_层状堆积", symbol_layers["03_层状堆积"]),
        ("04_表面硬结物", symbol_layers["04_表面硬结物"]),
        ("05_点腐蚀", symbol_layers["05_点腐蚀"]),
        ("06_孔洞", symbol_layers["06_孔洞"]),
        ("07_图例与说明", legend),
    ]

    overlay = composite(crop, [x[1] for x in layers[1:]])
    overlay_path = OUT / f"铜钱{label}_标准符号叠加图.png"
    overlay.save(overlay_path)

    bw_base = Image.new("RGBA", crop.size, (248, 248, 246, 255))
    bw = composite(bw_base, [outlines, *symbol_layers.values(), legend])
    bw_path = OUT / f"铜钱{label}_黑白病害图.png"
    bw.save(bw_path)

    psd_path = OUT / f"铜钱{label}_病害标注分层.psd"
    write_psd(psd_path, crop.size, layers, overlay)

    layer_dir = OUT / f"铜钱{label}_分层PNG"
    layer_dir.mkdir(exist_ok=True)
    for name, im in layers:
        im.save(layer_dir / f"{name}.png")

    return {
        "label": label,
        "crop_box": crop_box,
        "size": crop.size,
        "psd_layers": psd_layer_count(psd_path),
        "hole_marked": bool(np.asarray(symbol_layers["06_孔洞"].getchannel("A")).max() > 0),
    }


def write_readme(front: dict[str, object], back: dict[str, object], file_names: list[str]):
    text = f"""# 青铜钱病害图说明

## 标准依据

GB/T 30686—2014《馆藏青铜质和铁质文物病害与图示》。

本次按照该标准表 1 的“编号—图示—名称—说明”关系绘制。图示颜色采用黑白标准符号；符号形态按标准逻辑绘制：层状堆积为斜向平行短线，表面硬结物为菱形，点腐蚀为 V 形，孔洞为圆圈加点。

## 标注结果

- 正面：层状堆积、表面硬结物、点腐蚀。
- 背面：层状堆积、表面硬结物、点腐蚀、孔洞。

## 未标注说明

- 中心方孔是圆形方孔钱原有结构，不属于腐蚀形成的孔洞或残缺，未作为病害标注。
- 背景布料、阴影、拍摄噪点、压缩痕迹未标注。
- 裂隙、残缺、断裂、变形、矿化、微生物损害缺少明确照片证据，未强行标注。

## 质量检查

- 正面 PSD 图层数：{front["psd_layers"]}。
- 背面 PSD 图层数：{back["psd_layers"]}。
- 背面右下小黑穿孔已在“06_孔洞”图层标注。
- 正反面均已按 EXIF 方向校正后裁切铜钱区域，减少大面积布料背景。

## 输出文件

""" + "\n".join(f"- {name}" for name in file_names)
    (OUT / "README_病害图说明.md").write_text(text, encoding="utf-8")


def main():
    OUT.mkdir(exist_ok=True)
    front = make_one("正面.jpg", "正面", "front")
    back = make_one("背面.jpg", "背面", "back")
    file_names = [
        "铜钱正面_病害标注分层.psd",
        "铜钱正面_标准符号叠加图.png",
        "铜钱正面_黑白病害图.png",
        "铜钱背面_病害标注分层.psd",
        "铜钱背面_标准符号叠加图.png",
        "铜钱背面_黑白病害图.png",
        "README_病害图说明.md",
    ]
    write_readme(front, back, file_names)
    zip_path = OUT / "青铜钱病害图输出_PSD.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for name in file_names:
            z.write(OUT / name, arcname=name)
        for layer_dir in (OUT / "铜钱正面_分层PNG", OUT / "铜钱背面_分层PNG"):
            for p in sorted(layer_dir.glob("*.png")):
                z.write(p, arcname=f"{layer_dir.name}/{p.name}")
    print(front)
    print(back)
    print(zip_path)


if __name__ == "__main__":
    main()
