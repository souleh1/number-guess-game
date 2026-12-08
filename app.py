
import random
import flet as ft


def main(page: ft.Page):
    page.title = "بازی حدس عدد"
    page.theme_mode = ft.ThemeMode.DARK
    page.bgcolor = "#0B1220"
    page.padding = 20
    page.horizontal_alignment = ft.CrossAxisAlignment.CENTER
    page.vertical_alignment = ft.MainAxisAlignment.CENTER

    game_data = {
        "x": None,
        "tries": 0,
        "guess_range": (1, 10),
        "difficulty": "",
        "finished": False,
        "typed_guess": ""
    }

    def make_text(value, size, color, bold=False):
        return ft.Text(value, size=size, color=color, weight=ft.FontWeight.BOLD if bold else ft.FontWeight.NORMAL, text_align=ft.TextAlign.CENTER)

    def make_card(content):
        return ft.Container(content=content, width=650, padding=30, bgcolor="#172337", border_radius=24)

    #====================================================
    # صفحه انتخاب درجه سختی

    def show_home():
        page.clean()

        def difficulty_button(name, color, low, high, tries, difficulty):
            btn = ft.Button(content=name, on_click=lambda e: start_game(tries, (low, high), difficulty), width=130, height=48, style=ft.ButtonStyle(bgcolor=color, color="white", elevation=0, padding=14, shape=ft.RoundedRectangleBorder(radius=12)))

            return ft.Container(content=ft.Column(controls=[btn, make_text(f"از {low} تا {high}", 13, "#94A3B8")], horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=12), bgcolor="#0D192B", border_radius=18, padding=16, width=165)

        buttons = ft.Row(
            controls=[
                difficulty_button("راحت", "#059669", 1, 10, 3, "راحت"),
                difficulty_button("متوسط", "#D97706", 1, 100, 5, "متوسط"),
                difficulty_button("سخت", "#DC2626", 1, 1000, 10, "سخت")
            ],
            alignment=ft.MainAxisAlignment.CENTER,
            spacing=14,
            run_spacing=14,
            wrap=True
        )

        content = ft.Column(
            controls=[
                make_text("NUMBER GUESS", 13, "#38BDF8", True),
                make_text("بازی حدس عدد", 30, "#F8FAFC", True),
                make_text("فکر می‌کنی می‌تونی عدد مخفی رو پیدا کنی؟", 14, "#94A3B8"),
                ft.Container(height=12),
                make_text("درجه سختی رو انتخاب کن", 19, "#38BDF8", True),
                buttons
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=18
        )

        page.add(
            ft.Container(
                content=make_card(content),
                alignment=ft.Alignment.CENTER,
                expand=True
            )
        )

        page.update()

    #====================================================
    # شروع بازی

    def start_game(tries, guess_range, difficulty):
        game_data["tries"] = tries
        game_data["guess_range"] = guess_range
        game_data["difficulty"] = difficulty
        game_data["x"] = random.randint(guess_range[0], guess_range[1])
        game_data["finished"] = False
        game_data["typed_guess"] = ""

        show_game()

    #====================================================
    # صفحه بازی

    def show_game():
        page.clean()

        low, high = game_data["guess_range"]

        result_label = ft.Text("", size=15, color="#CBD5E1", weight=ft.FontWeight.BOLD, text_align=ft.TextAlign.CENTER)
        tries_label = make_text(str(game_data["tries"]), 22, "#FBBF24", True)

        action_area = ft.Row(alignment=ft.MainAxisAlignment.CENTER)

        replay_btn = ft.Button(content="بازی مجدد", on_click=lambda e: show_home(), width=260, height=50, style=ft.ButtonStyle(bgcolor="#059669", color="white", elevation=0, shape=ft.RoundedRectangleBorder(radius=14)))

        # ذخیره عدد واردشده

        def save_guess(e):
            game_data["typed_guess"] = e.control.value

        # بررسی حدس

        def play(e):
            if game_data["finished"]:
                return

            try:
                guess = int(game_data["typed_guess"].strip())

                if not (low <= guess <= high):
                    result_label.value = f"عدد باید بین {low} و {high} باشد"
                    result_label.color = "#F87171"
                    page.update()
                    return

            except (ValueError, TypeError):
                result_label.value = "لطفاً یک عدد معتبر وارد کن"
                result_label.color = "#F87171"
                page.update()
                return

            x = game_data["x"]

            if guess != x:
                game_data["tries"] -= 1
                tries = game_data["tries"]

                tries_label.value = str(tries)

                if guess < x:
                    result_label.value = f"عدد مخفی بزرگ تر است!\n{tries} فرصت باقی مانده"
                else:
                    result_label.value = f"عدد مخفی کوچک تر است!\n{tries} فرصت باقی مانده"

                result_label.color = "#FBBF24"

                if tries == 0:
                    game_data["finished"] = True
                    result_label.value = f"فرصت ها تمام شد!\nعدد مخفی {x} بود"
                    result_label.color = "#F87171"
                    action_area.controls = [replay_btn]

            else:
                game_data["finished"] = True
                result_label.value = "آفرین! درست حدس زدی 🎉"
                result_label.color = "#34D399"
                action_area.controls = [replay_btn]

            game_data["typed_guess"] = ""
            guess_input.value = ""

            page.update()

        # ورودی عدد

        guess_input = ft.TextField(
            width=300,
            label="عدد مورد نظرت",
            hint_text="مثلاً 42",
            text_align=ft.TextAlign.CENTER,
            keyboard_type=ft.KeyboardType.NUMBER,
            filled=True,
            bgcolor="#0B1220",
            color="#F8FAFC",
            cursor_color="#38BDF8",
            max_length=len(str(high)),
            on_change=save_guess,
            on_submit=play
        )

        play_btn = ft.Button(content="ثبت حدس", on_click=play, width=260, height=50, style=ft.ButtonStyle(bgcolor="#0284C7", color="white", elevation=0, shape=ft.RoundedRectangleBorder(radius=14)))

        action_area.controls = [play_btn]

        # اطلاعات بازی

        def stat_box(title, value):
            return ft.Container(content=ft.Column(controls=[make_text(title, 12, "#94A3B8"), value], horizontal_alignment=ft.CrossAxisAlignment.CENTER, spacing=8), bgcolor="#0D192B", padding=15, border_radius=14, width=150)

        stats = ft.Row(
            controls=[
                stat_box("درجه سختی", make_text(game_data["difficulty"], 19, "#38BDF8", True)),
                stat_box("محدوده اعداد", make_text(f"{low} تا {high}", 19, "#38BDF8", True)),
                stat_box("فرصت باقی مانده", tries_label)
            ],
            alignment=ft.MainAxisAlignment.CENTER,
            spacing=10,
            run_spacing=10,
            wrap=True
        )

        content = ft.Column(
            controls=[
                make_text("NUMBER GUESS", 13, "#38BDF8", True),
                make_text("عدد رو حدس بزن!", 28, "#F8FAFC", True),
                make_text("یک عدد انتخاب کن و شانس خودت رو امتحان کن", 14, "#94A3B8"),
                ft.Container(height=8),
                stats,
                ft.Container(height=5),
                guess_input,
                action_area,
                result_label
            ],
            horizontal_alignment=ft.CrossAxisAlignment.CENTER,
            spacing=17
        )

        page.add(
            ft.Container(
                content=make_card(content),
                alignment=ft.Alignment.CENTER,
                expand=True
            )
        )

        page.update()

    #====================================================

    show_home()


ft.run(main)
