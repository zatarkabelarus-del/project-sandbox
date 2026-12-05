import base64
import gc
import io
import math
from typing import Any

from PIL import Image, ImageDraw, ImageFont, ImageOps

from graphics.color_harmony import (
    _hex_to_rgb,
    harmonize_plates_for_scene,
    load_plates_library,
)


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
    max_w_ratio: float = 0.44,
) -> dict[str, Any]:
    """Calculates exact pixel dimensions of an elastic plate tightly wrapping multiline text."""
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
    extra_left = int(round(22 * scale)) if geom.get("leading_icon") else (int(round(10 * scale)) if geom.get("accent_stripe") else 0)
    extra_top = int(round(14 * scale)) if geom.get("header_band") else 0

    max_box_w = max(int(140 * scale), int(round(canvas_w * max_w_ratio)))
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
def _draw_gradient_fill(
    target: Image.Image,
    mask: Image.Image,
    start_hex: str,
    end_hex: str,
    opacity: float,
) -> None:
    w, h = target.size
    if w <= 0 or h <= 0:
        return
    c1 = _hex_to_rgb(start_hex)
    c2 = _hex_to_rgb(end_hex)
    alpha = max(0, min(255, int(round(opacity * 255))))
    grad = Image.new("RGBA", (w, h))
    px = grad.load()
    denom = max(1, w - 1)
    for x in range(w):
        t = x / denom
        r = int(c1[0] + (c2[0] - c1[0]) * t)
        g = int(c1[1] + (c2[1] - c1[1]) * t)
        b = int(c1[2] + (c2[2] - c1[2]) * t)
        for y in range(h):
            px[x, y] = (r, g, b, alpha)
    grad.putalpha(Image.eval(mask, lambda m: int((m / 255.0) * alpha)))
    target.alpha_composite(grad)
    del grad


def _build_shape_polygon(
    shape: str,
    w: int,
    h: int,
    cut_px: int,
) -> list[tuple[int, int]]:
    c = max(4, min(cut_px, w // 3, h // 2))
    if shape == "angled_trapezoid":
        return [(0, 0), (w, 0), (w - c, h), (0, h)]
    if shape == "parallelogram":
        return [(c, 0), (w, 0), (w - c, h), (0, h)]
    # chamfered_rect
    return [(c, 0), (w - c, 0), (w, c), (w, h - c), (w - c, h), (c, h), (0, h - c), (0, c)]


def _draw_callout_pointer(
    overlay: ImageDraw.ImageDraw,
    pointer_style: str,
    plate_box: tuple[int, int, int, int],
    target_pt: tuple[int, int],
    accent_rgba: tuple[int, int, int, int],
    scale: float,
) -> None:
    if not pointer_style or pointer_style == "none":
        return
    x1, y1, x2, y2 = plate_box
    cx = x2 if target_pt[0] >= x2 else (x1 if target_pt[0] <= x1 else (x1 + x2) // 2)
    cy = (y1 + y2) // 2
    tx, ty = target_pt
    line_w = max(2, int(round(2.5 * scale)))
    dot_r = max(5, int(round(6 * scale)))

    if pointer_style == "elbow_45_dot":
        mid_x = int(cx + (tx - cx) * 0.55)
        overlay.line([(cx, cy), (mid_x, ty), (tx, ty)], fill=accent_rgba, width=line_w)
    elif pointer_style == "short_pin_ring":
        short_tx = int(cx + (tx - cx) * 0.45)
        short_ty = int(cy + (ty - cy) * 0.45)
        overlay.line([(cx, cy), (short_tx, short_ty)], fill=accent_rgba, width=line_w)
        tx, ty = short_tx, short_ty
    else:
        overlay.line([(cx, cy), (tx, ty)], fill=accent_rgba, width=line_w)

    overlay.ellipse([(tx - dot_r, ty - dot_r), (tx + dot_r, ty + dot_r)], fill=accent_rgba)
    inner_r = max(2, dot_r // 2)
    overlay.ellipse([(tx - inner_r, ty - inner_r), (tx + inner_r, ty + inner_r)], fill=(255, 255, 255, 240))


def render_elastic_plates_onto_image(
    base_data_url: str,
    plates_payload: list[dict[str, Any]],
    product_bbox_norm: tuple[float, float, float, float] = (0.25, 0.22, 0.75, 0.82),
    output_format: str = "JPEG",
) -> tuple[str, list[dict[str, Any]]]:
    """Renders elastic shrink-wrapped plates of all 5 geometric families onto image and frees RAM."""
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
        shape = str(geom.get("shape", "rounded_rect"))
        fill_hex = str(style.get("fill_hex", "#0F172A"))
        grad_hex = str(style.get("gradient_end_hex", fill_hex))
        opacity = float(style.get("fill_opacity", 0.94))
        border_hex = str(style.get("border_hex", "#2563EB"))
        text_hex = str(style.get("text_hex", "#FFFFFF"))
        border_w = int(round(float(geom.get("border_width", 0)) * scale))
        radius = bh // 2 if shape == "pill" else int(round(float(geom.get("border_radius", 14)) * scale))
        cut_px = int(round(float(geom.get("cut_angle", 14)) * scale))

        plate_img = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        p_draw = ImageDraw.Draw(plate_img)
        fill_rgba = _rgba_tuple(fill_hex, opacity)
        border_rgba = _rgba_tuple(border_hex, 0.95)

        font = _load_font(metrics["font_size"], bold=metrics["bold"])
        tx = metrics["pad_x"] + metrics["extra_left"]
        ty = metrics["pad_y"] + metrics["extra_top"]
        text_rgba = _rgba_tuple(text_hex, 1.0)

        if shape == "stepped_lines":
            for ln_idx, line in enumerate(metrics["lines"]):
                bb = p_draw.textbbox((0, 0), line, font=font)
                row_w = min(bw, (bb[2] - bb[0]) + metrics["pad_x"] * 2)
                row_h = int(metrics["line_step_y"] * 1.18)
                ry = ln_idx * max(1, row_h - 2)
                p_draw.rounded_rectangle([(0, ry), (row_w, min(bh - 1, ry + row_h))], radius=max(6, radius // 2), fill=fill_rgba)
                p_draw.text((metrics["pad_x"], ry + max(2, (row_h - (bb[3] - bb[1])) // 2)), line, font=font, fill=text_rgba)
        elif shape == "underline_leader_dot":
            dark_txt = _rgba_tuple("#0F172A" if text_hex.upper() == "#FFFFFF" else text_hex, 1.0)
            for ln_idx, line in enumerate(metrics["lines"]):
                p_draw.text((4, 2 + ln_idx * metrics["line_step_y"]), line, font=font, fill=dark_txt)
            p_draw.line([(0, bh - 3), (bw, bh - 3)], fill=border_rgba, width=max(2, int(round(2.5 * scale))))
        elif shape == "clean_icon_heading":
            dark_txt = _rgba_tuple("#0F172A" if text_hex.upper() == "#FFFFFF" else text_hex, 1.0)
            if geom.get("leading_icon"):
                r_ic = max(10, int(round(13 * scale)))
                p_draw.ellipse([(4, bh // 2 - r_ic), (4 + r_ic * 2, bh // 2 + r_ic)], outline=border_rgba, width=max(2, int(round(2.5 * scale))))
            for ln_idx, line in enumerate(metrics["lines"]):
                p_draw.text((tx, ty + ln_idx * metrics["line_step_y"]), line, font=font, fill=dark_txt)
        elif shape == "circle_icon_spec":
            dark_txt = _rgba_tuple("#0F172A" if text_hex.upper() == "#FFFFFF" else text_hex, 1.0)
            r_ic = max(14, int(round(18 * scale)))
            ic_cx, ic_cy = r_ic + 4, bh // 2
            p_draw.ellipse([(ic_cx - r_ic, ic_cy - r_ic), (ic_cx + r_ic, ic_cy + r_ic)], outline=border_rgba, width=max(2, int(round(2.5 * scale))))
            p_draw.ellipse([(ic_cx - 5, ic_cy - 5), (ic_cx + 5, ic_cy + 5)], fill=border_rgba)
            for ln_idx, line in enumerate(metrics["lines"]):
                p_draw.text((ic_cx + r_ic + 12, ty + ln_idx * metrics["line_step_y"]), line, font=font, fill=dark_txt)
        elif shape == "kpi_metric_hero":
            dark_txt = _rgba_tuple("#0F172A" if text_hex.upper() == "#FFFFFF" else text_hex, 1.0)
            for ln_idx, line in enumerate(metrics["lines"]):
                ln_font = font if ln_idx == 0 else _load_font(max(14, metrics["font_size"] // 2), bold=False)
                p_draw.text((4, ty + ln_idx * metrics["line_step_y"]), line, font=ln_font, fill=dark_txt)
        else:
            if shape in ("angled_trapezoid", "parallelogram", "chamfered_rect"):
                poly = _build_shape_polygon(shape, bw, bh, cut_px)
                p_draw.polygon(poly, fill=fill_rgba, outline=border_rgba if border_w > 0 else None)
            else:
                chip_rgba = _rgba_tuple("#FFFFFF", 0.96) if shape == "floating_accent_chip" else fill_rgba
                if geom.get("use_gradient") and shape != "floating_accent_chip":
                    mask = Image.new("L", (bw, bh), 0)
                    ImageDraw.Draw(mask).rounded_rectangle([(0, 0), (bw - 1, bh - 1)], radius=radius, fill=255)
                    _draw_gradient_fill(plate_img, mask, fill_hex, grad_hex, opacity)
                    del mask
                else:
                    p_draw.rounded_rectangle(
                        [(0, 0), (bw - 1, bh - 1)],
                        radius=radius,
                        fill=chip_rgba,
                        outline=border_rgba if border_w > 0 else None,
                        width=max(1, border_w) if border_w > 0 else 0,
                    )
            if shape == "split_banner":
                p_draw.line([(12, bh // 2), (bw - 12, bh // 2)], fill=(255, 255, 255, 130), width=max(1, int(round(1.5 * scale))))
            if geom.get("accent_stripe"):
                stripe_w = max(5, int(round(7 * scale)))
                p_draw.rectangle([(0, 0), (stripe_w, bh)], fill=border_rgba)
            if geom.get("header_band"):
                band_h = max(7, int(round(9 * scale)))
                p_draw.rectangle([(0, 0), (bw, band_h)], fill=border_rgba)
            effective_txt = _rgba_tuple("#0F172A", 1.0) if shape == "floating_accent_chip" else text_rgba
            for ln_idx, line in enumerate(metrics["lines"]):
                p_draw.text((tx, ty + ln_idx * metrics["line_step_y"]), line, font=font, fill=effective_txt)

        overlay.alpha_composite(plate_img, (ax, ay))
        del plate_img

        ptr_style = str(geom.get("pointer_style", "none"))
        if ptr_style != "none":
            target_y = max(int(py1 * ch) + 20, min(int(py2 * ch) - 20, prod_center_y + (idx - 1) * int(45 * scale)))
            target_x = int(px1 * cw) + int((px2 - px1) * cw * 0.28) if ax < prod_center_x else int(px2 * cw) - int((px2 - px1) * cw * 0.28)
            _draw_callout_pointer(ov_draw, ptr_style, (ax, ay, ax + bw, ay + bh), (target_x, target_y), border_rgba, scale)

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
    del overlay
    del base_img
    del out
    gc.collect()
    return encoded, rendered_meta
