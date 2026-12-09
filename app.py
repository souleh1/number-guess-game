import asyncio
import random
from math import pi
from collections import deque
import flet as ft
import flet.canvas as cv


APP_PREFIX = "guess0011.arcade"


def main(page: ft.Page):
    page.title = "منو | بازی‌ها"
    page.theme_mode = ft.ThemeMode.DARK
    page.fonts = {
        "Vazirmatn": "/fonts/Vazirmatn-Regular.ttf",
        "Noto Color Emoji": "/fonts/NotoColorEmoji.ttf",
    }
    page.theme = ft.Theme(font_family="Vazirmatn")
    page.bgcolor = "#070B18"
    page.padding = 14
    page.spacing = 12
    page.scroll = ft.ScrollMode.AUTO
    page.horizontal_alignment = ft.CrossAxisAlignment.CENTER

    prefs = ft.SharedPreferences()

    state = {
        "screen": "home",
        "snake_running": False,
        "snake_score": 0,
        "snake_best": 0,
        "snake_direction": "right",
        "snake_next_direction": "right",
        "snake_body": [],
        "snake_food": None,
        "maze_running": False,
        "maze_started": False,
        "maze_level": 1,
        "maze_map": [],
        "maze_width": 17,
        "maze_height": 15,
        "maze_ghost_corners": [],
        "maze_ghost_starts": [],
        "maze_score": 0,
        "maze_best": 0,
        "maze_player": (1, 1),
        "maze_direction": "right",
        "maze_next_direction": "right",
        "maze_ghosts": [],
        "maze_ghost_previous": [],
        "maze_dots": set(),
        "maze_power_tiles": set(),
        "maze_lives": 3,
        "maze_over": False,
        "maze_ticks": 0,
        "maze_power_ticks": 0,
        "maze_mouth_open": True,
        "guess_number": None,
        "guess_tries": 0,
        "guess_start_tries": 0,
        "guess_range": (1, 10),
        "guess_difficulty": "",
        "guess_finished": False,
        "guess_typed": "",
    }

    home_record_labels = {}

    # ---------- ظاهر عمومی ----------

    def app_text(value, size=14, color="#E5E7EB", bold=False):
        return ft.Text(
            value,
            size=size,
            color=color,
            weight=ft.FontWeight.BOLD if bold else ft.FontWeight.NORMAL,
            text_align=ft.TextAlign.CENTER,
            font_family_fallback=["Noto Color Emoji"],
        )

    def number_range_text(low, high):
        # جداکننده‌های جهت متن، ترتیب اعداد را در رابط راست‌به‌چپ حفظ می‌کنند.
        return f"\u2066{low}\u2069 تا \u2066{high}\u2069"

    def panel(content, width=None, padding=18):
        available = (page.width or 760) - 24
        return ft.Container(
            content=content,
            width=width or min(available, 740),
            padding=padding,
            bgcolor="#121B30",
            border=ft.Border.all(1, "#263653"),
            border_radius=24,
            shadow=ft.BoxShadow(
                blur_radius=26,
                spread_radius=1,
                color="#77000000",
                offset=ft.Offset(0, 9),
            ),
        )

    def make_button(text, color, callback, width=220, height=48):
        return ft.Button(
            content=ft.Text(text, font_family_fallback=["Noto Color Emoji"]),
            on_click=callback,
            width=width,
            height=height,
            style=ft.ButtonStyle(
                bgcolor=color,
                color="#FFFFFF",
                elevation=10,
                padding=14,
                shape=ft.RoundedRectangleBorder(radius=15),
            ),
        )

    def small_button(callback, angle=0, color="#243653"):
        arrow = ft.Icon(
            ft.Icons.ARROW_UPWARD,
            color="#FFFFFF",
            size=23,
            rotate=angle,
        )
        centered_arrow = ft.Container(
            content=arrow,
            width=58,
            height=48,
            alignment=ft.Alignment.CENTER,
            padding=0,
        )
        return ft.Button(
            content=centered_arrow,
            on_click=callback,
            width=58,
            height=48,
            style=ft.ButtonStyle(
                bgcolor=color,
                color="#FFFFFF",
                elevation=8,
                padding=0,
                alignment=ft.Alignment.CENTER,
                shape=ft.RoundedRectangleBorder(radius=13),
            ),
        )

    def top_bar(title, subtitle=""):
        controls = [
            app_text("ARCADE NEXUS", 12, "#38BDF8", True),
            app_text(title, 27, "#F8FAFC", True),
        ]
        if subtitle:
            controls.append(app_text(subtitle, 13, "#9AAAC4"))
        return ft.Column(controls=controls, horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=5)

    def back_button():
        return make_button("⌂  بازگشت به منو", "#334155", show_home, width=250, height=44)

    def show_home(e=None):
        state["snake_running"] = False
        state["maze_running"] = False
        state["screen"] = "home"
        page.on_keyboard_event = on_keyboard
        page.clean()
        home_record_labels.clear()

        def game_card(emoji, title, description, color, record_text, callback, key=None):
            record = app_text(record_text, 12, "#FDE68A", True)
            if key:
                home_record_labels[key] = record
            return ft.Container(
                content=ft.Column(
                    controls=[
                        app_text(emoji, 40),
                        app_text(title, 19, "#F8FAFC", True),
                        app_text(description, 12, "#A7B5CC"),
                        record,
                        make_button("▶  بازی کن", color, callback, width=190, height=46),
                    ],
                    horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                    spacing=10,
                ),
                width=215,
                padding=17,
                bgcolor="#17243B",
                border=ft.Border.all(1, "#405675"),
                border_radius=22,
                shadow=ft.BoxShadow(
                    blur_radius=20,
                    spread_radius=1,
                    color="#66000000",
                    offset=ft.Offset(0, 8),
                ),
            )

        cards = ft.Row(
            controls=[
                game_card("🐍", "مار بازی", "غذا جمع کن", "#15803D", f"بهترین رکورد: {state['snake_best']}", start_snake, "snake"),
                game_card("👾", "پک‌من", "نقطه‌ها را جمع کن و از ارواح دوری کن", "#6D28D9", f"بهترین رکورد: {state['maze_best']}", start_maze, "maze"),
                game_card("🔢", "حدس عدد", "عدد مخفی را پیدا کن", "#C2410C", "سه درجه سختی", show_guess_home),
            ],
            alignment=ft.MainAxisAlignment.CENTER,
            wrap=True,
            run_spacing=14,
            spacing=14,
        )

        content = ft.Column(
            controls=[
                app_text("✦  ARCADE NEXUS  ✦", 13, "#38BDF8", True),
                app_text("منو", 31, "#F8FAFC", True),
                app_text("یک بازی انتخاب کن و رکورد خودت را بهتر کن!", 14, "#9AAAC4"),
                ft.Container(height=8),
                cards,
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=14,
        )
        page.add(ft.Container(content=panel(content), alignment=ft.Alignment.CENTER, expand=True))
        refresh_home_records()
        page.update()

    def refresh_home_records():
        if "snake" in home_record_labels:
            home_record_labels["snake"].value = f"بهترین رکورد: {state['snake_best']}"
        if "maze" in home_record_labels:
            home_record_labels["maze"].value = f"بهترین رکورد: {state['maze_best']}"
        if page.controls:
            page.update()

    async def load_records():
        try:
            snake_best = await prefs.get(f"{APP_PREFIX}.snake_best")
            maze_best = await prefs.get(f"{APP_PREFIX}.maze_best")
            state["snake_best"] = int(snake_best or 0)
            state["maze_best"] = int(maze_best or 0)
            refresh_home_records()
        except Exception as ex:
            print("Could not load local records:", ex)

    async def save_record(game_name, score):
        key = f"{APP_PREFIX}.{game_name}_best"
        current = state[f"{game_name}_best"]
        if score > current:
            state[f"{game_name}_best"] = score
            try:
                await prefs.set(key, score)
            except Exception as ex:
                print("Could not save local record:", ex)
            refresh_home_records()

    # ---------- کنترل جهت مشترک ----------

    def direction_pad(callback):
        return ft.Column(
            controls=[
                ft.Row(
                    controls=[small_button(lambda e: callback("up"), angle=0)],
                    alignment=ft.MainAxisAlignment.CENTER,
                ),
                ft.Row(
                    controls=[
                        small_button(lambda e: callback("left"), angle=-pi / 2),
                        small_button(lambda e: callback("down"), angle=pi),
                        small_button(lambda e: callback("right"), angle=pi / 2),
                    ],
                    alignment=ft.MainAxisAlignment.CENTER,
                    spacing=9,
                ),
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=7,
        )

    def on_keyboard(e: ft.KeyboardEvent):
        key = (e.key or "").lower().strip()
        direction = {
            "arrow up": "up", "arrowup": "up", "w": "up",
            "arrow down": "down", "arrowdown": "down", "s": "down",
            "arrow left": "left", "arrowleft": "left", "a": "left",
            "arrow right": "right", "arrowright": "right", "d": "right",
        }.get(key)
        if not direction:
            return
        if state["screen"] == "snake":
            change_snake_direction(direction)
        elif state["screen"] == "maze":
            move_maze(direction)

    page.on_keyboard_event = on_keyboard

    # ---------- بازی مار: حرکت نرم با انیمیشن موقعیت ----------

    SNAKE_SIZE = 12
    SNAKE_CELL = 22
    SNAKE_GAP = 3
    SNAKE_PITCH = SNAKE_CELL + SNAKE_GAP
    SNAKE_BOARD_SIZE = (SNAKE_SIZE - 1) * SNAKE_PITCH + SNAKE_CELL

    snake_stack = None
    snake_grid_canvas = None
    snake_food_sprite = None
    snake_segment_sprites = []
    snake_score_label = None
    snake_rendered_direction = None
    snake_rendered_count = 0
    snake_rendered_food = None
    snake_status_label = None
    snake_actions = None

    def snake_paint(color, stroke_width=None):
        if stroke_width is None:
            return ft.Paint(color=color, style=ft.PaintingStyle.FILL)
        return ft.Paint(color=color, stroke_width=stroke_width, style=ft.PaintingStyle.STROKE)

    def spawn_snake_food():
        occupied = set(state["snake_body"])
        free = [(x, y) for y in range(SNAKE_SIZE) for x in range(SNAKE_SIZE) if (x, y) not in occupied]
        state["snake_food"] = random.choice(free) if free else None

    def snake_head_shapes(direction):
        # سر مار با فرم پوزه، دو چشم، سوراخ بینی و زبان دوشاخه رسم می‌شود.
        features = {
            "right": {
                "snout": (16.5, 11), "eyes": ((9.5, 6.3), (9.5, 15.7)),
                "pupils": ((10.5, 6.3), (10.5, 15.7)), "nostrils": ((19, 9.5), (19, 12.5)),
                "tongue": ((20, 11), (22, 9.2), (22, 12.8)), "shine": (7, 5),
            },
            "left": {
                "snout": (5.5, 11), "eyes": ((12.5, 6.3), (12.5, 15.7)),
                "pupils": ((11.5, 6.3), (11.5, 15.7)), "nostrils": ((3, 9.5), (3, 12.5)),
                "tongue": ((2, 11), (0, 9.2), (0, 12.8)), "shine": (15, 5),
            },
            "up": {
                "snout": (11, 5.5), "eyes": ((6.3, 12.5), (15.7, 12.5)),
                "pupils": ((6.3, 11.5), (15.7, 11.5)), "nostrils": ((9.5, 3), (12.5, 3)),
                "tongue": ((11, 2), (9.2, 0), (12.8, 0)), "shine": (5, 15),
            },
            "down": {
                "snout": (11, 16.5), "eyes": ((6.3, 9.5), (15.7, 9.5)),
                "pupils": ((6.3, 10.5), (15.7, 10.5)), "nostrils": ((9.5, 19), (12.5, 19)),
                "tongue": ((11, 20), (9.2, 22), (12.8, 22)), "shine": (5, 7),
            },
        }[direction]
        shapes = [
            cv.Circle(x=11, y=11, radius=9.3, paint=snake_paint("#15803D")),
            cv.Circle(x=features["snout"][0], y=features["snout"][1], radius=4.4, paint=snake_paint("#22C55E")),
            cv.Circle(x=features["shine"][0], y=features["shine"][1], radius=2.1, paint=snake_paint("#86EFAC")),
        ]
        for eye, pupil in zip(features["eyes"], features["pupils"]):
            shapes.append(cv.Circle(x=eye[0], y=eye[1], radius=2.25, paint=snake_paint("#FFFFFF")))
            shapes.append(cv.Circle(x=pupil[0], y=pupil[1], radius=1.05, paint=snake_paint("#052E16")))
        for nostril in features["nostrils"]:
            shapes.append(cv.Circle(x=nostril[0], y=nostril[1], radius=0.75, paint=snake_paint("#14532D")))
        shapes.extend([
            cv.Line(x1=features["tongue"][0][0], y1=features["tongue"][0][1], x2=features["tongue"][1][0], y2=features["tongue"][1][1], paint=snake_paint("#FB7185", 1.4)),
            cv.Line(x1=features["tongue"][0][0], y1=features["tongue"][0][1], x2=features["tongue"][2][0], y2=features["tongue"][2][1], paint=snake_paint("#FB7185", 1.4)),
        ])
        return shapes

    def snake_body_shapes(index):
        base = "#22C55E" if index % 2 == 0 else "#16A34A"
        return [
            cv.Circle(x=11, y=11, radius=8.7, paint=snake_paint(base)),
            cv.Circle(x=8, y=7, radius=2.0, paint=snake_paint("#86EFAC")),
            cv.Line(x1=6, y1=15, x2=16, y2=15, paint=snake_paint("#15803D", 1.0)),
        ]

    def snake_apple_shapes():
        return [
            cv.Circle(x=8.5, y=13.0, radius=5.8, paint=snake_paint("#EF4444")),
            cv.Circle(x=14.0, y=13.0, radius=5.8, paint=snake_paint("#DC2626")),
            cv.Line(x1=11.2, y1=7.8, x2=12.4, y2=3.0, paint=snake_paint("#92400E", 1.8)),
            cv.Circle(x=15.0, y=5.2, radius=3.1, paint=snake_paint("#4ADE80")),
            cv.Circle(x=6.7, y=10.3, radius=1.5, paint=snake_paint("#FCA5A5")),
        ]

    def make_snake_sprite(shapes, x, y, animation_ms=165):
        return ft.Container(
            content=cv.Canvas(width=SNAKE_CELL, height=SNAKE_CELL, shapes=shapes),
            width=SNAKE_CELL,
            height=SNAKE_CELL,
            left=x * SNAKE_PITCH,
            top=y * SNAKE_PITCH,
            animate_position=animation_ms,
        )

    def render_snake():
        nonlocal snake_rendered_direction, snake_rendered_count, snake_rendered_food
        body = state["snake_body"]
        if snake_stack is None:
            return

        old_count = len(snake_segment_sprites)
        while len(snake_segment_sprites) < len(body):
            index = len(snake_segment_sprites)
            x, y = body[index]
            shapes = snake_head_shapes(state["snake_direction"]) if index == 0 else snake_body_shapes(index)
            snake_segment_sprites.append(make_snake_sprite(shapes, x, y))
        while len(snake_segment_sprites) > len(body):
            snake_segment_sprites.pop()

        # فهرست کنترل‌های Stack فقط هنگام بلندتر یا کوتاه‌تر شدن مار تغییر می‌کند.
        if old_count != len(snake_segment_sprites) or snake_rendered_count != len(snake_segment_sprites):
            snake_stack.controls = [snake_grid_canvas, snake_food_sprite] + snake_segment_sprites
            snake_rendered_count = len(snake_segment_sprites)

        # شکل سر فقط هنگام تغییر جهت دوباره ساخته می‌شود؛ شکل بدن ثابت می‌ماند.
        if body and snake_rendered_direction != state["snake_direction"]:
            snake_segment_sprites[0].content.shapes = snake_head_shapes(state["snake_direction"])
            snake_rendered_direction = state["snake_direction"]

        for sprite, (x, y) in zip(snake_segment_sprites, body):
            sprite.left = x * SNAKE_PITCH
            sprite.top = y * SNAKE_PITCH

        food = state["snake_food"]
        if food is not None:
            if food != snake_rendered_food:
                fx, fy = food
                snake_food_sprite.left = fx * SNAKE_PITCH
                snake_food_sprite.top = fy * SNAKE_PITCH
                snake_rendered_food = food
            snake_food_sprite.visible = True
        else:
            snake_food_sprite.visible = False
            snake_rendered_food = None

        if snake_score_label:
            score_text = f"امتیاز: {state['snake_score']}    |    رکورد: {state['snake_best']}"
            if snake_score_label.value != score_text:
                snake_score_label.value = score_text
        page.update()

    def change_snake_direction(direction):
        opposites = {"up": "down", "down": "up", "left": "right", "right": "left"}
        if direction != opposites.get(state["snake_next_direction"]):
            state["snake_next_direction"] = direction

    def finish_snake(message):
        state["snake_running"] = False
        if snake_status_label:
            snake_status_label.value = message
            snake_status_label.color = "#FDE68A"
        if snake_actions:
            snake_actions.controls = [make_button("↻  بازی مجدد", "#15803D", start_snake, width=220)]
        page.update()
        page.run_task(save_record, "snake", state["snake_score"])

    async def snake_loop():
        # حرکت مار با حداقل تغییرات گرافیکی در هر تکرار رسم می‌شود.
        while state["snake_running"] and state["screen"] == "snake":
            await asyncio.sleep(0.19)
            if not state["snake_running"] or state["screen"] != "snake":
                break

            state["snake_direction"] = state["snake_next_direction"]
            x, y = state["snake_body"][0]
            direction = state["snake_direction"]
            if direction == "up":
                y -= 1
            elif direction == "down":
                y += 1
            elif direction == "left":
                x -= 1
            else:
                x += 1

            new_head = (x, y)
            food = state["snake_food"]
            eating = new_head == food
            collision_body = state["snake_body"] if eating else state["snake_body"][:-1]

            if x < 0 or y < 0 or x >= SNAKE_SIZE or y >= SNAKE_SIZE or new_head in collision_body:
                finish_snake("بازی تموم شد! امتیازت ثبت شد.")
                break

            state["snake_body"].insert(0, new_head)
            if eating:
                state["snake_score"] += 10
                spawn_snake_food()
                if state["snake_food"] is None:
                    finish_snake("عالیه! تمام صفحه رو پر کردی!")
                    break
            else:
                state["snake_body"].pop()
            render_snake()

    def start_snake(e=None):
        nonlocal snake_stack, snake_grid_canvas, snake_food_sprite, snake_segment_sprites
        nonlocal snake_score_label, snake_status_label, snake_actions
        nonlocal snake_rendered_direction, snake_rendered_count, snake_rendered_food
        state["snake_running"] = False
        state["maze_running"] = False
        state["screen"] = "snake"
        state["snake_score"] = 0
        state["snake_direction"] = "right"
        state["snake_next_direction"] = "right"
        state["snake_body"] = [(4, 6), (3, 6), (2, 6)]
        spawn_snake_food()

        snake_segment_sprites = []
        snake_rendered_direction = None
        snake_rendered_count = 0
        snake_rendered_food = None
        snake_score_label = app_text("امتیاز: 0", 15, "#FDE68A", True)
        snake_status_label = app_text("با کلیدهای جهت‌نما یا دکمه‌ها حرکت کن", 12, "#A7B5CC")
        snake_actions = ft.Row(alignment=ft.MainAxisAlignment.CENTER, wrap=True, spacing=10)

        grid_shapes = [cv.Rect(x=0, y=0, width=SNAKE_BOARD_SIZE, height=SNAKE_BOARD_SIZE, paint=snake_paint("#081326"))]
        for gy in range(SNAKE_SIZE):
            for gx in range(SNAKE_SIZE):
                px, py = gx * SNAKE_PITCH, gy * SNAKE_PITCH
                grid_shapes.append(cv.Rect(x=px, y=py, width=SNAKE_CELL, height=SNAKE_CELL, border_radius=5, paint=snake_paint("#101D32")))
                grid_shapes.append(cv.Rect(x=px + 1, y=py + 1, width=SNAKE_CELL - 2, height=1.2, border_radius=1, paint=snake_paint("#1E3450")))
        snake_grid_canvas = cv.Canvas(width=SNAKE_BOARD_SIZE, height=SNAKE_BOARD_SIZE, shapes=grid_shapes)
        food_x, food_y = state["snake_food"]
        snake_food_sprite = make_snake_sprite(snake_apple_shapes(), food_x, food_y, 0)
        snake_stack = ft.Stack(
            controls=[snake_grid_canvas, snake_food_sprite],
            width=SNAKE_BOARD_SIZE,
            height=SNAKE_BOARD_SIZE,
        )
        board = ft.Container(
            content=snake_stack,
            padding=10,
            bgcolor="#050B16",
            border=ft.Border.all(2, "#557A53"),
            border_radius=18,
            shadow=ft.BoxShadow(blur_radius=22, color="#66000000", offset=ft.Offset(0, 8)),
        )

        content = ft.Column(
            controls=[
                top_bar("🐍 مار بازی", "سیب‌ها رو جمع کن و به دیوار یا بدن خودت برخورد نکن."),
                snake_score_label,
                board,
                direction_pad(change_snake_direction),
                snake_status_label,
                snake_actions,
                back_button(),
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=13,
        )
        page.clean()
        page.add(ft.Container(content=panel(content), alignment=ft.Alignment.CENTER, expand=True))
        render_snake()
        state["snake_running"] = True
        page.run_task(snake_loop)

    # ---------- بازی پک‌من: ده مرحله با حرکت نرم ----------

    MAZE_BASE_W = 17
    MAZE_BASE_H = 15
    MAZE_MAX_LEVEL = 10
    GHOST_COLORS = ["#F87171", "#60A5FA", "#F0ABFC", "#FB923C"]

    maze_board_holder = None
    maze_static_canvas = None
    maze_items_canvas = None
    maze_player_sprite = None
    maze_last_player_visual = None
    maze_last_frightened = None
    maze_distance_cache = {}
    maze_ghost_sprites = []
    maze_tile_px = 18.0
    maze_score_label = None
    maze_status_label = None
    maze_actions = None
    maze_lives_label = None
    maze_level_label = None

    def maze_wall(x, y):
        maze_map = state["maze_map"]
        return (
            x < 0 or y < 0 or y >= len(maze_map)
            or x >= len(maze_map[0]) or maze_map[y][x] == "#"
        )

    def maze_neighbors(position):
        x, y = position
        result = []
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            if not maze_wall(nx, ny):
                result.append((nx, ny))
        return result

    def nearest_floor(target, excluded=None):
        excluded = excluded or set()
        width = state["maze_width"]
        height = state["maze_height"]
        floors = [
            (x, y)
            for y in range(height)
            for x in range(width)
            if not maze_wall(x, y) and (x, y) not in excluded
        ]
        if not floors:
            return (1, 1)
        return min(floors, key=lambda p: abs(p[0] - target[0]) + abs(p[1] - target[1]))

    def generate_maze(level):
        # نقشه جدید یعنی مسیرهای قبلی دیگر معتبر نیستند.
        maze_distance_cache.clear()
        # هر مرحله بزرگ‌تر می‌شود؛ DFS مسیرهای پیوسته می‌سازد و چند حلقه هم اضافه می‌شود.
        width = MAZE_BASE_W + (level - 1) * 2
        height = MAZE_BASE_H + (level - 1) * 2
        grid = [["#" for _ in range(width)] for _ in range(height)]
        start = (1, 1)
        grid[1][1] = "."
        stack = [start]
        while stack:
            x, y = stack[-1]
            choices = []
            for dx, dy in [(0, -2), (0, 2), (-2, 0), (2, 0)]:
                nx, ny = x + dx, y + dy
                if 1 <= nx < width - 1 and 1 <= ny < height - 1 and grid[ny][nx] == "#":
                    choices.append((nx, ny, dx, dy))
            if choices:
                nx, ny, dx, dy = random.choice(choices)
                grid[y + dy // 2][x + dx // 2] = "."
                grid[ny][nx] = "."
                stack.append((nx, ny))
            else:
                stack.pop()

        possible_loops = []
        for y in range(1, height - 1):
            for x in range(1, width - 1):
                if grid[y][x] != "#":
                    continue
                horizontal = grid[y][x - 1] == "." and grid[y][x + 1] == "."
                vertical = grid[y - 1][x] == "." and grid[y + 1][x] == "."
                if horizontal or vertical:
                    possible_loops.append((x, y))
        random.shuffle(possible_loops)
        loop_count = min(len(possible_loops), int(len(possible_loops) * (0.07 + level * 0.012)))
        for x, y in possible_loops[:loop_count]:
            grid[y][x] = "."

        state["maze_width"] = width
        state["maze_height"] = height
        state["maze_map"] = ["".join(row) for row in grid]

        # چهار محل شروع ارواح نزدیک گوشه‌ها انتخاب می‌شوند؛ همه در مسیرهای قابل‌دسترسی‌اند.
        corner_targets = [
            (width - 2, 1),
            (1, height - 2),
            (width - 2, height - 2),
            (width // 2, height // 2),
        ]
        excluded = {start}
        ghost_starts = []
        for target in corner_targets:
            position = nearest_floor(target, excluded)
            ghost_starts.append(position)
            excluded.add(position)

        state["maze_player"] = start
        state["maze_direction"] = "right"
        state["maze_next_direction"] = "right"
        state["maze_ghosts"] = ghost_starts[:]
        state["maze_ghost_previous"] = [None] * len(ghost_starts)
        state["maze_ghost_corners"] = [nearest_floor(t) for t in corner_targets]
        state["maze_dots"] = {
            (x, y)
            for y in range(height)
            for x in range(width)
            if grid[y][x] == "." and (x, y) != start and (x, y) not in set(ghost_starts)
        }
        power_targets = [(width - 2, 1), (1, height - 2), (width - 2, height - 2), (1, 1 + height // 2)]
        power_tiles = set()
        for target in power_targets:
            position = nearest_floor(target, {start} | set(ghost_starts) | power_tiles)
            if position not in {start} and position not in set(ghost_starts):
                power_tiles.add(position)
                state["maze_dots"].discard(position)
        state["maze_power_tiles"] = power_tiles
        state["maze_power_ticks"] = 0

    def maze_distance_map(target):
        target = nearest_floor(target)
        cached = maze_distance_cache.get(target)
        if cached is not None:
            return cached

        distances = {target: 0}
        queue = deque([target])
        while queue:
            current = queue.popleft()
            for neighbor in maze_neighbors(current):
                if neighbor not in distances:
                    distances[neighbor] = distances[current] + 1
                    queue.append(neighbor)

        # حافظه کش محدود می‌ماند تا در مرحله‌های بزرگ بیش از حد رشد نکند.
        if len(maze_distance_cache) >= 24:
            maze_distance_cache.pop(next(iter(maze_distance_cache)))
        maze_distance_cache[target] = distances
        return distances

    def maze_canvas_paint(color):
        return ft.Paint(color=color, style=ft.PaintingStyle.FILL)

    def build_maze_static_shapes():
        # دیوارها در طول بازی عوض نمی‌شوند؛ بنابراین فقط یک بار رسم می‌شوند.
        cell = maze_tile_px
        width = state["maze_width"]
        height = state["maze_height"]
        shapes = [cv.Rect(x=0, y=0, width=width * cell, height=height * cell, paint=maze_canvas_paint("#070D1B"))]
        for y, row in enumerate(state["maze_map"]):
            for x, tile in enumerate(row):
                if tile == "#":
                    px, py = x * cell, y * cell
                    shapes.append(cv.Rect(x=px + 0.6, y=py + 0.6, width=cell - 1.2, height=cell - 1.2, border_radius=cell * 0.22, paint=maze_canvas_paint("#173B75")))
                    shapes.append(cv.Line(x1=px + 2, y1=py + 2, x2=px + cell - 3, y2=py + 2, paint=ft.Paint(color="#4B78BC", stroke_width=1.1)))
                    shapes.append(cv.Line(x1=px + 2, y1=py + 2, x2=px + 2, y2=py + cell - 3, paint=ft.Paint(color="#315A98", stroke_width=1.0)))
        return shapes

    def build_maze_items_shapes():
        # آیتم‌ها از دیوارها جدا هستند تا با جمع شدن نقطه، دیوارهای کل نقشه بازسازی نشوند.
        cell = maze_tile_px
        shapes = []
        for x, y in state["maze_dots"]:
            cx, cy = (x + 0.5) * cell, (y + 0.5) * cell
            shapes.append(cv.Circle(x=cx, y=cy, radius=max(1.7, cell * 0.095), paint=maze_canvas_paint("#FDE68A")))
        for x, y in state["maze_power_tiles"]:
            cx, cy = (x + 0.5) * cell, (y + 0.5) * cell
            shapes.append(cv.Circle(x=cx, y=cy, radius=cell * 0.30, paint=maze_canvas_paint("#7C3AED")))
            shapes.append(cv.Circle(x=cx, y=cy, radius=cell * 0.17, paint=maze_canvas_paint("#FDE68A")))
        return shapes

    def pacman_sprite_shapes(direction, mouth_open):
        cell = maze_tile_px
        center = cell / 2
        radius = cell * 0.43
        shapes = [cv.Circle(x=center, y=center, radius=radius, paint=maze_canvas_paint("#FACC15"))]
        if mouth_open:
            gap = cell * 0.24
            points = {
                "right": ((cell, center - gap), (cell, center + gap)),
                "left": ((0, center - gap), (0, center + gap)),
                "up": ((center - gap, 0), (center + gap, 0)),
                "down": ((center - gap, cell), (center + gap, cell)),
            }[direction]
            shapes.append(cv.Path(elements=[cv.Path.MoveTo(x=center, y=center), cv.Path.LineTo(x=points[0][0], y=points[0][1]), cv.Path.LineTo(x=points[1][0], y=points[1][1]), cv.Path.Close()], paint=maze_canvas_paint("#070D1B")))
        # یک چشم کوچک باعث می‌شود جهت نگاه کاراکتر مشخص‌تر باشد.
        eye_position = {
            "right": (center + cell * 0.02, center - cell * 0.22),
            "left": (center - cell * 0.02, center - cell * 0.22),
            "up": (center + cell * 0.20, center - cell * 0.02),
            "down": (center + cell * 0.20, center + cell * 0.04),
        }[direction]
        shapes.append(cv.Circle(x=eye_position[0], y=eye_position[1], radius=max(1.1, cell * 0.055), paint=maze_canvas_paint("#7C4A05")))
        return shapes

    def ghost_sprite_shapes(index, frightened=False):
        # روح‌ها شکل گرافیکی تازه‌ای دارند: سر گنبدی، دامن موج‌دار و چشم‌های سفید.
        cell = maze_tile_px
        color = "#60A5FA" if frightened else GHOST_COLORS[index]
        x0, y0 = cell * 0.08, cell * 0.10
        width = cell * 0.84
        shapes = [
            cv.Circle(x=cell * 0.50, y=cell * 0.43, radius=cell * 0.40, paint=maze_canvas_paint(color)),
            cv.Rect(x=x0, y=cell * 0.40, width=width, height=cell * 0.36, paint=maze_canvas_paint(color)),
            cv.Circle(x=cell * 0.22, y=cell * 0.76, radius=cell * 0.15, paint=maze_canvas_paint(color)),
            cv.Circle(x=cell * 0.50, y=cell * 0.76, radius=cell * 0.15, paint=maze_canvas_paint(color)),
            cv.Circle(x=cell * 0.78, y=cell * 0.76, radius=cell * 0.15, paint=maze_canvas_paint(color)),
        ]
        eye_color = "#E0F2FE" if frightened else "#FFFFFF"
        pupil_color = "#1D4ED8" if frightened else "#1E3A8A"
        for ex in (cell * 0.36, cell * 0.64):
            shapes.append(cv.Circle(x=ex, y=cell * 0.43, radius=cell * 0.15, paint=maze_canvas_paint(eye_color)))
            shapes.append(cv.Circle(x=ex + cell * 0.035, y=cell * 0.45, radius=cell * 0.065, paint=maze_canvas_paint(pupil_color)))
        if frightened:
            shapes.append(cv.Circle(x=cell * 0.5, y=cell * 0.72, radius=cell * 0.055, paint=maze_canvas_paint("#0F2A5B")))
        return shapes

    def create_maze_board():
        nonlocal maze_static_canvas, maze_items_canvas, maze_player_sprite, maze_ghost_sprites, maze_tile_px
        nonlocal maze_last_player_visual, maze_last_frightened
        maze_last_player_visual = None
        maze_last_frightened = None
        width = state["maze_width"]
        height = state["maze_height"]
        viewport_width = page.width or 560
        available_width = max(280.0, min(520.0, viewport_width - 38))
        maze_tile_px = max(8.0, min(19.0, available_width / width, 520.0 / height))
        board_width = width * maze_tile_px
        board_height = height * maze_tile_px
        maze_static_canvas = cv.Canvas(width=board_width, height=board_height, shapes=build_maze_static_shapes())
        maze_items_canvas = cv.Canvas(width=board_width, height=board_height, shapes=build_maze_items_shapes())
        maze_player_sprite = ft.Container(
            content=cv.Canvas(width=maze_tile_px, height=maze_tile_px, shapes=pacman_sprite_shapes("right", True)),
            width=maze_tile_px,
            height=maze_tile_px,
            left=maze_tile_px,
            top=maze_tile_px,
            animate_position=180,
        )
        maze_ghost_sprites = []
        ghost_controls = []
        for index, position in enumerate(state["maze_ghosts"]):
            sprite = ft.Container(
                content=cv.Canvas(width=maze_tile_px, height=maze_tile_px, shapes=ghost_sprite_shapes(index)),
                width=maze_tile_px,
                height=maze_tile_px,
                left=position[0] * maze_tile_px,
                top=position[1] * maze_tile_px,
                animate_position=180,
            )
            maze_ghost_sprites.append(sprite)
            ghost_controls.append(sprite)
        player_x, player_y = state["maze_player"]
        maze_player_sprite.left = player_x * maze_tile_px
        maze_player_sprite.top = player_y * maze_tile_px
        board_stack = ft.Stack(
            controls=[maze_static_canvas, maze_items_canvas] + ghost_controls + [maze_player_sprite],
            width=board_width,
            height=board_height,
        )
        return ft.Container(
            content=board_stack,
            padding=7,
            bgcolor="#050A14",
            border=ft.Border.all(2, "#45679B"),
            border_radius=16,
            shadow=ft.BoxShadow(blur_radius=22, color="#77000000", offset=ft.Offset(0, 8)),
        )

    def update_maze_static_canvas():
        # فقط لایه نقطه‌ها به‌روزرسانی می‌شود؛ لایه سنگین دیوارها ثابت می‌ماند.
        if maze_items_canvas:
            maze_items_canvas.shapes = build_maze_items_shapes()

    def render_maze(animation_ms=None):
        nonlocal maze_last_player_visual, maze_last_frightened
        if maze_player_sprite:
            px, py = state["maze_player"]
            if animation_ms is not None and maze_player_sprite.animate_position != animation_ms:
                maze_player_sprite.animate_position = animation_ms
                for sprite in maze_ghost_sprites:
                    sprite.animate_position = animation_ms
            maze_player_sprite.left = px * maze_tile_px
            maze_player_sprite.top = py * maze_tile_px

            player_visual = (state["maze_direction"], state["maze_mouth_open"])
            if player_visual != maze_last_player_visual:
                maze_player_sprite.content.shapes = pacman_sprite_shapes(*player_visual)
                maze_last_player_visual = player_visual

        frightened = state["maze_power_ticks"] > 0
        if frightened != maze_last_frightened:
            for index, sprite in enumerate(maze_ghost_sprites):
                sprite.content.shapes = ghost_sprite_shapes(index, frightened)
            maze_last_frightened = frightened

        for index, sprite in enumerate(maze_ghost_sprites):
            if index < len(state["maze_ghosts"]):
                gx, gy = state["maze_ghosts"][index]
                sprite.left = gx * maze_tile_px
                sprite.top = gy * maze_tile_px

        if maze_score_label:
            score_text = f"امتیاز: {state['maze_score']}   |   رکورد: {state['maze_best']}"
            if maze_score_label.value != score_text:
                maze_score_label.value = score_text
        if maze_lives_label:
            lives_text = "❤️ " * state["maze_lives"] if state["maze_lives"] > 0 else "بدون جان باقی‌مانده"
            if maze_lives_label.value != lives_text:
                maze_lives_label.value = lives_text
        if maze_level_label:
            level_text = f"مرحله {state['maze_level']} از {MAZE_MAX_LEVEL}"
            if maze_level_label.value != level_text:
                maze_level_label.value = level_text
        page.update()

    def request_maze_direction(direction):
        if state["screen"] != "maze" or state["maze_over"]:
            return
        if not state["maze_started"]:
            dx, dy = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}[direction]
            px, py = state["maze_player"]
            if maze_wall(px + dx, py + dy):
                if maze_status_label:
                    maze_status_label.value = "این مسیر بسته است؛ یک جهت دیگر را انتخاب کن."
                    maze_status_label.color = "#FBBF24"
                page.update()
                return
            state["maze_started"] = True
            state["maze_running"] = True
            if maze_status_label:
                maze_status_label.value = "شروع شد! نقطه‌ها را جمع کن و از ارواح دوری کن."
                maze_status_label.color = "#A7B5CC"
            page.run_task(maze_loop)
        state["maze_next_direction"] = direction

    def move_maze(direction):
        request_maze_direction(direction)

    def move_ghosts():
        px, py = state["maze_player"]
        player = state["maze_player"]
        level = state["maze_level"]
        scatter_mode = (state["maze_ticks"] % max(48, 150 - level * 5)) < 30
        new_ghosts = []
        new_previous = []
        red_position = state["maze_ghosts"][0] if state["maze_ghosts"] else player
        for index, ghost in enumerate(state["maze_ghosts"]):
            options = maze_neighbors(ghost)
            previous = state["maze_ghost_previous"][index] if index < len(state["maze_ghost_previous"]) else None
            if len(options) > 1 and previous in options:
                options = [position for position in options if position != previous]
            if not options:
                new_ghosts.append(ghost)
                new_previous.append(previous)
                continue
            if state["maze_power_ticks"] > 0:
                distances_from_player = {position: abs(position[0] - px) + abs(position[1] - py) for position in options}
                farthest = max(distances_from_player.values())
                best_options = [position for position in options if distances_from_player[position] == farthest]
                choice = random.choice(best_options)
            elif scatter_mode:
                target = state["maze_ghost_corners"][index]
                distances = maze_distance_map(target)
                best_distance = min(distances.get(position, 9999) for position in options)
                best_options = [position for position in options if distances.get(position, 9999) == best_distance]
                choice = random.choice(best_options)
            else:
                # هر روح سبک رفتاری متفاوتی دارد؛ گاهی بازیکن را گم می‌کند و مستقیم تعقیب نمی‌کند.
                if index == 0:
                    target = player
                elif index == 1:
                    direction_steps = {"up": (0, -3), "down": (0, 3), "left": (-3, 0), "right": (3, 0)}
                    dx, dy = direction_steps[state["maze_direction"]]
                    target = (px + dx, py + dy)
                elif index == 2:
                    target = (px + 2 * (px - red_position[0]), py + 2 * (py - red_position[1]))
                else:
                    distance_to_player = abs(ghost[0] - px) + abs(ghost[1] - py)
                    target = state["maze_ghost_corners"][index] if distance_to_player < 7 else player
                distances = maze_distance_map(target)
                best_distance = min(distances.get(position, 9999) for position in options)
                best_options = [position for position in options if distances.get(position, 9999) == best_distance]
                choice = random.choice(options) if random.random() < 0.18 else random.choice(best_options)
            new_ghosts.append(choice)
            new_previous.append(ghost)
        state["maze_ghosts"] = new_ghosts
        state["maze_ghost_previous"] = new_previous

    def reset_maze_positions():
        state["maze_player"] = (1, 1)
        state["maze_direction"] = "right"
        state["maze_next_direction"] = "right"
        state["maze_ghosts"] = state.get("maze_ghost_starts", []).copy()
        state["maze_ghost_previous"] = [None] * len(state["maze_ghosts"])

    def handle_maze_collision():
        player = state["maze_player"]
        hit_indices = [i for i, ghost in enumerate(state["maze_ghosts"]) if ghost == player]
        if not hit_indices:
            return False
        if state["maze_power_ticks"] > 0:
            for index in hit_indices:
                state["maze_score"] += 200
                state["maze_ghosts"][index] = state["maze_ghost_starts"][index]
                state["maze_ghost_previous"][index] = None
            render_maze()
            return False
        state["maze_lives"] -= 1
        if state["maze_lives"] <= 0:
            finish_maze("ارواح گیرت انداختند! بازی تمام شد.")
            return True
        reset_maze_positions()
        if maze_status_label:
            maze_status_label.value = "یکی از جان‌ها کم شد؛ مسیرت را عوض کن!"
            maze_status_label.color = "#FB7185"
        render_maze()
        return False

    def finish_maze(message):
        state["maze_over"] = True
        state["maze_running"] = False
        if maze_status_label:
            maze_status_label.value = message
            maze_status_label.color = "#FDE68A"
        if maze_actions:
            maze_actions.controls = [make_button("↻  بازی مجدد", "#15803D", start_maze, width=220)]
        page.update()
        page.run_task(save_record, "maze", state["maze_score"])

    def load_maze_level(level):
        generate_maze(level)
        state["maze_ghost_starts"] = state["maze_ghosts"].copy()
        if maze_level_label:
            maze_level_label.value = f"مرحله {level} از {MAZE_MAX_LEVEL}"
        if maze_board_holder:
            maze_board_holder.content = create_maze_board()
        render_maze()

    def advance_maze_level():
        if state["maze_level"] >= MAZE_MAX_LEVEL:
            finish_maze("تبریک! هر ۱۰ مرحله را کامل کردی! 🏆")
            return
        next_level = state["maze_level"] + 1
        state["maze_level"] = next_level
        state["maze_lives"] = 3
        load_maze_level(next_level)
        if maze_status_label:
            maze_status_label.value = f"مرحله {next_level} شروع شد؛ هزارتو بزرگ‌تر و ارواح سریع‌تر شدند!"
            maze_status_label.color = "#A7F3D0"
        page.update()

    async def maze_loop():
        directions = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
        while state["maze_running"] and state["screen"] == "maze" and not state["maze_over"]:
            level = state["maze_level"]
            step_seconds = max(0.105, 0.215 - (level - 1) * 0.0105)
            animation_ms = max(60, int(step_seconds * 0.88 * 1000))
            state["maze_ticks"] += 1
            state["maze_mouth_open"] = not state["maze_mouth_open"]

            px, py = state["maze_player"]
            queued_dx, queued_dy = directions[state["maze_next_direction"]]
            if not maze_wall(px + queued_dx, py + queued_dy):
                state["maze_direction"] = state["maze_next_direction"]
            dx, dy = directions[state["maze_direction"]]
            next_position = (px + dx, py + dy)
            if not maze_wall(*next_position):
                state["maze_player"] = next_position

            collected = False
            if state["maze_player"] in state["maze_dots"]:
                state["maze_dots"].remove(state["maze_player"])
                state["maze_score"] += 10
                collected = True
            if state["maze_player"] in state["maze_power_tiles"]:
                state["maze_power_tiles"].remove(state["maze_player"])
                state["maze_score"] += 50
                state["maze_power_ticks"] = 32 + level
                collected = True
                if maze_status_label:
                    maze_status_label.value = "قدرت ویژه فعال شد؛ ارواح از تو فرار می‌کنند!"
                    maze_status_label.color = "#60A5FA"

            ghost_move_every = max(1, 3 - (level - 1) // 4)
            if state["maze_ticks"] % ghost_move_every == 0:
                move_ghosts()
            if state["maze_power_ticks"] > 0:
                state["maze_power_ticks"] -= 1

            if collected:
                update_maze_static_canvas()
            render_maze(animation_ms)
            await asyncio.sleep(step_seconds)

            if handle_maze_collision():
                break
            if not state["maze_dots"] and not state["maze_power_tiles"] and not state["maze_over"]:
                advance_maze_level()
                if state["maze_over"]:
                    break
                continue

    def start_maze(e=None):
        state["snake_running"] = False
        state["screen"] = "maze"
        state["maze_score"] = 0
        state["maze_lives"] = 3
        state["maze_over"] = False
        state["maze_running"] = False
        state["maze_started"] = False
        state["maze_ticks"] = 0
        state["maze_level"] = 1
        generate_maze(1)
        state["maze_ghost_starts"] = state["maze_ghosts"].copy()

        nonlocal maze_board_holder, maze_score_label, maze_status_label, maze_actions, maze_lives_label, maze_level_label
        maze_score_label = app_text("امتیاز: 0", 15, "#FDE68A", True)
        maze_lives_label = app_text("❤️ ❤️ ❤️", 15, "#FB7185", True)
        maze_level_label = app_text("مرحله ۱ از ۱۰", 14, "#38BDF8", True)
        maze_status_label = app_text("برای شروع، یک جهت را انتخاب کن.", 12, "#A7B5CC")
        maze_actions = ft.Row(alignment=ft.MainAxisAlignment.CENTER, wrap=True, spacing=10)
        maze_board_holder = ft.Container(content=create_maze_board(), alignment=ft.Alignment.CENTER)

        content = ft.Column(
            controls=[
                top_bar("👾 پک‌من", "ده مرحله؛ هر مرحله بزرگ‌تر و دشوارتر"),
                maze_level_label,
                maze_score_label,
                maze_lives_label,
                maze_board_holder,
                direction_pad(move_maze),
                maze_status_label,
                maze_actions,
                back_button(),
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=10,
        )
        page.clean()
        page.add(ft.Container(content=panel(content, padding=12), alignment=ft.Alignment.CENTER, expand=True))
        render_maze()
        page.update()

    # ---------- بازی حدس عدد ----------

    def show_guess_home(e=None):
        state["snake_running"] = False
        state["maze_running"] = False
        state["screen"] = "guess_home"
        page.clean()

        def difficulty_button(name, color, low, high, tries, difficulty):
            button = make_button(name, color, lambda e: start_guess(tries, (low, high), difficulty), width=145, height=48)
            return ft.Container(
                content=ft.Column(
                    controls=[button, app_text(number_range_text(low, high), 12, "#9AAAC4")],
                    horizontal_alignment=ft.CrossAxisAlignment.CENTER,
                    spacing=8,
                ),
                padding=12,
                bgcolor="#0C1628",
                border=ft.Border.all(1, "#405675"),
                border_radius=16,
                shadow=ft.BoxShadow(blur_radius=12, color="#44000000", offset=ft.Offset(0, 5)),
            )

        content = ft.Column(
            controls=[
                top_bar("🔢 حدس عدد", "درجه سختی را انتخاب کن و عدد مخفی را پیدا کن."),
                ft.Row(
                    controls=[
                        difficulty_button("راحت", "#15803D", 1, 10, 3, "راحت"),
                        difficulty_button("متوسط", "#B45309", 1, 100, 5, "متوسط"),
                        difficulty_button("سخت", "#B91C1C", 1, 1000, 10, "سخت"),
                    ],
                    alignment=ft.MainAxisAlignment.CENTER,
                    wrap=True,
                    spacing=10,
                    run_spacing=10,
                ),
                back_button(),
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=18,
        )
        page.add(ft.Container(content=panel(content), alignment=ft.Alignment.CENTER, expand=True))
        page.update()

    def start_guess(tries, guess_range, difficulty):
        state["screen"] = "guess"
        state["guess_tries"] = tries
        state["guess_start_tries"] = tries
        state["guess_range"] = guess_range
        state["guess_difficulty"] = difficulty
        state["guess_number"] = random.randint(guess_range[0], guess_range[1])
        state["guess_finished"] = False
        state["guess_typed"] = ""
        show_guess_game()

    def show_guess_game():
        page.clean()
        low, high = state["guess_range"]
        result_label = ft.Text("", size=15, color="#CBD5E1", weight=ft.FontWeight.BOLD, text_align=ft.TextAlign.CENTER, font_family_fallback=["Noto Color Emoji"])
        tries_label = app_text(str(state["guess_tries"]), 20, "#FBBF24", True)
        action_area = ft.Row(alignment=ft.MainAxisAlignment.CENTER, wrap=True, spacing=10)

        def save_guess(e):
            state["guess_typed"] = e.control.value

        async def play_guess(e=None):
            async def refocus_input():
                if not state["guess_finished"] and not guess_input.disabled:
                    try:
                        await guess_input.focus()
                    except Exception:
                        pass

            if state["guess_finished"]:
                return
            try:
                guess = int((state["guess_typed"] or "").strip())
                if not (low <= guess <= high):
                    result_label.value = f"عدد باید بین {number_range_text(low, high)} باشد."
                    result_label.color = "#FB7185"
                    page.update()
                    await refocus_input()
                    return
            except (ValueError, TypeError):
                result_label.value = "لطفاً یک عدد معتبر وارد کن."
                result_label.color = "#FB7185"
                page.update()
                await refocus_input()
                return

            answer = state["guess_number"]
            if guess != answer:
                state["guess_tries"] -= 1
                tries_label.value = str(state["guess_tries"])
                if state["guess_tries"] == 0:
                    state["guess_finished"] = True
                    result_label.value = f"فرصت‌ها تمام شد! عدد مخفی {answer} بود."
                    result_label.color = "#FB7185"
                    guess_input.disabled = True
                    action_area.controls = [make_button("↻  بازی مجدد", "#15803D", lambda e: start_guess(state["guess_start_tries"], state["guess_range"], state["guess_difficulty"]), 240)]
                elif guess < answer:
                    result_label.value = f"عدد مخفی بزرگ‌تر است!\n{state['guess_tries']} فرصت باقی مانده."
                    result_label.color = "#FBBF24"
                else:
                    result_label.value = f"عدد مخفی کوچک‌تر است!\n{state['guess_tries']} فرصت باقی مانده."
                    result_label.color = "#FBBF24"
            else:
                state["guess_finished"] = True
                result_label.value = "آفرین! درست حدس زدی! 🎉"
                result_label.color = "#34D399"
                guess_input.disabled = True
                action_area.controls = [make_button("↻  بازی مجدد", "#15803D", lambda e: start_guess(state["guess_start_tries"], state["guess_range"], state["guess_difficulty"]), 240)]

            state["guess_typed"] = ""
            guess_input.value = ""
            page.update()
            await refocus_input()

        guess_input = ft.TextField(
            width=290,
            label="عدد مورد نظرت",
            text_align=ft.TextAlign.CENTER,
            keyboard_type=ft.KeyboardType.NUMBER,
            filled=True,
            bgcolor="#0B1220",
            color="#F8FAFC",
            cursor_color="#38BDF8",
            max_length=len(str(high)),
            autofocus=True,
            on_change=save_guess,
            on_submit=play_guess,
        )
        action_area.controls = [make_button("ثبت حدس", "#0369A1", play_guess, 240)]

        stats = ft.Row(
            controls=[
                ft.Container(content=ft.Column(controls=[app_text("درجه سختی", 11, "#9AAAC4"), app_text(state["guess_difficulty"], 17, "#38BDF8", True)], horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=6), bgcolor="#0C1628", padding=12, border_radius=14),
                ft.Container(content=ft.Column(controls=[app_text("محدوده اعداد", 11, "#9AAAC4"), app_text(number_range_text(low, high), 17, "#38BDF8", True)], horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=6), bgcolor="#0C1628", padding=12, border_radius=14),
                ft.Container(content=ft.Column(controls=[app_text("فرصت باقی‌مانده", 11, "#9AAAC4"), tries_label], horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=6), bgcolor="#0C1628", padding=12, border_radius=14),
            ],
            alignment=ft.MainAxisAlignment.CENTER,
            spacing=8,
            wrap=True,
            run_spacing=8,
        )

        content = ft.Column(
            controls=[
                top_bar("🔢 حدس عدد"),
                stats,
                guess_input,
                action_area,
                result_label,
                back_button(),
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=16,
        )
        page.add(ft.Container(content=panel(content), alignment=ft.Alignment.CENTER, expand=True))
        page.update()

    # شروع برنامه
    show_home()
    page.run_task(load_records)


ft.run(main, assets_dir="assets")
