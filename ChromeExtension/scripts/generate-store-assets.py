import os
from PIL import Image, ImageDraw, ImageFont

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT_DIR, 'store-assets')
LOGO_PATH = os.path.join(ROOT_DIR, 'src', 'assets', 'logo.png')

OBSIDIAN = (12, 14, 23)
SURFACE = (25, 27, 37)
CARD = (29, 31, 41)
HIGH = (40, 41, 51)
BORDER = (59, 73, 76)
INK = (225, 225, 239)
MUTED = (186, 201, 204)
CYAN = (0, 229, 255)
CYAN_TINT = (195, 245, 255)
CYAN_INK = (0, 31, 36)
LIME = (194, 255, 119)
LIME_BG = (30, 48, 22)
CORAL = (255, 177, 196)


def load_font(size, bold=False, cjk=False):
    candidates = (
        [
            '/System/Library/Fonts/Hiragino Sans GB.ttc',
            '/System/Library/Fonts/Supplemental/Arial Unicode.ttf',
        ]
        if cjk
        else [
            '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
            if bold
            else '/System/Library/Fonts/Supplemental/Arial.ttf',
            '/System/Library/Fonts/Hiragino Sans GB.ttc',
            '/System/Library/Fonts/Supplemental/Arial Unicode.ttf',
        ]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def has_cjk(text):
    return any('\u3000' <= ch <= '\u9fff' or '\uff00' <= ch <= '\uffef' for ch in text)


def draw_text_smart(draw, pos, text, size, bold=False, fill=INK, spacing=4):
    font = load_font(size, bold=bold, cjk=has_cjk(text))
    draw.text(pos, text, font=font, fill=fill, spacing=spacing)


def draw_rounded_rect(draw, xy, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def paste_logo(canvas, x, y, size):
    logo = Image.open(LOGO_PATH).convert('RGBA').resize((size, size), Image.Resampling.LANCZOS)
    canvas.paste(logo, (x, y), logo)


def add_obsidian_glow(img):
    # Subtle top-center cyan glow blended in RGB
    overlay = Image.new('RGB', img.size, OBSIDIAN)
    w, h = img.size
    px = overlay.load()
    base = img.load()
    cx, cy = int(w * 0.52), int(h * 0.08)
    max_r = max(w, h) * 0.75
    for y in range(h):
        dy = y - cy
        for x in range(w):
            dx = x - cx
            dist = (dx * dx + dy * dy) ** 0.5
            if dist < max_r:
                t = (1.0 - dist / max_r) ** 2.2
                r0, g0, b0 = base[x, y]
                r = min(255, int(r0 + CYAN[0] * 0.08 * t))
                g = min(255, int(g0 + CYAN[1] * 0.08 * t))
                b = min(255, int(b0 + CYAN[2] * 0.08 * t))
                px[x, y] = (r, g, b)
            else:
                px[x, y] = base[x, y]
    return overlay


def save_rgb_png(img, filename):
    rgb = img.convert('RGB')
    out_path = os.path.join(ASSETS_DIR, filename)
    rgb.save(out_path, 'PNG', optimize=True)
    return out_path


def make_small_promo():
    w, h = 440, 280
    img = add_obsidian_glow(Image.new('RGB', (w, h), OBSIDIAN))
    draw = ImageDraw.Draw(img)

    draw_rounded_rect(draw, (14, 14, w - 14, h - 14), 18, SURFACE, BORDER, 2)
    paste_logo(img, 32, 34, 48)

    f_title = load_font(28, bold=True)
    f_sub = load_font(15, bold=False)
    f_pill = load_font(12, bold=True)

    draw.text((92, 36), 'EchoLearning', font=f_title, fill=CYAN_TINT)
    draw.text((92, 68), 'YouTube Shadowing Coach', font=f_sub, fill=MUTED)

    # Feature chips
    chips = [
        ('EN + JA Furigana', (20, 46, 56), CYAN_TINT, CYAN),
        ('4-Pillar Scoring', LIME_BG, LIME, (146, 231, 0)),
        ('Free BYOK Privacy', HIGH, INK, BORDER),
    ]
    cx = 32
    cy = 122
    for label, bg, fg, bd in chips:
        tw = draw.textlength(label, font=f_pill)
        cw = int(tw) + 22
        draw_rounded_rect(draw, (cx, cy, cx + cw, cy + 28), 14, bg, bd, 1)
        draw.text((cx + 11, cy + 7), label, font=f_pill, fill=fg)
        cx += cw + 8

    # Mini waveform bar preview
    draw_rounded_rect(draw, (32, 174, w - 32, h - 32), 14, CARD, BORDER, 1)
    heights = [14, 24, 34, 20, 38, 44, 28, 18, 36, 46, 30, 22, 40, 32, 24, 38, 26, 16]
    bx = 52
    for i, bh in enumerate(heights):
        color = CYAN if i % 3 != 0 else LIME
        y0 = 212 - bh // 2
        draw_rounded_rect(draw, (bx, y0, bx + 10, y0 + bh), 4, color)
        bx += 19

    save_rgb_png(img, 'small-promo-440x280.png')


def make_marquee_promo():
    w, h = 1400, 560
    img = add_obsidian_glow(Image.new('RGB', (w, h), OBSIDIAN))
    draw = ImageDraw.Draw(img)

    # Left hero copy
    paste_logo(img, 72, 72, 72)
    f_brand = load_font(48, bold=True)
    f_h2 = load_font(26, bold=True)
    f_body = load_font(20, bold=False)
    f_pill = load_font(16, bold=True)

    draw.text((162, 80), 'EchoLearning', font=f_brand, fill=CYAN_TINT)
    draw.text((72, 172), 'Speak Fluent English & Japanese Beside YouTube', font=f_h2, fill=INK)
    draw.text(
        (72, 218),
        'Synchronized Chrome Side Panel transcripts, Japanese Furigana,\ncontextual dictionary, and local 4-pillar acoustic scoring.',
        font=f_body,
        fill=MUTED,
        spacing=8,
    )

    pills = [
        ('Chrome Side Panel', (20, 46, 56), CYAN_TINT, CYAN),
        ('4-Pillar DSP Scoring', LIME_BG, LIME, (146, 231, 0)),
        ('Local-First BYOK', HIGH, INK, BORDER),
    ]
    px = 72
    py = 318
    for text, bg, fg, bd in pills:
        pw = int(draw.textlength(text, font=f_pill)) + 30
        draw_rounded_rect(draw, (px, py, px + pw, py + 40), 20, bg, bd, 1)
        draw.text((px + 15, py + 11), text, font=f_pill, fill=fg)
        px += pw + 12

    draw_rounded_rect(draw, (72, 404, 380, 462), 29, CYAN)
    draw.text((112, 422), 'Built-In Demo Ready (No Key)', font=load_font(18, bold=True), fill=CYAN_INK)

    # Right Studio card mockup
    rx0, ry0, rx1, ry1 = 760, 56, 1328, 504
    draw_rounded_rect(draw, (rx0, ry0, rx1, ry1), 24, SURFACE, CYAN, 2)
    draw_rounded_rect(draw, (rx0 + 24, ry0 + 24, rx1 - 24, ry0 + 92), 16, CARD, BORDER, 1)
    draw.text((rx0 + 44, ry0 + 42), '00:12.4 / 03:45.0   •   Synced with YouTube', font=load_font(16, bold=True), fill=CYAN_TINT)

    # Transcript lines
    lines = [
        ('00:05', '毎朝、コーヒーを飲みながらニュースを聞きます。', True),
        ('00:10', '日本語の発音はリズムと抑揚がとても大切です。', False),
        ('00:16', '声に出して練習すると、自然に話せます。', False),
    ]
    ly = ry0 + 116
    for ts, txt, active in lines:
        draw_rounded_rect(
            draw,
            (rx0 + 24, ly, rx1 - 24, ly + 62),
            14,
            HIGH if active else CARD,
            CYAN if active else BORDER,
            2 if active else 1,
        )
        draw.text((rx0 + 42, ly + 12), ts, font=load_font(13, bold=True), fill=CYAN if active else MUTED)
        draw_text_smart(draw, (rx0 + 42, ly + 32), txt, 16, bold=False, fill=INK)
        ly += 74

    # Score footer
    draw_rounded_rect(draw, (rx0 + 24, ry1 - 92, rx1 - 24, ry1 - 24), 16, CARD, (146, 231, 0), 1)
    draw.text((rx0 + 44, ry1 - 74), 'Overall Score: 91%  •  Accuracy 94%  •  Prosody 89%', font=load_font(16, bold=True), fill=LIME)
    draw.text((rx0 + 44, ry1 - 48), 'Local Acoustic Web Worker + Gemini Native Coaching', font=load_font(13, bold=False), fill=MUTED)

    save_rgb_png(img, 'marquee-promo-1400x560.png')


def make_screenshot_1():
    w, h = 1280, 800
    img = add_obsidian_glow(Image.new('RGB', (w, h), OBSIDIAN))
    draw = ImageDraw.Draw(img)

    # Top Chrome browser frame bar
    draw_rounded_rect(draw, (20, 16, w - 20, h - 16), 18, SURFACE, BORDER, 2)
    draw.line((20, 68, w - 20, 68), fill=BORDER, width=1)
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        draw.ellipse((42 + i * 20, 36, 54 + i * 20, 48), fill=c)
    draw_rounded_rect(draw, (140, 28, 820, 56), 14, OBSIDIAN, BORDER, 1)
    draw.text((160, 35), 'https://www.youtube.com/watch?v=shadowing-lesson', font=load_font(13), fill=MUTED)

    # Left: YouTube video canvas
    draw_rounded_rect(draw, (38, 88, 828, 540), 16, (8, 10, 16), BORDER, 1)
    draw.ellipse((388, 268, 478, 358), fill=(220, 38, 38))
    draw.polygon([(422, 294), (422, 332), (454, 313)], fill=(255, 255, 255))
    draw.text((62, 498), 'YouTube Native Video Element  •  Synced Directly by EchoLearning Bridge', font=load_font(15, bold=True), fill=INK)

    draw_rounded_rect(draw, (38, 560, 828, 760), 16, CARD, BORDER, 1)
    draw.text((62, 584), 'Side-by-Side Practice Without Copy-Pasting Links', font=load_font(22, bold=True), fill=INK)
    draw.text(
        (62, 624),
        '• Auto-detects active YouTube watch & Shorts URLs without requesting broad "tabs" permissions.\n• Works even on videos with third-party iframe embedding disabled.\n• Automatically pauses segment loops if a YouTube pre-roll or mid-roll ad plays.',
        font=load_font(15),
        fill=MUTED,
        spacing=10,
    )

    # Right: Docked Chrome Side Panel (410px wide)
    sx0, sy0, sx1, sy1 = 846, 84, 1244, 764
    draw_rounded_rect(draw, (sx0, sy0, sx1, sy1), 18, SURFACE, CYAN, 2)
    paste_logo(img, sx0 + 18, sy0 + 16, 28)
    draw.text((sx0 + 54, sy0 + 21), 'EchoLearning Side Panel', font=load_font(16, bold=True), fill=CYAN_TINT)

    # Active Tab Banner
    draw_rounded_rect(draw, (sx0 + 16, sy0 + 60, sx1 - 16, sy0 + 144), 14, CARD, CYAN, 1)
    draw.text((sx0 + 30, sy0 + 72), 'ACTIVE YOUTUBE TAB DETECTED', font=load_font(11, bold=True), fill=CYAN)
    draw.text((sx0 + 30, sy0 + 92), 'Daily Japanese Conversation Practice', font=load_font(14, bold=True), fill=INK)
    draw_rounded_rect(draw, (sx0 + 30, sy0 + 114, sx0 + 236, sy0 + 136), 11, CYAN)
    draw.text((sx0 + 44, sy0 + 119), 'Generate Learning Transcript', font=load_font(11, bold=True), fill=CYAN_INK)

    # Sticky Transport Bar
    draw_rounded_rect(draw, (sx0 + 16, sy0 + 158, sx1 - 16, sy0 + 224), 14, CARD, BORDER, 1)
    draw.polygon([(sx0 + 30, sy0 + 172), (sx0 + 30, sy0 + 186), (sx0 + 42, sy0 + 179)], fill=CYAN)
    draw.text((sx0 + 50, sy0 + 172), 'Loop   |   0.75x  0.85x  1.0x  1.25x', font=load_font(13, bold=True), fill=INK)
    draw.text((sx0 + 30, sy0 + 198), '00:05.2 / 02:40.0   •   Synced', font=load_font(12), fill=CYAN_TINT)

    # Transcript Cards
    segs = [
        ('00:00.0', '毎朝、コーヒーを飲みながらニュースを聞きます。', True),
        ('00:05.0', '日本語の発音はリズムと抑揚がとても大切です。', False),
        ('00:10.0', '声に出して練習すると、自然に話せます。', False),
        ('00:15.0', '自分のペースで一歩ずつ続けていきましょう。', False),
    ]
    y = sy0 + 240
    for ts, text, act in segs:
        draw_rounded_rect(draw, (sx0 + 16, y, sx1 - 16, y + 72), 12, HIGH if act else CARD, CYAN if act else BORDER, 2 if act else 1)
        draw.text((sx0 + 28, y + 12), ts, font=load_font(11, bold=True), fill=CYAN if act else MUTED)
        draw_text_smart(draw, (sx0 + 28, y + 34), text, 14, bold=False, fill=INK)
        y += 82

    # Bottom Studio Button
    draw_rounded_rect(draw, (sx0 + 16, sy1 - 68, sx1 - 16, sy1 - 18), 24, CYAN)
    draw.text((sx0 + 94, sy1 - 51), 'Listen & Repeat (Mic Ready)', font=load_font(14, bold=True), fill=CYAN_INK)

    save_rgb_png(img, 'screenshot-1-sidepanel-youtube.png')


def make_screenshot_2():
    w, h = 1280, 800
    img = add_obsidian_glow(Image.new('RGB', (w, h), OBSIDIAN))
    draw = ImageDraw.Draw(img)

    draw_rounded_rect(draw, (48, 42, w - 48, h - 42), 22, SURFACE, BORDER, 2)
    paste_logo(img, 84, 74, 42)
    draw.text((140, 80), 'Interactive Furigana & Contextual Dictionary', font=load_font(28, bold=True), fill=INK)

    # Left: Transcript with Furigana pills
    draw_rounded_rect(draw, (84, 146, 620, 714), 18, CARD, BORDER, 1)
    draw.text((112, 174), 'Synchronized Transcript (Click Any Word)', font=load_font(17, bold=True), fill=CYAN_TINT)
    words = [
        ('毎朝', 'まいあさ', False),
        ('コーヒー', 'こーひー', False),
        ('飲みながら', 'のみながら', False),
        ('日本語', 'にほんご', False),
        ('発音', 'はつおん', True),
        ('抑揚', 'よくよう', False),
        ('大切', 'たいせつ', False),
        ('練習', 'れんしゅう', False),
    ]
    wx, wy = 112, 232
    for surface, furigana, selected in words:
        f_surf = load_font(22, bold=True, cjk=True)
        bw = max(108, int(draw.textlength(surface, font=f_surf)) + 38)
        if wx + bw > 590:
            wx = 112
            wy += 92
        draw_rounded_rect(draw, (wx, wy, wx + bw, wy + 72), 12, HIGH if selected else OBSIDIAN, CYAN if selected else BORDER, 2 if selected else 1)
        draw_text_smart(draw, (wx + 16, wy + 10), furigana, 12, fill=CYAN_TINT if selected else MUTED)
        draw_text_smart(draw, (wx + 16, wy + 32), surface, 22, bold=True, fill=INK)
        wx += bw + 14

    draw.text((112, 540), '• Instant offline dictionary entries in Built-In Demo Lesson\n• Contextual meanings & Tokyo pitch accent / General American IPA\n• Cached Gemini TTS audio playback & 1-click Anki CSV export', font=load_font(15), fill=MUTED, spacing=12)

    # Right: Dictionary Popover Card
    dx0, dy0, dx1, dy1 = 656, 146, 1196, 714
    draw_rounded_rect(draw, (dx0, dy0, dx1, dy1), 20, HIGH, CYAN, 2)
    draw_text_smart(draw, (dx0 + 30, dy0 + 28), '発音  (はつおん)', 30, bold=True, fill=INK)
    draw_rounded_rect(draw, (dx0 + 30, dy0 + 76, dx0 + 188, dy0 + 106), 15, (20, 46, 56), CYAN, 1)
    draw.text((dx0 + 44, dy0 + 83), 'Heiban [0]  •  Noun', font=load_font(13, bold=True), fill=CYAN_TINT)

    draw.text((dx0 + 30, dy0 + 132), 'CONTEXTUAL MEANING', font=load_font(12, bold=True), fill=CYAN)
    draw.text((dx0 + 30, dy0 + 156), 'Pronunciation; clear articulation of speech sounds.', font=load_font(18), fill=INK)

    draw_rounded_rect(draw, (dx0 + 30, dy0 + 210, dx1 - 30, dy0 + 328), 14, CARD, BORDER, 1)
    draw.text((dx0 + 48, dy0 + 226), 'PRONUNCIATION TIP', font=load_font(12, bold=True), fill=LIME)
    draw_text_smart(draw, (dx0 + 48, dy0 + 252), 'Hold the final mora "ん" (n) for one full beat so\n"ha-tsu-o-n" has 4 crisp, even moras.', 16, fill=MUTED, spacing=8)

    draw_rounded_rect(draw, (dx0 + 30, dy0 + 350, dx1 - 30, dy0 + 452), 14, CARD, BORDER, 1)
    draw.text((dx0 + 48, dy0 + 366), 'EXAMPLE IN VIDEO', font=load_font(12, bold=True), fill=CYAN)
    draw_text_smart(draw, (dx0 + 48, dy0 + 390), '日本語の発音はリズムと抑揚がとても大切です。', 17, fill=INK)
    draw.text((dx0 + 48, dy0 + 420), 'Rhythm and intonation are key for Japanese pronunciation.', font=load_font(14), fill=MUTED)

    draw_rounded_rect(draw, (dx0 + 30, dy1 - 74, dx0 + 260, dy1 - 24), 24, CYAN)
    draw.text((dx0 + 58, dy1 - 57), 'Save to Vocabulary', font=load_font(15, bold=True), fill=CYAN_INK)
    draw_rounded_rect(draw, (dx0 + 278, dy1 - 74, dx1 - 30, dy1 - 24), 24, CARD, CYAN, 1)
    draw.text((dx0 + 324, dy1 - 57), 'Listen (TTS)', font=load_font(15, bold=True), fill=CYAN_TINT)

    save_rgb_png(img, 'screenshot-2-furigana-dictionary.png')


def make_screenshot_3():
    w, h = 1280, 800
    img = add_obsidian_glow(Image.new('RGB', (w, h), OBSIDIAN))
    draw = ImageDraw.Draw(img)

    draw_rounded_rect(draw, (48, 42, w - 48, h - 42), 22, SURFACE, BORDER, 2)
    paste_logo(img, 84, 72, 42)
    draw.text((140, 78), '4-Pillar Acoustic Scoring & Pronunciation Coaching', font=load_font(28, bold=True), fill=INK)

    # Top Overall Score + 4 Pillars
    draw_rounded_rect(draw, (84, 144, 340, 348), 18, CARD, LIME, 2)
    draw.text((112, 168), 'OVERALL SCORE', font=load_font(13, bold=True), fill=LIME)
    draw.text((112, 198), '91%', font=load_font(64, bold=True), fill=LIME)
    draw.text((112, 286), 'High Mastery  •  Web Worker DSP', font=load_font(13, bold=True), fill=MUTED)

    pillars = [
        ('Content Accuracy', '94%', 'Weighted lexical alignment', CYAN),
        ('Pronunciation Clarity', '90%', 'Articulation & clipping check', LIME),
        ('Fluency & Pacing', '88%', '162 WPM  •  0 unplanned pauses', CYAN_TINT),
        ('Prosody & Intonation', '91%', '2.3 ST pitch variation', LIME),
    ]
    px = 368
    for idx, (label, val, sub, col) in enumerate(pillars):
        col_x = px + (idx % 2) * 416
        row_y = 144 + (idx // 2) * 108
        draw_rounded_rect(draw, (col_x, row_y, col_x + 396, row_y + 96), 16, CARD, BORDER, 1)
        draw.text((col_x + 22, row_y + 18), label, font=load_font(15, bold=True), fill=MUTED)
        draw.text((col_x + 310, row_y + 16), val, font=load_font(28, bold=True), fill=col)
        draw.text((col_x + 22, row_y + 56), sub, font=load_font(13), fill=INK)

    # Pitch Contour Chart
    draw_rounded_rect(draw, (84, 376, 1196, 548), 18, CARD, BORDER, 1)
    draw.text((112, 396), '48-Bar Speaker Pitch Contour (60–400 Hz Semitone DSP)', font=load_font(16, bold=True), fill=CYAN_TINT)
    bars = [28, 36, 48, 56, 44, 34, 42, 64, 72, 60, 48, 38, 52, 66, 74, 58, 42, 32, 46, 62, 70, 54, 44, 36, 50, 68, 76, 60, 46, 38, 54, 66, 58, 42, 34, 48]
    bx = 114
    for i, bh in enumerate(bars):
        c = CYAN if i % 2 == 0 else LIME
        draw_rounded_rect(draw, (bx, 520 - bh, bx + 18, 520), 4, c)
        bx += 29

    # Coaching Drills
    draw_rounded_rect(draw, (84, 572, 1196, 720), 18, CARD, CYAN, 1)
    draw.text((112, 594), 'Actionable Pronunciation Drills (BYOK Native Audio + Offline Parity)', font=load_font(17, bold=True), fill=CYAN)
    draw.text(
        (112, 632),
        '1. 1-1-1 Phrase-Build Drill: Focus on crisp consonant release in "rhythm" and smooth clause linking.\n2. Pitch Contour Mirror: Keep phrase-final pitch steady through the final syllable without rushing.',
        font=load_font(16),
        fill=INK,
        spacing=12,
    )

    save_rgb_png(img, 'screenshot-3-acoustic-score.png')


def main():
    os.makedirs(ASSETS_DIR, exist_ok=True)
    make_small_promo()
    make_marquee_promo()
    make_screenshot_1()
    make_screenshot_2()
    make_screenshot_3()
    print('Generated all 5 store-assets PNGs successfully.')


if __name__ == '__main__':
    main()
