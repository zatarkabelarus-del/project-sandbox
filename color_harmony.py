import base64
import colorsys
import io
import json
import math
from pathlib import Path
from typing import Any

from PIL import Image

CONFIGS_DIR = Path(__file__).resolve().parent.parent / "configs"
PLATES_LIBRARY_PATH = CONFIGS_DIR / "plates_library.json"
COLOR_HARMONIES_PATH = CONFIGS_DIR / "color_harmonies.json"
SEMANTIC_FALLBACKS_PATH = CONFIGS_DIR / "semantic_fallbacks.json"


def load_plates_library() -> dict[str, Any]:
    with PLATES_LIBRARY_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def load_color_harmonies() -> dict[str, Any]:
    with COLOR_HARMONIES_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def load_semantic_fallbacks() -> dict[str, Any]:
    with SEMANTIC_FALLBACKS_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _decode_image_input(image_source: str | bytes | Image.Image | None) -> Image.Image | None:
    if image_source is None:
        return None
    if isinstance(image_source, Image.Image):
        return image_source.copy()
    if isinstance(image_source, bytes):
        return Image.open(io.BytesIO(image_source))
    src = str(image_source).strip()
    if not src:
        return None
    if src.startswith("data:image/") and "," in src:
        _, b64_part = src.split(",", 1)
        return Image.open(io.BytesIO(base64.b64decode(b64_part)))
    path = Path(src)
    if path.exists() and path.is_file():
        return Image.open(path)
    return None


def _rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    r_in, g_in, b_in = rgb
    r = max(0, min(255, int(r_in)))
    g = max(0, min(255, int(g_in)))
    b = max(0, min(255, int(b_in)))
    return f"#{r:02X}{g:02X}{b:02X}"


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) != 6:
        return (15, 23, 42)
    return int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16)


def _relative_luminance(rgb: tuple[int, int, int]) -> float:
    r_val, g_val, b_val = rgb

    def _chan(v: int) -> float:
        s = v / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    return 0.2126 * _chan(r_val) + 0.7152 * _chan(g_val) + 0.0722 * _chan(b_val)


def _wcag_contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    l1 = _relative_luminance(_hex_to_rgb(fg_hex))
    l2 = _relative_luminance(_hex_to_rgb(bg_hex))
    lighter = max(l1, l2)
    darker = min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)


def _ensure_wcag_contrast(preferred_hex: str, bg_hex: str, min_ratio: float = 4.5) -> str:
    if _wcag_contrast_ratio(preferred_hex, bg_hex) >= min_ratio:
        return preferred_hex
    white_ratio = _wcag_contrast_ratio("#FFFFFF", bg_hex)
    black_ratio = _wcag_contrast_ratio("#0F172A", bg_hex)
    return "#FFFFFF" if white_ratio >= black_ratio else "#0F172A"


def quantize_palette(
    image_source: str | bytes | Image.Image | None,
    colors_count: int = 4,
    ignore_transparent: bool = True,
) -> dict[str, Any]:
    """Extracts dominant and accent colors from an image via Pillow MEDIANCUT quantization."""
    img = _decode_image_input(image_source)
    if img is None:
        return {
            "dominant_hex": "#F1F5F9",
            "accent_hex": "#2563EB",
            "palette_hex": ["#F1F5F9", "#2563EB"],
            "luminance": 0.91,
            "tone": "light",
            "is_warm": False,
        }

    rgba = img.convert("RGBA")
    rgba.thumbnail((160, 160), Image.Resampling.LANCZOS)

    opaque_pixels: list[tuple[int, int, int]] = []
    for r, g, b, a in rgba.getdata():
        if ignore_transparent and a < 140:
            continue
        opaque_pixels.append((r, g, b))

    if not opaque_pixels:
        opaque_pixels = [(241, 245, 249)]

    side = max(1, int(math.sqrt(len(opaque_pixels))))
    sample_img = Image.new("RGB", (side, math.ceil(len(opaque_pixels) / side)))
    padded = opaque_pixels + [opaque_pixels[-1]] * (sample_img.width * sample_img.height - len(opaque_pixels))
    sample_img.putdata(padded)

    quantized = sample_img.quantize(colors=max(2, colors_count), method=Image.Quantize.MEDIANCUT)
    raw_palette = quantized.getpalette() or []
    counts = sorted(quantized.getcolors() or [], key=lambda pair: pair[0] if isinstance(pair, tuple) else 0, reverse=True)

    extracted: list[tuple[int, int, int]] = []
    for _, idx in counts[:colors_count]:
        base_i = idx * 3
        if base_i + 2 < len(raw_palette):
            extracted.append((raw_palette[base_i], raw_palette[base_i + 1], raw_palette[base_i + 2]))

    if not extracted:
        extracted = [(241, 245, 249)]

    dominant_rgb = next(iter(extracted))
    accent_rgb = dominant_rgb
    best_sat = -1.0
    for rgb in extracted:
        rr, gg, bb = rgb
        _, s, v = colorsys.rgb_to_hsv(rr / 255.0, gg / 255.0, bb / 255.0)
        if s > best_sat and 0.15 < v < 0.96:
            best_sat = s
            accent_rgb = rgb

    lum = _relative_luminance(dominant_rgb)
    dr, dg, db = dominant_rgb
    h, s, _ = colorsys.rgb_to_hsv(dr / 255.0, dg / 255.0, db / 255.0)
    is_warm = (h <= 0.14 or h >= 0.90) and s >= 0.08
    if lum < 0.35:
        tone = "dark"
    elif is_warm:
        tone = "warm_light"
    else:
        tone = "light"

    return {
        "dominant_hex": _rgb_to_hex(dominant_rgb),
        "accent_hex": _rgb_to_hex(accent_rgb),
        "palette_hex": [_rgb_to_hex(c) for c in extracted],
        "luminance": round(lum, 4),
        "tone": tone,
        "is_warm": is_warm,
    }


def resolve_semantic_slot_text(
    semantic_role: str,
    product_context: dict[str, Any],
    lang: str = "ru",
    fallback_index: int = 0,
) -> dict[str, Any]:
    """Resolves brand/sku/category_tag from data or switches to theme-aware value badge."""
    lang_key = "en" if str(lang).lower().startswith("en") else "ru"
    brand = str(product_context.get("brand") or product_context.get("detected_brand") or "").strip()
    sku = str(product_context.get("sku") or product_context.get("detected_sku") or "").strip()
    if sku.upper().startswith("SKU-CUSTOM"):
        sku = ""
    category = str(product_context.get("category") or product_context.get("detected_category_title") or "").strip()
    if category.lower() in ("general", "общая", "без категории"):
        category = ""

    direct_map = {"brand": brand, "sku": sku, "category_tag": category}
    if semantic_role in direct_map and direct_map[semantic_role]:
        return {"text": direct_map[semantic_role], "resolved_role": semantic_role, "used_fallback": False}

    if semantic_role not in ("brand", "sku", "category_tag"):
        explicit = str(product_context.get(semantic_role) or "").strip()
        if not explicit:
            role_defaults_ru = {
                "headline": str(product_context.get("title") or "Точная совместимость\nи надёжный ресурс").strip(),
                "feature": str(product_context.get("feature") or "Готов к установке\nбез доработок").strip(),
                "callout": "Рабочий узел\nи точная посадка",
                "metric": "1 шт\nЦена за комплект",
            }
            role_defaults_en = {
                "headline": str(product_context.get("title") or "Exact Compatibility\n& Long Service Life").strip(),
                "feature": str(product_context.get("feature") or "Ready to Install\nNo Modifications").strip(),
                "callout": "Precision Assembly\n& Direct Fit",
                "metric": "1 pc\nPrice per set",
            }
            defaults_map = role_defaults_en if lang_key == "en" else role_defaults_ru
            explicit = defaults_map.get(semantic_role, "Высокое качество")
        return {"text": explicit, "resolved_role": semantic_role, "used_fallback": False}

    fallbacks_cfg = load_semantic_fallbacks().get("themes", {})
    haystack = " ".join(
        str(product_context.get(k) or "")
        for k in ("title", "category", "detected_category_title", "short_description", "full_description")
    ).lower()

    matched_theme = "universal"
    for theme_key, theme_data in fallbacks_cfg.items():
        if theme_key == "universal":
            continue
        if any(kw.lower() in haystack for kw in theme_data.get("keywords", [])):
            matched_theme = theme_key
            break

    phrases = fallbacks_cfg.get(matched_theme, {}).get(lang_key) or fallbacks_cfg.get("universal", {}).get(lang_key, ["Высокое качество"])
    chosen_phrase = phrases[fallback_index % len(phrases)]
    return {"text": chosen_phrase, "resolved_role": "trust_badge", "used_fallback": True, "theme": matched_theme}


def harmonize_plates_for_scene(
    background_source: str | bytes | Image.Image | None,
    product_source: str | bytes | Image.Image | None,
    plate_ids: list[str],
    product_context: dict[str, Any] | None = None,
    product_bbox: tuple[float, float, float, float] | None = None,
    lang: str = "ru",
) -> dict[str, Any]:
    """Builds adaptive plate styles with Pillow color quantization, WCAG >= 4.5, and safe BBox placement."""
    bg_pal = quantize_palette(background_source, colors_count=4, ignore_transparent=False)
    prod_pal = quantize_palette(product_source, colors_count=4, ignore_transparent=True)
    harmonies = load_color_harmonies().get("harmonies", [])
    selected_harmony = next((h for h in harmonies if h.get("target_bg_tone") == bg_pal["tone"]), None) or next(iter(harmonies))

    plates_catalog = {p["id"]: p for p in load_plates_library().get("plates", [])}
    ctx = product_context or {}
    px1, py1, px2, py2 = product_bbox or (0.24, 0.24, 0.76, 0.84)

    styled_plates: list[dict[str, Any]] = []
    anchor_id = next(iter(plate_ids), "")
    first_plate = plates_catalog.get(anchor_id) if anchor_id else None
    allowed_companions = set(first_plate.get("compatible_with", [])) if first_plate else set()

    for idx, pid in enumerate(plate_ids):
        plate = plates_catalog.get(pid)
        if not plate:
            continue
        is_compatible = idx == 0 or pid == anchor_id or pid in allowed_companions
        geom = plate.get("geometry", {})
        fill_mode = geom.get("fill_mode", "solid")

        if fill_mode == "frosted_glass":
            fill_hex = selected_harmony["glass_fill_hex"]
            fill_opacity = selected_harmony["glass_opacity"]
        elif fill_mode == "tinted_glass":
            fill_hex = bg_pal["dominant_hex"]
            fill_opacity = 0.78
        else:
            fill_hex = prod_pal["accent_hex"] if idx % 2 == 1 and prod_pal["luminance"] < 0.42 else selected_harmony["base_fill_hex"]
            fill_opacity = selected_harmony["fill_opacity"]

        preferred_text = selected_harmony["light_text_hex"] if _relative_luminance(_hex_to_rgb(fill_hex)) < 0.45 else selected_harmony["dark_text_hex"]
        text_hex = _ensure_wcag_contrast(preferred_text, fill_hex, min_ratio=4.5)
        border_hex = prod_pal["accent_hex"] if _wcag_contrast_ratio(prod_pal["accent_hex"], bg_pal["dominant_hex"]) >= 2.2 else selected_harmony["fallback_accent_hex"]

        slot_info = resolve_semantic_slot_text(plate.get("semantic_role", "feature"), ctx, lang=lang, fallback_index=idx)
        safe_y = 0.05 + idx * 0.09 if py1 >= 0.20 else (0.86 if py2 <= 0.84 else 0.05)

        styled_plates.append({
            "slot_index": idx,
            "plate_id": pid,
            "family": plate.get("family"),
            "is_compatible_with_anchor": is_compatible,
            "semantic_role": plate.get("semantic_role"),
            "resolved_role": slot_info["resolved_role"],
            "used_fallback": slot_info["used_fallback"],
            "text": slot_info["text"],
            "visible": bool(slot_info["text"]) or plate.get("semantic_role") in ("headline", "feature", "metric", "callout"),
            "style": {
                "fill_hex": fill_hex,
                "gradient_end_hex": selected_harmony["gradient_end_hex"],
                "fill_opacity": fill_opacity,
                "border_hex": border_hex,
                "text_hex": text_hex,
                "wcag_ratio": round(_wcag_contrast_ratio(text_hex, fill_hex), 2),
                "typography": plate.get("typography", {}),
                "padding": plate.get("padding", {}),
                "geometry": geom,
            },
            "safe_anchor_box": {"x": 0.06, "y": round(min(0.88, safe_y), 3), "max_w": 0.42},
        })

    return {
        "harmony_id": selected_harmony["id"],
        "background_palette": bg_pal,
        "product_palette": prod_pal,
        "plates": styled_plates,
    }
