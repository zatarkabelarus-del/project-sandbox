import base64
import gc
import io
import math
from typing import Any

from PIL import Image, ImageDraw

from graphics.color_harmony import load_color_harmonies, load_plates_library, load_semantic_fallbacks

STARTER_BACKGROUNDS_SPEC: list[dict[str, Any]] = [
    {"id": "bg_studio_ivory_1x1", "name": "Студийный светлый градиент (1:1)", "w": 1080, "h": 1080, "c1": (248, 250, 252), "c2": (226, 232, 240), "accent": (203, 213, 225), "angle": 28},
    {"id": "bg_warm_sand_1x1", "name": "Тёплый кремовый минимализм (1:1)", "w": 1080, "h": 1080, "c1": (254, 252, 243), "c2": (245, 238, 220), "accent": (231, 216, 189), "angle": 35},
    {"id": "bg_nordic_ice_1x1", "name": "Скандинавский голубой лёд (1:1)", "w": 1080, "h": 1080, "c1": (240, 249, 255), "c2": (219, 234, 254), "accent": (186, 230, 253), "angle": 22},
    {"id": "bg_sage_eco_1x1", "name": "Эко-шалфей мягкий 2D (1:1)", "w": 1080, "h": 1080, "c1": (242, 248, 244), "c2": (220, 235, 225), "accent": (187, 219, 198), "angle": 30},
    {"id": "bg_graphite_pro_1x1", "name": "Глубокий графит 2D (1:1)", "w": 1080, "h": 1080, "c1": (30, 41, 59), "c2": (15, 23, 42), "accent": (51, 65, 85), "angle": 25},
    {"id": "bg_obsidian_gold_1x1", "name": "Тёмный обсидиан с тёплой плоскостью (1:1)", "w": 1080, "h": 1080, "c1": (28, 25, 23), "c2": (17, 15, 14), "accent": (68, 64, 60), "angle": 40},
    {"id": "bg_tech_cobalt_1x1", "name": "Техно-кобальт диагональ (1:1)", "w": 1080, "h": 1080, "c1": (23, 37, 84), "c2": (15, 23, 42), "accent": (30, 58, 138), "angle": 32},
    {"id": "bg_terracotta_soft_1x1", "name": "Пудрово-терракотовый 2D (1:1)", "w": 1080, "h": 1080, "c1": (253, 244, 240), "c2": (246, 225, 215), "accent": (234, 198, 182), "angle": 26},
    {"id": "bg_studio_ivory_3x4", "name": "Витринный белый 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (248, 250, 252), "c2": (226, 232, 240), "accent": (203, 213, 225), "angle": 28},
    {"id": "bg_warm_sand_3x4", "name": "Тёплый песок 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (254, 252, 243), "c2": (245, 238, 220), "accent": (231, 216, 189), "angle": 35},
    {"id": "bg_nordic_ice_3x4", "name": "Свежий небесный 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (240, 249, 255), "c2": (219, 234, 254), "accent": (186, 230, 253), "angle": 22},
    {"id": "bg_sage_eco_3x4", "name": "Натуральный эвкалипт 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (242, 248, 244), "c2": (220, 235, 225), "accent": (187, 219, 198), "angle": 30},
    {"id": "bg_graphite_pro_3x4", "name": "Индустриальный графит 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (30, 41, 59), "c2": (15, 23, 42), "accent": (51, 65, 85), "angle": 25},
    {"id": "bg_obsidian_gold_3x4", "name": "Премиум тёмный 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (28, 25, 23), "c2": (17, 15, 14), "accent": (68, 64, 60), "angle": 40},
    {"id": "bg_lavender_mist_3x4", "name": "Мягкий лавандовый 2D 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (248, 245, 255), "c2": (233, 226, 252), "accent": (214, 202, 248), "angle": 24},
    {"id": "bg_amber_light_3x4", "name": "Солнечный пастельный 3:4 (Ozon/WB)", "w": 1080, "h": 1440, "c1": (255, 251, 235), "c2": (254, 243, 199), "accent": (253, 230, 138), "angle": 30},
    {"id": "bg_solid_pure_studio_1x1", "name": "Однотонный студийный молочный (1:1)", "w": 1080, "h": 1080, "c1": (247, 248, 250), "c2": (241, 244, 248), "accent": (244, 246, 249), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_warm_cream_1x1", "name": "Однотонный тёплый слоновая кость (1:1)", "w": 1080, "h": 1080, "c1": (249, 246, 238), "c2": (245, 241, 231), "accent": (247, 244, 235), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_cool_mist_1x1", "name": "Однотонный холодный жемчуг (1:1)", "w": 1080, "h": 1080, "c1": (238, 243, 248), "c2": (232, 238, 245), "accent": (235, 241, 247), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_graphite_matte_1x1", "name": "Однотонный матовый графит (1:1)", "w": 1080, "h": 1080, "c1": (32, 38, 48), "c2": (24, 29, 38), "accent": (28, 34, 43), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_pure_studio_3x4", "name": "Однотонный студийный светлый 3:4", "w": 1080, "h": 1440, "c1": (247, 248, 250), "c2": (240, 243, 247), "accent": (244, 246, 249), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_warm_cream_3x4", "name": "Однотонный кремовый студийный 3:4", "w": 1080, "h": 1440, "c1": (249, 246, 238), "c2": (244, 239, 228), "accent": (247, 243, 233), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_sage_matte_3x4", "name": "Однотонный пудрово-мятный 3:4", "w": 1080, "h": 1440, "c1": (238, 245, 241), "c2": (231, 240, 235), "accent": (235, 243, 238), "angle": 0, "style": "solid_studio"},
    {"id": "bg_solid_deep_slate_3x4", "name": "Однотонный глубокий сланец 3:4", "w": 1080, "h": 1440, "c1": (28, 35, 46), "c2": (20, 26, 36), "accent": (24, 30, 41), "angle": 0, "style": "solid_studio"},
]


def render_clean_2d_background_data_url(
    width: int,
    height: int,
    c1: tuple[int, int, int],
    c2: tuple[int, int, int],
    accent: tuple[int, int, int],
    angle_deg: float = 28.0,
    style: str = "diagonal",
) -> str:
    """Renders a crisp, text-free flat 2D studio background (solid matte studio or diagonal planes)."""
    r1, g1, b1 = c1
    r2, g2, b2 = c2
    canvas = Image.new("RGB", (width, height), c1)
    draw = ImageDraw.Draw(canvas)
    for y in range(height):
        t = y / max(1, height - 1)
        r = int(r1 * (1 - t) + r2 * t)
        g = int(g1 * (1 - t) + g2 * t)
        b = int(b1 * (1 - t) + b2 * t)
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    if style != "solid_studio":
        shift = int(math.tan(math.radians(angle_deg)) * height * 0.35)
        poly_top = [(0, 0), (int(width * 0.62), 0), (int(width * 0.62) - shift, height), (0, height)]
        blend_top = tuple(int((a + b) / 2) for a, b in zip(c1, accent))
        draw.polygon(poly_top, fill=blend_top)

        poly_bottom = [(width, int(height * 0.56)), (width, height), (int(width * 0.38), height)]
        draw.polygon(poly_bottom, fill=accent)

    buf = io.BytesIO()
    canvas.save(buf, format="WEBP", quality=88, method=4)
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    del canvas
    gc.collect()
    return f"data:image/webp;base64,{encoded}"


def build_starter_backgrounds_batch(limit: int = 24) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for spec in STARTER_BACKGROUNDS_SPEC[:max(1, limit)]:
        data_url = render_clean_2d_background_data_url(
            width=spec["w"],
            height=spec["h"],
            c1=spec["c1"],
            c2=spec["c2"],
            accent=spec["accent"],
            angle_deg=spec["angle"],
            style=spec.get("style", "diagonal"),
        )
        items.append({
            "seed_id": spec["id"],
            "name": spec["name"],
            "aspect": "1:1" if spec["w"] == spec["h"] else "3:4",
            "asset_url": data_url,
        })
    return items


def get_full_adaptive_design_catalog() -> dict[str, Any]:
    plates_doc = load_plates_library()
    harmonies_doc = load_color_harmonies()
    fallbacks_doc = load_semantic_fallbacks()
    return {
        "plates_version": plates_doc.get("version", "1.0.0"),
        "plates": plates_doc.get("plates", []),
        "slide_presets": plates_doc.get("slide_presets", []),
        "harmonies": harmonies_doc.get("harmonies", []),
        "semantic_themes": list((fallbacks_doc.get("themes") or {}).keys()),
    }
