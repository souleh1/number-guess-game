(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const apiMeta = document.querySelector('meta[name="chess-api-base"]');
  const API_BASE = (apiMeta?.content || "").replace(/\/+$/, "");
  const tg = window.Telegram?.WebApp;
  const initData = tg?.initData || "";
  const unsafe = tg?.initDataUnsafe || {};
  const params = new URLSearchParams(window.location.search);
  const startParam = unsafe.start_param ||
    params.get("tgWebAppStartParam") || params.get("startapp") || "";
  const matchId = startParam.startsWith("chess_") ? startParam.slice(6) : "";

  const PIECES = {
    K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
    k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟︎"
  };

  let game = null;
  let selected = null;
  let pendingPromotion = [];
  let pollTimer = null;
  let clockTimer = null;
  let requestBusy = false;
  let stopped = false;
  let pendingInlineQuery = "";
  let lastAnimatedOnlineKey = "";

  function showChess() {
    document.querySelectorAll(".screen").forEach(screen => {
      screen.classList.toggle("hidden", screen.id !== "chess-screen");
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setMessage(message, isError = false, target = "chess-message") {
    const node = $(target);
    if (!node) return;
    node.textContent = message;
    node.style.color = isError ? "#fb7185" : "#a7b5cc";
  }

  function apiHeaders() {
    return {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData
    };
  }

  async function api(path, options = {}) {
    if (!API_BASE || API_BASE.includes("REPLACE-WITH-YOUR-BOT-SERVICE")) {
      throw new Error("آدرس سرویس ربات در index.html هنوز تنظیم نشده است.");
    }
    if (!initData) {
      throw new Error("بازی باید از داخل تلگرام باز شود.");
    }
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...apiHeaders(), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "ارتباط با سرور بازی ناموفق بود.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function receiveState(data) {
    if (game && game.id === data.id) {
      const oldMoves = (game.moves || []).length;
      const newMoves = (data.moves || []).length;
      const rank = { waiting: 0, active: 1, finished: 2 };
      if (newMoves < oldMoves) return;
      if (newMoves === oldMoves && (rank[data.status] ?? 0) < (rank[game.status] ?? 0)) return;
      if (newMoves > oldMoves) {
        const uci = (data.moves || []).at(-1) || "";
        const previousBoard = parseFen(game.fen);
        const from = uci.slice(0, 2), to = uci.slice(2, 4);
        const movingPiece = previousBoard[from] || "";
        const capture = !!previousBoard[to] || (movingPiece.toLowerCase() === "p" && from[0] !== to[0]);
        if (data.status === "finished") window.ArcadeSFX?.play("chess-end");
        else if (data.in_check) window.ArcadeSFX?.play("chess-check");
        else window.ArcadeSFX?.play(capture ? "chess-capture" : "chess-move");
      }
    } else {
      lastAnimatedOnlineKey = "";
    }
    game = { ...data, _receivedAt: performance.now() };
  }

  function parseFen(fen) {
    const rows = fen.split(" ")[0].split("/");
    const board = {};
    const files = "abcdefgh";
    rows.forEach((row, rowIndex) => {
      let file = 0;
      for (const char of row) {
        if (/^[1-8]$/.test(char)) file += Number(char);
        else {
          board[files[file] + String(8 - rowIndex)] = char;
          file += 1;
        }
      }
    });
    return board;
  }

  function isOwnPiece(piece) {
    if (!piece || !game) return false;
    return game.role === "white"
      ? piece === piece.toUpperCase()
      : piece === piece.toLowerCase();
  }

  function renderPlayers() {
    const players = [
      { color: "white", label: "سفید" },
      { color: "black", label: "سیاه" }
    ];
    players.forEach(({ color, label }) => {
      const name = game[`${color}_name`];
      const username = game[`${color}_username`];
      const id = game[`${color}_user_id`];
      $(`chess-${color}-player`).textContent = name || (color === "black" ? "در انتظار حریف" : "بازیکن سفید");
      $(`chess-${color}-username`).textContent = username ? `@${username}` : (id ? "بدون نام کاربری" : "در انتظار…");
      $(`chess-${color}-id`).textContent = id ? String(id) : "—";
      $(`chess-${color}-you`).textContent = game.role === color ? "شما" : "";
    });
    const mins = Math.floor((game.time_control_seconds || 300) / 60);
    $("chess-time-control-display").textContent = `زمان هر بازیکن: ${mins} دقیقه`;
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    return hours > 0
      ? `${String(hours).padStart(2, "0")}:${String(restMinutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function clockRemaining(color) {
    if (!game) return 0;
    let ms = Number(game[`${color}_remaining_ms`] || 0);
    if (game.status === "active" && game.turn === color && game.clock_started_at) {
      ms -= Math.max(0, performance.now() - game._receivedAt);
    }
    return Math.max(0, ms);
  }

  function renderClocks() {
    if (!game) return;
    ["white", "black"].forEach(color => {
      const node = $(`chess-${color}-clock`);
      if (!node) return;
      const remaining = clockRemaining(color);
      node.textContent = formatClock(remaining);
      node.classList.toggle("active", game.status === "active" && game.turn === color);
      node.classList.toggle("low", game.status === "active" && remaining <= 30000);
    });
  }

  function renderStatus() {
    const status = $("chess-status");
    if (game.status === "waiting") {
      status.textContent = "دعوت منتشر شده است؛ منتظر پیوستن بازیکن دوم هستیم…";
    } else if (game.status === "finished") {
      status.textContent = game.result || "بازی به پایان رسید.";
    } else {
      let text = game.your_turn ? "نوبت شماست" : "نوبت حریف است";
      if (game.in_check) text += " · کیش";
      status.textContent = text;
    }
    $("chess-resign").disabled = game.status !== "active";
  }

  function squareViewPosition(square) {
    const file = "abcdefgh".indexOf(square[0]);
    const rank = Number(square[1]);
    return game?.role === "black"
      ? { col: 7 - file, row: rank - 1 }
      : { col: file, row: 8 - rank };
  }

  function buildOnlineMoveAnimationMap(uci, squareSize) {
    const map = new Map();
    if (!uci || uci.length < 4) return map;
    const add = (from, to) => {
      const a = squareViewPosition(from), b = squareViewPosition(to);
      map.set(to, { x: (a.col - b.col) * squareSize, y: (a.row - b.row) * squareSize });
    };
    const from = uci.slice(0, 2), to = uci.slice(2, 4);
    add(from, to);
    const rookMove = {
      e1g1: ["h1", "f1"], e1c1: ["a1", "d1"],
      e8g8: ["h8", "f8"], e8c8: ["a8", "d8"]
    }[from + to];
    if (rookMove) add(rookMove[0], rookMove[1]);
    return map;
  }

  function renderBoard() {
    if (!game) return;
    const boardData = parseFen(game.fen);
    const legal = game.legal_moves || [];
    const last = (game.moves || []).at(-1) || "";
    const lastSquares = last.length >= 4 ? [last.slice(0, 2), last.slice(2, 4)] : [];
    const board = $("chess-board");
    const animationKey = last ? `${game.id}:${(game.moves || []).length}:${last}` : "";
    const shouldAnimate = !!animationKey && animationKey !== lastAnimatedOnlineKey;
    const squareSize = (board.clientWidth || 400) / 8;
    const animationMap = shouldAnimate ? buildOnlineMoveAnimationMap(last, squareSize) : new Map();
    board.textContent = "";
    const ranks = game.role === "black" ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const files = game.role === "black" ? "hgfedcba" : "abcdefgh";

    ranks.forEach((rank, rowIndex) => {
      for (let fileIndex = 0; fileIndex < 8; fileIndex++) {
        const squareName = files[fileIndex] + rank;
        const file = "abcdefgh".indexOf(squareName[0]);
        const piece = boardData[squareName] || "";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chess-square " + (((8 - rank + file) % 2 === 0) ? "light" : "dark");
        button.dataset.square = squareName;
        button.setAttribute("aria-label", squareName);
        if (selected === squareName) button.classList.add("selected");
        if (lastSquares.includes(squareName)) button.classList.add("last-move");

        const candidates = selected ? legal.filter(move =>
          move.slice(0, 2) === selected && move.slice(2, 4) === squareName
        ) : [];
        if (candidates.length) button.classList.add(piece ? "legal-capture" : "legal-empty");

        if (piece) {
          const span = document.createElement("span");
          span.className = "chess-piece " + (piece === piece.toUpperCase() ? "white" : "black");
          span.textContent = PIECES[piece] || "";
          const animation = animationMap.get(squareName);
          if (animation) {
            span.classList.add("is-moving");
            span.style.setProperty("--piece-start-x", `${animation.x}px`);
            span.style.setProperty("--piece-start-y", `${animation.y}px`);
          }
          button.appendChild(span);
        }
        if (fileIndex === 0 || rowIndex === 7) {
          const coord = document.createElement("span");
          coord.className = "chess-coord";
          coord.textContent = fileIndex === 0 && rowIndex !== 7 ? String(rank) : squareName[0];
          button.appendChild(coord);
        }
        button.addEventListener("click", () => onSquareClick(squareName, piece));
        button.disabled = game.status !== "active" || !game.your_turn || requestBusy;
        board.appendChild(button);
      }
    });
    if (shouldAnimate) lastAnimatedOnlineKey = animationKey;
  }

  function render() {
    if (!game) return;
    if (game.status !== "active" || !game.your_turn) selected = null;
    renderPlayers();
    renderStatus();
    renderBoard();
    renderClocks();
    if (game.status === "waiting") {
      setMessage("دعوت در گروه آماده است. حریف با دکمهٔ «پیوستن به بازی» وارد می‌شود.");
    } else if (game.status === "finished") {
      setMessage("این مسابقه به پایان رسیده است. برای بازی تازه، به منوی بازی‌ها برگرد.");
      clearTimeout(pollTimer);
      if (clockTimer) clearInterval(clockTimer);
      clockTimer = null;
      stopped = true;
    } else if (game.your_turn) {
      setMessage("مهرهٔ خودت را انتخاب کن و سپس خانهٔ مقصد را بزن. آن‌پاسان و قلعه‌رفتن هم طبق قوانین فعال‌اند.");
    } else {
      setMessage("منتظر حرکت حریف هستیم…");
    }
  }

  function showPromotion(moves) {
    pendingPromotion = moves;
    $("chess-promotion").classList.remove("hidden");
  }

  function hidePromotion() {
    pendingPromotion = [];
    $("chess-promotion").classList.add("hidden");
  }

  async function submitMove(uci) {
    if (requestBusy || !game) return;
    requestBusy = true;
    renderBoard();
    try {
      const data = await api(`/api/chess/${encodeURIComponent(matchId)}/move`, {
        method: "POST",
        body: JSON.stringify({ uci })
      });
      receiveState(data);
      selected = null;
      hidePromotion();
      render();
    } catch (error) {
      setMessage(error.message, true);
      selected = null;
      await refreshState(false);
    } finally {
      requestBusy = false;
      // Re-enable the squares without rebuilding the board; rebuilding here would
      // interrupt the piece's move animation immediately after a successful move.
      $("chess-board")?.querySelectorAll(".chess-square").forEach(square => {
        square.disabled = !game || game.status !== "active" || !game.your_turn;
      });
    }
  }

  function onSquareClick(square, piece) {
    if (!game || game.status !== "active" || !game.your_turn || requestBusy) return;
    const legal = game.legal_moves || [];

    if (selected) {
      const candidates = legal.filter(move =>
        move.slice(0, 2) === selected && move.slice(2, 4) === square
      );
      if (candidates.length > 1) {
        showPromotion(candidates);
        return;
      }
      if (candidates.length === 1) {
        submitMove(candidates[0]);
        return;
      }
    }

    if (piece && isOwnPiece(piece)) {
      selected = selected === square ? null : square;
      setMessage("حالا خانهٔ مقصد را انتخاب کن.");
    } else {
      selected = null;
      setMessage("این حرکت مجاز نیست؛ یک مهرهٔ خودت را انتخاب کن.", true);
    }
    renderBoard();
  }

  async function refreshState(showErrors = true) {
    if (!matchId || requestBusy) return;
    try {
      const data = await api(`/api/chess/${encodeURIComponent(matchId)}`);
      receiveState(data);
      render();
    } catch (error) {
      if (error.status === 404 || error.status === 410) {
        stopped = true;
        clearTimeout(pollTimer);
        if (clockTimer) clearInterval(clockTimer);
        clockTimer = null;
        setMessage("این دعوت منقضی شده یا دیگر در دسترس نیست. یک دعوت تازه بساز.", true);
      } else if (showErrors) {
        setMessage(error.message, true);
      }
    }
  }

  async function poll() {
    if (stopped) return;
    await refreshState(false);
    if (!stopped) pollTimer = setTimeout(poll, 1200);
  }

  async function joinGame() {
    if (!matchId) return;
    if (tg) {
      tg.ready();
      tg.expand();
      try {
        if (tg.setHeaderColor) tg.setHeaderColor("#070B18");
        if (tg.setBackgroundColor) tg.setBackgroundColor("#070B18");
      } catch (_) {}
    }
    $("chess-intro").classList.add("hidden");
    $("chess-game-ui").classList.remove("hidden");
    $("chess-status").textContent = "در حال اتصال به بازی…";
    try {
      const data = await api(`/api/chess/${encodeURIComponent(matchId)}/join`, {
        method: "POST",
        body: "{}"
      });
      receiveState(data);
      stopped = data.status === "finished";
      render();
      if (!stopped) {
        poll();
        if (!clockTimer) clockTimer = setInterval(renderClocks, 250);
      }
    } catch (error) {
      $("chess-game-ui").classList.add("hidden");
      $("chess-intro").classList.remove("hidden");
      setMessage(error.message, true, "chess-create-message");
    }
  }

  async function createInvite() {
    const button = $("chess-create-invite");
    const sendButton = $("chess-send-invite");
    const chatType = unsafe.chat_type;
    if (!initData || !["group", "supergroup"].includes(chatType)) {
      setMessage("این بازی را از داخل گروه تلگرام باز کن؛ لینک خصوصی یا مرورگر معمولی زمینهٔ گروه را ندارد.", true, "chess-create-message");
      return;
    }
    button.disabled = true;
    setMessage("در حال ساخت دعوت…", false, "chess-create-message");
    try {
      const seconds = Number($("chess-time-control").value);
      const data = await api("/api/chess/create", {
        method: "POST",
        body: JSON.stringify({ time_control_seconds: seconds })
      });
      pendingInlineQuery = data.inline_query;
      sendButton.classList.remove("hidden");
      setMessage(
        "دعوت ساخته شد. برای فرستادن آن به گروه، دکمهٔ «ارسال دعوت در گروه» را بزن.",
        false,
        "chess-create-message"
      );
    } catch (error) {
      setMessage(error.message, true, "chess-create-message");
    } finally {
      button.disabled = false;
    }
  }

  function sendInviteToGroup() {
    if (!pendingInlineQuery) return;
    if (!tg || typeof tg.switchInlineQuery !== "function") {
      setMessage("این قابلیت فقط داخل اپ تلگرام در دسترس است.", true, "chess-create-message");
      return;
    }
    try {
      // Called directly from a click: Telegram switches to inline mode in this chat.
      tg.switchInlineQuery(pendingInlineQuery);
    } catch (error) {
      setMessage("تلگرام نتوانست حالت ارسال دعوت را باز کند. Inline Mode ربات را در BotFather فعال کن.", true, "chess-create-message");
    }
  }

  function confirmResign() {
    return new Promise(resolve => {
      if (tg?.showConfirm) tg.showConfirm("از این بازی تسلیم می‌شوی؟", resolve);
      else resolve(window.confirm("از این بازی تسلیم می‌شوی؟"));
    });
  }

  async function resign() {
    if (!game || game.status !== "active" || requestBusy) return;
    if (!(await confirmResign())) return;
    requestBusy = true;
    try {
      const data = await api(`/api/chess/${encodeURIComponent(matchId)}/resign`, {
        method: "POST",
        body: "{}"
      });
      receiveState(data);
      render();
    } catch (error) {
      setMessage(error.message, true);
    } finally {
      requestBusy = false;
      renderBoard();
    }
  }

  document.querySelectorAll(".back-home").forEach(button => {
    button.addEventListener("click", () => {
      stopped = true;
      clearTimeout(pollTimer);
      if (clockTimer) clearInterval(clockTimer);
      clockTimer = null;
    });
  });

  $("open-chess")?.addEventListener("click", () => {
    showChess();
    if (matchId) {
      joinGame();
      return;
    }
    stopped = false;
    pendingInlineQuery = "";
    $("chess-game-ui").classList.add("hidden");
    $("chess-offline-ui")?.classList.add("hidden");
    $("chess-intro").classList.remove("hidden");
    $("chess-mode-select")?.classList.remove("hidden");
    $("chess-online-settings")?.classList.add("hidden");
    $("chess-offline-settings")?.classList.add("hidden");
    $("chess-send-invite").classList.add("hidden");
    $("chess-create-invite").disabled = false;
    setMessage("روش بازی را انتخاب کن.", false, "chess-create-message");
  });

  $("chess-create-invite")?.addEventListener("click", createInvite);
  $("chess-send-invite")?.addEventListener("click", sendInviteToGroup);
  $("chess-refresh")?.addEventListener("click", () => refreshState(true));
  $("chess-resign")?.addEventListener("click", resign);
  $("chess-cancel-promotion")?.addEventListener("click", hidePromotion);
  document.querySelectorAll("[data-promotion]").forEach(button => {
    button.addEventListener("click", () => {
      const promotion = button.dataset.promotion;
      const move = pendingPromotion.find(candidate => candidate.endsWith(promotion));
      if (move) submitMove(move);
    });
  });

  if (matchId) {
    showChess();
    joinGame();
  }
})();
