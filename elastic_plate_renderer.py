import base64
import gc
import io
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

from graphics.color_harmony import _hex_to_rgb


def _load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]
        if bold
        else ["arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf"]
    )
    for name in candidates:
        try:
            return ImageFont.truetype(name, size=max(10, int(size)))
        except Exception:
            continue
    return ImageFont.load_default()


def _rgba_tuple(hex_color: str, opacity: float = 1.0) -> tuple[int, int, int, int]:
    r, g, b = _hex_to_rgb(hex_color)
    alpha = max(0, min(255, int(round(opacity * 255))))
    return (r, g, b, alpha)


def _wrap_text_to_width(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    max_text_w: int,
) -> list[str]:
    clean = " ".join(str(text or "").split())
    if not clean:
        return []
    words = clean.split(" ")
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        bbox = draw.textbbox((0, 0), candidate, font=font)
        if (bbox[2] - bbox[0]) <= max_text_w or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def compute_shrink_wrap_box(
    text: str,
    plate_style: dict[str, Any],
    canvas_w: int,
    canvas_h: int,
    max_w_ratio: float = 0.46,
) -> dict[str, Any]:
    """Calculates exact pixel dimensions of a designer plate tightly wrapping multiline text."""
    scale = canvas_w / 1080.0
    typo = plate_style.get("typography", {})
    pad = plate_style.get("padding", {})
    geom = plate_style.get("geometry", {})

    raw_text = str(text or "").strip()
    if typo.get("uppercase"):
        raw_text = raw_text.upper()

    font_size = max(14, int(round(float(typo.get("font_size", 22)) * scale)))
    bold = int(typo.get("font_weight", 700)) >= 600
    line_height_mult = float(typo.get("line_height", 1.18))
    pad_x = int(round(float(pad.get("x", 20)) * scale))
    pad_y = int(round(float(pad.get("y", 12)) * scale))
    has_icon = bool(geom.get("icon_name") or geom.get("leading_icon"))
    extra_left = int(round(34 * scale)) if has_icon else (int(round(10 * scale)) if geom.get("accent_stripe") else 0)
    extra_top = int(round(10 * scale)) if geom.get("header_band") else 0

    max_box_w = max(int(150 * scale), int(round(canvas_w * max_w_ratio)))
    max_text_w = max(60, max_box_w - pad_x * 2 - extra_left)

    dummy = Image.new("RGBA", (8, 8))
    draw = ImageDraw.Draw(dummy)
    font = _load_font(font_size, bold=bold)
    lines = _wrap_text_to_width(draw, raw_text, font, max_text_w)

    if not lines:
        del dummy
        return {"visible": False, "width": 0, "height": 0, "lines": [], "font_size": font_size}

    line_widths = []
    single_line_h = font_size
    for ln in lines:
        bb = draw.textbbox((0, 0), ln, font=font)
        line_widths.append(bb[2] - bb[0])
        single_line_h = max(single_line_h, bb[3] - bb[1])

    text_block_w = max(line_widths) if line_widths else 0
    step_y = int(round(single_line_h * line_height_mult))
    text_block_h = single_line_h + step_y * max(0, len(lines) - 1)

    box_w = min(max_box_w, text_block_w + pad_x * 2 + extra_left)
    box_h = min(int(canvas_h * 0.45), text_block_h + pad_y * 2 + extra_top)

    del dummy
    return {
        "visible": True,
        "width": int(box_w),
        "height": int(box_h),
        "lines": lines,
        "font_size": font_size,
        "bold": bold,
        "line_step_y": step_y,
        "pad_x": pad_x,
        "pad_y": pad_y,
        "extra_left": extra_left,
        "extra_top": extra_top,
    }
def _draw_vector_icon(draw: ImageDraw.ImageDraw, icon_name: str, cx: int, cy: int, r: int, color: tuple[int, int, int, int]) -> None:
    draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], fill=(color[0], color[1], color[2], 38), outline=color, width=2)
    ir = max(4, int(r * 0.52))
    if icon_name == "shield":
        draw.polygon([(cx - ir, cy - ir), (cx + ir, cy - ir), (cx + ir, cy), (cx, cy + ir + 2), (cx - ir, cy)], outline=color, width=2)
    elif icon_name == "zap":
        draw.polygon([(cx + 1, cy - ir), (cx - ir + 2, cy + 1), (cx, cy + 1), (cx - 1, cy + ir), (cx + ir - 2, cy - 1), (cx, cy - 1)], fill=color)
    elif icon_name in ("award", "star"):
        draw.ellipse([(cx - ir + 2, cy - ir + 2), (cx + ir - 2, cy + ir - 2)], outline=color, width=2)
    else:
        draw.line([(cx - ir + 2, cy), (cx - 1, cy + ir - 2), (cx + ir - 1, cy - ir + 2)], fill=color, width=2)


def _render_nine_slice_sprite(sprite_data_url: str, target_w: int, target_h: int, slices: dict[str, int]) -> Image.Image | None:
    if not sprite_data_url.startswith("data:image/") or "," not in sprite_data_url:
        return None
    raw = base64.b64decode(sprite_data_url.split(",", 1)[1])
    src = Image.open(io.BytesIO(raw)).convert("RGBA")
    sw, sh = src.size
    left = max(4, min(sw // 3, int(slices.get("left", 24))))
    right = max(4, min(sw // 3, int(slices.get("right", 24))))
    top = max(4, min(sh // 3, int(slices.get("top", 24))))
    bottom = max(4, min(sh // 3, int(slices.get("bottom", 24))))

    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    mid_sw, mid_sh = max(1, sw - left - right), max(1, sh - top - bottom)
    mid_tw, mid_th = max(1, target_w - left - right), max(1, target_h - top - bottom)

    src_x = [0, left, sw - right, sw]
    src_y = [0, top, sh - bottom, sh]
    dst_x = [0, left, target_w - right, target_w]
    dst_y = [0, top, target_h - bottom, target_h]

    for row in range(3):
        for col in range(3):
            patch = src.crop((src_x[col], src_y[row], src_x[col + 1], src_y[row + 1]))
            pw, ph = dst_x[col + 1] - dst_x[col], dst_y[row + 1] - dst_y[row]
            if pw > 0 and ph > 0:
                out.alpha_composite(patch.resize((pw, ph), Image.Resampling.LANCZOS), (dst_x[col], dst_y[row]))
    del src
    return out


def _render_parametric_plate(
    bw: int,
    bh: int,
    style: dict[str, Any],
    scale: float,
) -> Image.Image:
    geom = style.get("geometry", {})
    shape = str(geom.get("shape", "studio_card"))
    fill_hex = str(style.get("fill_hex", "#0F172A"))
    grad_hex = str(style.get("gradient_end_hex", fill_hex))
    opacity = float(style.get("fill_opacity", 0.94))
    border_hex = str(style.get("border_hex", "#2563EB"))
    border_w = max(0, int(round(float(geom.get("border_width", 1)) * scale)))
    radius = bh // 2 if shape == "studio_pill" else int(round(float(geom.get("border_radius", 16)) * scale))

    plate_img = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([(0, 0), (bw - 1, bh - 1)], radius=radius, fill=255)

    c1 = _hex_to_rgb("#FFFFFF" if shape == "studio_chip" else fill_hex)
    c2 = _hex_to_rgb("#F1F5F9" if shape == "studio_chip" else (grad_hex if geom.get("use_gradient") else fill_hex))
    alpha = max(0, min(255, int(round((0.96 if shape == "studio_chip" else opacity) * 255))))
    grad = Image.new("RGBA", (bw, bh))
    px = grad.load()
    denom = max(1, bw + bh - 2)
    for x in range(bw):
        for y in range(bh):
            t = (x + y * 0.65) / denom
            px[x, y] = (
                int(c1[0] + (c2[0] - c1[0]) * t),
                int(c1[1] + (c2[1] - c1[1]) * t),
                int(c1[2] + (c2[2] - c1[2]) * t),
                alpha,
            )
    grad.putalpha(Image.eval(mask, lambda m: int((m / 255.0) * alpha)))
    plate_img.alpha_composite(grad)
    del grad

    p_draw = ImageDraw.Draw(plate_img)
    if geom.get("glass_highlight"):
        glaze = Image.new("RGBA", (bw, max(4, bh // 2)), (255, 255, 255, 34))
        glaze_mask = mask.crop((0, 0, bw, max(4, bh // 2)))
        glaze.putalpha(Image.eval(glaze_mask, lambda m: int((m / 255.0) * 34)))
        plate_img.alpha_composite(glaze, (0, 0))
        del glaze

    border_rgba = _rgba_tuple(border_hex, 0.92)
    if geom.get("accent_stripe"):
        stripe_w = max(6, int(round(7 * scale)))
        p_draw.rounded_rectangle([(0, 0), (stripe_w + 4, bh - 1)], radius=min(radius, 6), fill=border_rgba)
    if geom.get("header_band"):
        band_h = max(7, int(round(8 * scale)))
        p_draw.rectangle([(0, 0), (bw, band_h)], fill=border_rgba)
    if border_w > 0:
        p_draw.rounded_rectangle([(0, 0), (bw - 1, bh - 1)], radius=radius, outline=border_rgba, width=border_w)

    icon_name = str(geom.get("icon_name") or "")
    if icon_name:
        r_ic = max(11, int(round(13 * scale)))
        ic_x = int(round(18 * scale)) + r_ic
        _draw_vector_icon(p_draw, icon_name, ic_x, bh // 2, r_ic, border_rgba)

    del mask
    return plate_img
def _draw_callout_shelf_and_pointer(
    overlay: ImageDraw.ImageDraw,
    plate_box: tuple[int, int, int, int],
    target_pt: tuple[int, int],
    accent_rgba: tuple[int, int, int, int],
    scale: float,
    mirror_pointer: bool = False,
) -> None:
    x1, y1, x2, y2 = plate_box
    shelf_y = y2 - max(2, int(round(2 * scale)))
    line_w = max(2, int(round(2.5 * scale)))
    dot_r = max(6, int(round(7 * scale)))

    # Горизонтальная полка под текстом выноски
    overlay.line([(x1, shelf_y), (x2, shelf_y)], fill=accent_rgba, width=line_w)

    # Точка выхода луча с полки: правый край (обычно) или левый край (зеркально)
    start_x = x1 if mirror_pointer else x2
    tx, ty = target_pt
    elbow_dx = int(round(28 * scale)) * (-1 if mirror_pointer else 1)
    elbow_x = start_x + elbow_dx

    overlay.line([(start_x, shelf_y), (elbow_x, ty), (tx, ty)], fill=accent_rgba, width=line_w)
    overlay.ellipse([(tx - dot_r, ty - dot_r), (tx + dot_r, ty + dot_r)], fill=accent_rgba)
    inner_r = max(2, dot_r // 2)
    overlay.ellipse([(tx - inner_r, ty - inner_r), (tx + inner_r, ty + inner_r)], fill=(255, 255, 255, 245))


def render_elastic_plates_onto_image(
    base_data_url: str,
    plates_payload: list[dict[str, Any]],
    product_bbox_norm: tuple[float, float, float, float] = (0.25, 0.22, 0.75, 0.82),
    output_format: str = "JPEG",
) -> tuple[str, list[dict[str, Any]]]:
    """Renders studio parametric plates, custom Figma 9-slice sprites, and mirrorable callouts."""
    if not base_data_url.startswith("data:image/") or "," not in base_data_url:
        return base_data_url, []

    raw_bytes = base64.b64decode(base_data_url.split(",", 1)[1])
    base_img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw_bytes))).convert("RGBA")
    cw, ch = base_img.size
    scale = cw / 1080.0

    overlay = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ov_draw = ImageDraw.Draw(overlay)
    rendered_meta: list[dict[str, Any]] = []
    occupied_rects: list[tuple[int, int, int, int]] = []

    px1, py1, px2, py2 = product_bbox_norm
    prod_center_x = int(((px1 + px2) * 0.5) * cw)
    prod_center_y = int(((py1 + py2) * 0.5) * ch)

    for idx, item in enumerate(plates_payload):
        text = str(item.get("text") or "").strip()
        if item.get("visible") is False or not text:
            continue

        style = item.get("style") or {}
        metrics = compute_shrink_wrap_box(text, style, cw, ch)
        if not metrics.get("visible"):
            continue

        bw, bh = metrics["width"], metrics["height"]
        anchor = item.get("safe_anchor_box") or {}
        ax = int(round(float(anchor.get("x", 0.05)) * cw))
        ay = int(round(float(anchor.get("y", 0.06 + idx * 0.12)) * ch))

        for prev_x1, prev_y1, prev_x2, prev_y2 in occupied_rects:
            if not (ax + bw < prev_x1 or ax > prev_x2 or ay + bh < prev_y1 or ay > prev_y2):
                ay = prev_y2 + max(10, int(round(14 * scale)))
        ay = max(12, min(ch - bh - 12, ay))
        ax = max(12, min(cw - bw - 12, ax))
        occupied_rects.append((ax, ay, ax + bw, ay + bh))

        geom = style.get("geometry", {})
        shape = str(geom.get("shape", "studio_card"))
        border_hex = str(style.get("border_hex", "#2563EB"))
        text_hex = str(style.get("text_hex", "#FFFFFF"))
        border_rgba = _rgba_tuple(border_hex, 0.95)
        font = _load_font(metrics["font_size"], bold=metrics["bold"])
        tx = metrics["pad_x"] + metrics["extra_left"]
        ty = metrics["pad_y"] + metrics["extra_top"]

        if shape == "callout_shelf":
            dark_txt = _rgba_tuple("#0F172A" if text_hex.upper() == "#FFFFFF" else text_hex, 1.0)
            for ln_idx, line in enumerate(metrics["lines"]):
                ov_draw.text((ax + 6, ay + 4 + ln_idx * metrics["line_step_y"]), line, font=font, fill=dark_txt)
            mirror_flag = bool(item.get("mirror_pointer") or geom.get("mirror_pointer"))
            default_tx = int(px1 * cw) + int((px2 - px1) * cw * 0.28) if not mirror_flag else int(px2 * cw) - int((px2 - px1) * cw * 0.28)
            target_x = int(item["pointer_x"]) if isinstance(item.get("pointer_x"), (int, float)) else default_tx
            target_y = int(item["pointer_y"]) if isinstance(item.get("pointer_y"), (int, float)) else max(int(py1 * ch) + 20, min(int(py2 * ch) - 20, prod_center_y))
            _draw_callout_shelf_and_pointer(ov_draw, (ax, ay, ax + bw, ay + bh), (target_x, target_y), border_rgba, scale, mirror_pointer=mirror_flag)
        else:
            custom_url = str(item.get("custom_plate_url") or style.get("custom_plate_url") or "")
            nine_sprite = _render_nine_slice_sprite(custom_url, bw, bh, style.get("nine_slice") or {}) if custom_url else None
            plate_img = nine_sprite if nine_sprite is not None else _render_parametric_plate(bw, bh, style, scale)

            if geom.get("shadow") and nine_sprite is None:
                sh_pad = int(round(14 * scale))
                shadow_canvas = Image.new("RGBA", (bw + sh_pad * 2, bh + sh_pad * 2), (0, 0, 0, 0))
                sh_alpha = plate_img.getchannel("A").point(lambda a: int(a * 0.24))
                sh_fill = Image.new("RGBA", (bw, bh), (15, 23, 42, 255))
                sh_fill.putalpha(sh_alpha)
                shadow_canvas.paste(sh_fill, (sh_pad, sh_pad + int(round(5 * scale))))
                shadow_canvas = shadow_canvas.filter(ImageFilter.GaussianBlur(radius=max(4, int(round(7 * scale)))))
                overlay.alpha_composite(shadow_canvas, (max(0, ax - sh_pad), max(0, ay - sh_pad)))
                del shadow_canvas, sh_fill

            p_draw = ImageDraw.Draw(plate_img)
            effective_txt = _rgba_tuple("#0F172A", 1.0) if shape == "studio_chip" else _rgba_tuple(text_hex, 1.0)
            for ln_idx, line in enumerate(metrics["lines"]):
                p_draw.text((tx, ty + ln_idx * metrics["line_step_y"]), line, font=font, fill=effective_txt)

            overlay.alpha_composite(plate_img, (ax, ay))
            del plate_img

        rendered_meta.append({
            "plate_id": item.get("plate_id"),
            "family": item.get("family"),
            "bbox_px": [ax, ay, bw, bh],
            "text": text,
        })

    base_img.alpha_composite(overlay)
    out = io.BytesIO()
    fmt = output_format.upper() if output_format.upper() in ("PNG", "WEBP", "JPEG") else "JPEG"
    if fmt == "JPEG":
        base_img.convert("RGB").save(out, format="JPEG", quality=92, optimize=True)
        mime = "image/jpeg"
    else:
        base_img.save(out, format=fmt)
        mime = f"image/{fmt.lower()}"

    encoded = f"data:{mime};base64,{base64.b64encode(out.getvalue()).decode('ascii')}"
    del overlay, base_img, out
    gc.collect()
    return encoded, rendered_meta
