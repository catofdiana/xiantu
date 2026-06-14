from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
import struct

from psd_tools import PSDImage


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "青铜钱病害图输出_PSD"
TEMPLATE = ROOT / "青铜器病害模板.psd"

PAGE_SIZE = (2483, 3512)
DIAGRAM_SIZE = 1460
DIAGRAM_LEFT = (PAGE_SIZE[0] - DIAGRAM_SIZE) // 2
DIAGRAM_TOP = 430
DRAW_DATE = "2026年5月17日"
DRAW_PERSON = "张光卿"


def font(size: int) -> ImageFont.ImageFont:
    for name in ("simsun.ttc", "msyh.ttc", "simhei.ttf"):
        path = Path("C:/Windows/Fonts") / name
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def components(mask: np.ndarray, min_area: int, max_area: int, limit: int = 100) -> list[tuple[int, int, int]]:
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    found: list[tuple[int, int, int]] = []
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
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            if min_area <= area <= max_area:
                found.append((sx // area, sy // area, area))
    found.sort(key=lambda p: (p[1], p[0]))
    if len(found) > limit:
        step = len(found) / limit
        found = [found[int(i * step)] for i in range(limit)]
    return found


def component_regions(mask: np.ndarray, min_area: int, max_area: int, limit: int = 12):
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    found = []
    for y in range(h):
        for x in range(w):
            if seen[y, x] or not mask[y, x]:
                continue
            q = deque([(x, y)])
            seen[y, x] = True
            pts = []
            while q:
                px, py = q.popleft()
                pts.append((px, py))
                for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            area = len(pts)
            if min_area <= area <= max_area:
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                cm = np.zeros_like(mask, dtype=bool)
                cm[ys, xs] = True
                found.append({
                    "mask": cm,
                    "area": area,
                    "bbox": (min(xs), min(ys), max(xs), max(ys)),
                    "center": (sum(xs) // area, sum(ys) // area),
                })
    found.sort(key=lambda item: item["area"], reverse=True)
    return found[:limit]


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


def bbox(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(mask)
    if xs.size == 0:
        raise RuntimeError("coin mask is empty")
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def crop_coin(path: Path) -> Image.Image:
    src = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    arr = np.asarray(src).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    sat = arr.max(2) - arr.min(2)
    coinish = (sat > 25) & ((((g + b) // 2) - r) > 5) & (g > 60) & (b > 60)
    x0, y0, x1, y1 = bbox(coinish)
    margin = 190
    return src.crop((max(0, x0 - margin), max(0, y0 - margin), min(src.width, x1 + margin), min(src.height, y1 + margin)))


def geometry(crop: Image.Image):
    arr = np.asarray(crop).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = arr.max(2), arr.min(2)
    sat = maxc - minc
    seed = (sat > 25) & ((((g + b) // 2) - r) > 5) & (g > 60) & (b > 60)
    x0, y0, x1, y1 = bbox(seed)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    radius = max(x1 - x0, y1 - y0) / 2
    yy, xx = np.ogrid[:crop.height, :crop.width]
    central = (abs(xx - cx) < radius * 0.36) & (abs(yy - cy) < radius * 0.36)
    fabric = central & (sat < 55) & (abs(r - g) < 42) & (abs(g - b) < 42)
    hole_candidates = components(fabric, 900, 65000, 20)
    if hole_candidates:
        hx, hy, _ = min(hole_candidates, key=lambda p: abs(p[0] - cx) + abs(p[1] - cy))
        hm = component_mask_at(fabric, (hx, hy))
        hx0, hy0, hx1, hy1 = bbox(hm)
        pad = 12
        hole_rect = (hx0 - pad, hy0 - pad, hx1 + pad, hy1 + pad)
    else:
        side = int(radius * 0.30)
        hole_rect = (int(cx - side / 2), int(cy - side / 2), int(cx + side / 2), int(cy + side / 2))
    hx0, hy0, hx1, hy1 = hole_rect
    outer = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (radius * 0.995) ** 2
    center_hole = (xx >= hx0) & (xx <= hx1) & (yy >= hy0) & (yy <= hy1)
    coin = outer & (~center_hole)
    return (cx, cy, radius), hole_rect, coin


def symbol(kind: str, size: int) -> Image.Image:
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    black = (0, 0, 0, 255)
    w = max(2, size // 16)
    if kind == "层状堆积":
        for dx in (-0.18, 0, 0.18):
            d.line((size * (0.35 + dx), size * 0.72, size * (0.62 + dx), size * 0.28), fill=black, width=w)
    elif kind == "表面硬结物":
        pts = [(size * 0.5, size * 0.2), (size * 0.8, size * 0.5), (size * 0.5, size * 0.8), (size * 0.2, size * 0.5)]
        d.line(pts + [pts[0]], fill=black, width=w)
    elif kind == "点腐蚀":
        d.line((size * 0.22, size * 0.28, size * 0.5, size * 0.74, size * 0.78, size * 0.28), fill=black, width=w)
    elif kind == "孔洞":
        d.ellipse((size * 0.16, size * 0.16, size * 0.84, size * 0.84), outline=black, width=w)
        dot = max(3, size // 10)
        d.ellipse((size * 0.5 - dot, size * 0.5 - dot, size * 0.5 + dot, size * 0.5 + dot), fill=black)
    return im


def paste_center(layer: Image.Image, sym: Image.Image, point: tuple[int, int]):
    layer.alpha_composite(sym, (int(point[0] - sym.width / 2), int(point[1] - sym.height / 2)))


def draw_symbol_at(draw: ImageDraw.ImageDraw, kind: str, box: tuple[int, int, int, int], width: int = 3):
    x0, y0, x1, y1 = box
    black = (0, 0, 0, 255)
    if kind == "层状堆积":
        for dx in (-16, 0, 16):
            draw.line((x0 + 48 + dx, y1 - 38, x0 + 82 + dx, y0 + 34), fill=black, width=width)
    elif kind == "表面硬结物":
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        pts = [(cx, cy - 26), (cx + 36, cy), (cx, cy + 26), (cx - 36, cy)]
        draw.line(pts + [pts[0]], fill=black, width=width)
    elif kind == "点腐蚀":
        draw.line((x0 + 28, y0 + 32, (x0 + x1) // 2, y1 - 30, x1 - 28, y0 + 32), fill=black, width=width)
    elif kind == "孔洞":
        draw.ellipse((x0 + 35, y0 + 25, x1 - 35, y1 - 25), outline=black, width=width)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        draw.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=black)


def inside_symbol_area(xx: np.ndarray, yy: np.ndarray, cx: float, cy: float, radius: float, hole_rect: tuple[int, int, int, int], margin: float) -> np.ndarray:
    hx0, hy0, hx1, hy1 = hole_rect
    outer_safe = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (radius - margin) ** 2
    hole_safe = ~((xx >= hx0 - margin) & (xx <= hx1 + margin) & (yy >= hy0 - margin) & (yy <= hy1 + margin))
    return outer_safe & hole_safe


def smooth_mask(mask: np.ndarray, close_size: int = 9, open_size: int = 3) -> np.ndarray:
    img = Image.fromarray((mask.astype(np.uint8) * 255), mode="L")
    if close_size > 1:
        img = img.filter(ImageFilter.MaxFilter(close_size)).filter(ImageFilter.MinFilter(close_size))
    if open_size > 1:
        img = img.filter(ImageFilter.MinFilter(open_size)).filter(ImageFilter.MaxFilter(open_size))
    return np.asarray(img) > 127


def grid(mask: np.ndarray, spacing: int, threshold: float) -> list[tuple[int, int]]:
    h, w = mask.shape
    pts: list[tuple[int, int]] = []
    for y in range(spacing // 2, h - spacing // 2, spacing):
        for x in range(spacing // 2, w - spacing // 2, spacing):
            patch = mask[max(0, y - spacing // 3):min(h, y + spacing // 3), max(0, x - spacing // 3):min(w, x + spacing // 3)]
            if patch.size and float(patch.mean()) >= threshold:
                pts.append((x, y))
    return pts


def clustered_grid(mask: np.ndarray, spacing: int, threshold: float, min_area: int, max_clusters: int, max_points: int) -> list[tuple[int, int]]:
    pts: list[tuple[int, int]] = []
    for region in component_regions(mask, min_area, mask.size, max_clusters):
        x0, y0, x1, y1 = region["bbox"]
        local = region["mask"]
        region_pts: list[tuple[int, int]] = []
        for y in range(y0 + spacing // 2, y1 + 1, spacing):
            for x in range(x0 + spacing // 2, x1 + 1, spacing):
                patch = local[max(0, y - spacing // 3):min(local.shape[0], y + spacing // 3), max(0, x - spacing // 3):min(local.shape[1], x + spacing // 3)]
                if patch.size and float(patch.mean()) >= threshold:
                    region_pts.append((x, y))
        if not region_pts:
            region_pts.append(region["center"])
        pts.extend(region_pts[:max(1, 1 + region["area"] // (spacing * spacing * 2))])
    if len(pts) > max_points:
        step = len(pts) / max_points
        pts = [pts[int(i * step)] for i in range(max_points)]
    return pts


def diagram_layers(photo_name: str, side: str) -> dict[str, Image.Image]:
    crop = crop_coin(ROOT / photo_name)
    circle, hole_rect, coin = geometry(crop)
    arr = np.asarray(crop).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = arr.max(2), arr.min(2)
    sat = maxc - minc
    cx, cy, radius = circle
    yy, xx = np.ogrid[:crop.height, :crop.width]
    hx0, hy0, hx1, hy1 = hole_rect
    near_center_hole = (xx >= hx0 - radius * 0.13) & (xx <= hx1 + radius * 0.13) & (yy >= hy0 - radius * 0.13) & (yy <= hy1 + radius * 0.13)
    symbol_safe = inside_symbol_area(xx, yy, cx, cy, radius, hole_rect, radius * 0.13)

    layered = coin & symbol_safe & (sat > 48) & ((((g + b) // 2) - r) > 22) & (g > 90) & (b > 82)
    encrust = coin & symbol_safe & (maxc > 135) & (sat < 50) & (g > 88) & (b > 82)
    pitting = coin & symbol_safe & (~near_center_hole) & (((xx - cx) ** 2 + (yy - cy) ** 2 <= (radius * 0.86) ** 2)) & (maxc < 90) & (sat > 8)
    layered = smooth_mask(layered, 11, 5)
    encrust = smooth_mask(encrust, 13, 5) & ~smooth_mask(layered, 17, 3)
    pitting = pitting & ~smooth_mask(layered | encrust, 15, 3)

    hole_center = None
    if side == "back":
        dark = coin & inside_symbol_area(xx, yy, cx, cy, radius, hole_rect, radius * 0.095) & (xx > cx) & (yy > cy) & (maxc < 65)
        candidates = components(dark, 35, 5000, 30)
        if candidates:
            hx, hy, _ = max(candidates, key=lambda p: (p[0] - cx) + (p[1] - cy) + p[2] * 0.02)
            hole_center = (hx, hy)
            pitting = pitting & (~(((xx - hx) ** 2 + (yy - hy) ** 2) <= (radius * 0.15) ** 2))

    layers = {
        "铜钱轮廓": Image.new("RGBA", crop.size, (0, 0, 0, 0)),
        "层状堆积": Image.new("RGBA", crop.size, (0, 0, 0, 0)),
        "表面硬结物": Image.new("RGBA", crop.size, (0, 0, 0, 0)),
        "点腐蚀": Image.new("RGBA", crop.size, (0, 0, 0, 0)),
        "孔洞": Image.new("RGBA", crop.size, (0, 0, 0, 0)),
    }
    d = ImageDraw.Draw(layers["铜钱轮廓"])
    d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(0, 0, 0, 255), width=4)
    d.rectangle(hole_rect, outline=(0, 0, 0, 255), width=4)

    for p in clustered_grid(layered, 92, 0.24, 900 if side == "front" else 700, 7, 18 if side == "front" else 10):
        paste_center(layers["层状堆积"], symbol("层状堆积", 34), p)
    for p in clustered_grid(encrust, 112, 0.18, 1100 if side == "front" else 800, 6, 9 if side == "front" else 14):
        paste_center(layers["表面硬结物"], symbol("表面硬结物", 34), p)
    pit_regions = component_regions(pitting, 22, 1700, 13 if side == "front" else 10)
    for region in pit_regions:
        paste_center(layers["点腐蚀"], symbol("点腐蚀", 34), region["center"])
    if hole_center:
        paste_center(layers["孔洞"], symbol("孔洞", 58), hole_center)

    page_layers: dict[str, Image.Image] = {}
    for name, layer in layers.items():
        scaled = layer.resize((DIAGRAM_SIZE, DIAGRAM_SIZE), Image.Resampling.LANCZOS)
        page = Image.new("RGBA", PAGE_SIZE, (0, 0, 0, 0))
        page.alpha_composite(scaled, (DIAGRAM_LEFT, DIAGRAM_TOP))
        page_layers[name] = page
    return page_layers


def title_layer(title: str) -> Image.Image:
    layer = Image.new("RGBA", PAGE_SIZE, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rectangle((830, 145, 1660, 320), fill=(255, 255, 255, 255))
    f = font(78)
    box = d.textbbox((0, 0), title, font=f)
    x = (PAGE_SIZE[0] - (box[2] - box[0])) // 2
    d.text((x, 190), title, font=f, fill=(0, 0, 0, 255))
    return layer


def template_info_fill_layer() -> Image.Image:
    layer = Image.new("RGBA", PAGE_SIZE, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(44)
    # 只填写模板原有的右下栏位，不覆盖图例和比例尺。
    value_x = 2015
    d.text((value_x, 3144), DRAW_DATE, font=f, fill=(0, 0, 0, 255))
    d.text((value_x, 3226), DRAW_PERSON, font=f, fill=(0, 0, 0, 255))
    return layer


def legend_info_layer(used: list[str]) -> Image.Image:
    layer = Image.new("RGBA", PAGE_SIZE, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rectangle((95, 2160, 2390, 3440), fill=(255, 255, 255, 255))
    label_font = font(54)
    info_font = font(46)
    small_font = font(30)
    line = (0, 0, 0, 255)
    faint = (0, 0, 0, 210)

    legend_order = [name for name in ("层状堆积", "表面硬结物", "点腐蚀", "孔洞") if name in used]
    positions = [(250, 2255), (620, 2255), (990, 2255), (1360, 2255)]
    for name, (x, y) in zip(legend_order, positions):
        d.rectangle((x, y, x + 210, y + 165), outline=faint, width=2)
        draw_symbol_at(d, name, (x + 35, y + 35, x + 175, y + 130), width=3)
        box = d.textbbox((0, 0), name, font=label_font)
        d.text((x + 105 - (box[2] - box[0]) / 2, y + 185), name, font=label_font, fill=line)

    sx, sy = 1740, 2350
    d.text((sx, sy - 20), "比例尺：", font=info_font, fill=line)
    bar_x, bar_y = sx + 210, sy - 5
    seg_w, seg_h = 90, 45
    for i in range(3):
        fill = (0, 0, 0, 255) if i % 2 == 0 else (255, 255, 255, 255)
        d.rectangle((bar_x + i * seg_w, bar_y, bar_x + (i + 1) * seg_w, bar_y + seg_h), fill=fill, outline=line, width=2)
    for i, txt in enumerate(("0", "1", "2", "3cm")):
        d.text((bar_x + i * seg_w - 8, bar_y + seg_h + 8), txt, font=small_font, fill=line)

    info_x, info_y = 1600, 2810
    d.text((info_x, info_y), "病害图制作单位：", font=info_font, fill=line)
    d.text((info_x, info_y + 105), f"绘制时间：{DRAW_DATE}", font=info_font, fill=line)
    d.text((info_x, info_y + 210), f"绘制人员：{DRAW_PERSON}", font=info_font, fill=line)
    return layer


def write_rgb_psd(path: Path, layers: list[tuple[str, Image.Image]], merged: Image.Image):
    width, height = PAGE_SIZE

    def u32(n): return struct.pack(">I", n)
    def i32(n): return struct.pack(">i", n)
    def u16(n): return struct.pack(">H", n)
    def i16(n): return struct.pack(">h", n)

    records = bytearray()
    channel_pixels = bytearray()
    for name, image in layers:
        arr = np.asarray(image.convert("RGBA"))
        records += i32(0) + i32(0) + i32(height) + i32(width)
        records += u16(4)
        for channel_id in (0, 1, 2, -1):
            records += i16(channel_id) + u32(2 + width * height)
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
    comp = np.asarray(merged.convert("RGB"))
    image_data = u16(0) + comp[:, :, 0].tobytes() + comp[:, :, 1].tobytes() + comp[:, :, 2].tobytes()
    with path.open("wb") as f:
        f.write(b"8BPS" + u16(1) + b"\0" * 6 + u16(3) + u32(height) + u32(width) + u16(8) + u16(3))
        f.write(u32(0))
        f.write(u32(0))
        f.write(u32(len(layer_mask)) + layer_mask)
        f.write(image_data)


def composite_layers(base: Image.Image, layers: list[Image.Image]) -> Image.Image:
    out = base.convert("RGBA")
    for layer in layers:
        out.alpha_composite(layer)
    return out.convert("RGB")


def make_psd(photo_name: str, out_name: str, title: str, side: str):
    template = PSDImage.open(TEMPLATE).composite().convert("RGB")
    title_img = title_layer(title)
    info_img = template_info_fill_layer()
    layers = diagram_layers(photo_name, side)
    psd = PSDImage.new("RGB", PAGE_SIZE, color=(255, 255, 255))
    psd.create_pixel_layer(template.convert("RGBA"), name="01_模板底图")
    psd.create_pixel_layer(title_img, name="02_标题覆盖")
    psd.create_pixel_layer(info_img, name="03_制图信息填写")
    psd.create_pixel_layer(layers["铜钱轮廓"], name="04_铜钱轮廓")
    psd.create_pixel_layer(layers["层状堆积"], name="05_层状堆积")
    psd.create_pixel_layer(layers["表面硬结物"], name="06_表面硬结物")
    psd.create_pixel_layer(layers["点腐蚀"], name="07_点腐蚀")
    psd.create_pixel_layer(layers["孔洞"], name="08_孔洞")
    psd.save(OUT / out_name, encoding="utf-8")


def main():
    OUT.mkdir(exist_ok=True)
    make_psd("正面.jpg", "铜钱正面_病害图_模板版.psd", "铜钱（正面）", "front")
    make_psd("背面.jpg", "铜钱背面_病害图_模板版.psd", "铜钱（背面）", "back")


if __name__ == "__main__":
    main()
