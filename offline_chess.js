(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const rules = window.OfflineChessRules;
  if (!rules) {
    console.error("Offline chess rules failed to load.");
    return;
  }

  const GLYPHS = {
    K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
    k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟︎"
  };
  const DIFFICULTIES = { 1: "راحت", 2: "متوسط", 3: "سخت" };
  let state = null;
  let history = [];
  let moveHistory = [];
  let selected = null;
  let pendingPromotion = [];
  let lastMoveUci = "";
  let difficulty = 1;
  let humanColor = 1;
  let lastAnimatedMoveUci = "";
  let worker = null;
  let aiThinking = false;
  let requestId = 0;
  let offlineActive = false;

  function setText(id, text) {
    const node = $(id);
    if (node) node.textContent = text;
  }

  function setOfflineMessage(text, isError = false) {
    const node = $("chess-offline-message");
    if (!node) return;
    node.textContent = text;
    node.style.color = isError ? "#fb7185" : "#a7b5cc";
  }

  function showModePicker() {
    stopWorker();
    offlineActive = false;
    $("chess-intro")?.classList.remove("hidden");
    $("chess-game-ui")?.classList.add("hidden");
    $("chess-offline-ui")?.classList.add("hidden");
    $("chess-mode-select")?.classList.remove("hidden");
    $("chess-online-settings")?.classList.add("hidden");
    $("chess-offline-settings")?.classList.add("hidden");
  }

  function stopWorker() {
    requestId += 1;
    aiThinking = false;
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  function startOfflineGame() {
    stopWorker();
    difficulty = Math.max(1, Math.min(3, Math.round(Number($("chess-ai-difficulty").value || 1))));
    state = rules.parseFen(rules.START_FEN);
    history = [state];
    moveHistory = [];
    selected = null;
    pendingPromotion = [];
    lastMoveUci = "";
    lastAnimatedMoveUci = "";
    offlineActive = true;
    aiThinking = false;
    $("chess-mode-select")?.classList.add("hidden");
    $("chess-online-settings")?.classList.add("hidden");
    $("chess-offline-settings")?.classList.add("hidden");
    $("chess-intro")?.classList.add("hidden");
    $("chess-game-ui")?.classList.add("hidden");
    $("chess-offline-ui")?.classList.remove("hidden");
    $("chess-offline-promotion")?.classList.add("hidden");
    const humanName = "شما";
    const computerName = "کامپیوتر";
    const whiteIsHuman = humanColor === 1;
    setText("chess-offline-white-badge", whiteIsHuman ? "شما" : "حریف");
    setText("chess-offline-white-name", whiteIsHuman ? humanName : computerName);
    setText("chess-offline-white-detail", whiteIsHuman ? "مهره‌های سفید" : `درجه سختی: ${DIFFICULTIES[difficulty]}`);
    setText("chess-offline-white-kind", whiteIsHuman ? "بازیکن انسانی" : "هوش مصنوعی محلی");
    setText("chess-offline-black-badge", whiteIsHuman ? "حریف" : "شما");
    setText("chess-offline-black-name", whiteIsHuman ? computerName : humanName);
    setText("chess-offline-black-detail", whiteIsHuman ? `درجه سختی: ${DIFFICULTIES[difficulty]}` : "مهره‌های سیاه");
    setText("chess-offline-black-kind", whiteIsHuman ? "هوش مصنوعی محلی" : "بازیکن انسانی");
    setOfflineMessage(`تو با مهره‌های ${humanColor === 1 ? "سفید" : "سیاه"} بازی می‌کنی. یک مهره را انتخاب کن و خانه مقصد را بزن.`);
    render();
    if (state.turn !== humanColor) {
      aiThinking = true;
      render();
      requestComputerMove();
    }
  }

  function getStatus() {
    return rules.gameStatus(history);
  }

  function squareViewPosition(square) {
    const file = "abcdefgh".indexOf(square[0]);
    const rank = Number(square[1]);
    return humanColor === 1
      ? { col: file, row: 8 - rank }
      : { col: 7 - file, row: rank - 1 };
  }

  function buildMoveAnimationMap(uci, squareSize) {
    const map = new Map();
    if (!uci || uci.length < 4) return map;
    const add = (from, to) => {
      const a = squareViewPosition(from), b = squareViewPosition(to);
      map.set(to, {
        x: (a.col - b.col) * squareSize,
        y: (a.row - b.row) * squareSize
      });
    };
    const from = uci.slice(0, 2), to = uci.slice(2, 4);
    add(from, to);
    const castlingRook = {
      e1g1: ["h1", "f1"], e1c1: ["a1", "d1"],
      e8g8: ["h8", "f8"], e8c8: ["a8", "d8"]
    }[from + to];
    if (castlingRook) add(castlingRook[0], castlingRook[1]);
    return map;
  }

  function renderBoard() {
    const board = $("chess-offline-board");
    if (!board || !state) return;
    const legal = rules.legalMoves(state);
    const status = getStatus();
    const lastFrom = lastMoveUci ? rules.squareIndex(lastMoveUci.slice(0, 2)) : -1;
    const lastTo = lastMoveUci ? rules.squareIndex(lastMoveUci.slice(2, 4)) : -1;
    const shouldAnimate = !!lastMoveUci && lastMoveUci !== lastAnimatedMoveUci;
    const squareSize = (board.clientWidth || 400) / 8;
    const animationMap = shouldAnimate ? buildMoveAnimationMap(lastMoveUci, squareSize) : new Map();
    board.textContent = "";

    for (let displayRow = 0; displayRow < 8; displayRow++) {
      for (let displayCol = 0; displayCol < 8; displayCol++) {
        const rank = humanColor === 1 ? 8 - displayRow : 1 + displayRow;
        const file = humanColor === 1 ? displayCol : 7 - displayCol;
        const index = (8 - rank) * 16 + file;
        const square = rules.squareName(index);
        const piece = state.board[index];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chess-square " + (((8 - rank + file) % 2 === 0) ? "light" : "dark");
        button.dataset.square = square;
        button.setAttribute("aria-label", square);
        if (selected === index) button.classList.add("selected");
        if (index === lastFrom || index === lastTo) button.classList.add("last-move");
        const targets = selected === null ? [] : legal.filter(move => move.from === selected && move.to === index);
        if (targets.length) button.classList.add(piece !== "." ? "legal-capture" : "legal-empty");
        if (piece !== ".") {
          const span = document.createElement("span");
          span.className = "chess-piece " + (rules.colorOf(piece) === 1 ? "white" : "black");
          span.textContent = GLYPHS[piece] || "";
          const animation = animationMap.get(square);
          if (animation) {
            span.classList.add("is-moving");
            span.style.setProperty("--piece-start-x", `${animation.x}px`);
            span.style.setProperty("--piece-start-y", `${animation.y}px`);
          }
          button.appendChild(span);
        }
        if (displayCol === 0 || displayRow === 7) {
          const coord = document.createElement("span");
          coord.className = "chess-coord";
          coord.textContent = displayCol === 0 && displayRow !== 7 ? String(rank) : "abcdefgh"[file];
          button.appendChild(coord);
        }
        button.disabled = status.done || aiThinking || state.turn !== humanColor;
        button.addEventListener("click", () => onSquareClick(index));
        board.appendChild(button);
      }
    }
    if (shouldAnimate) lastAnimatedMoveUci = lastMoveUci;
  }

  function render() {
    if (!state || !offlineActive) return;
    const status = getStatus();
    const computerDetailId = humanColor === 1 ? "chess-offline-black-detail" : "chess-offline-white-detail";
    setText(computerDetailId, `درجه سختی: ${DIFFICULTIES[difficulty]}`);
    setText("chess-offline-status", aiThinking ? "کامپیوتر در حال فکر کردن است…" :
      (status.done ? status.text : state.turn === humanColor ? "نوبت شماست" : "نوبت کامپیوتر است"));
    $("chess-offline-undo").disabled = aiThinking || moveHistory.length < 2;
    $("chess-offline-restart").disabled = aiThinking;
    $("chess-offline-board").setAttribute("aria-busy", aiThinking ? "true" : "false");
    renderBoard();
    if (status.done) {
      aiThinking = false;
      setOfflineMessage(status.text);
      return;
    }
    if (aiThinking) setOfflineMessage("کامپیوتر در حال بررسی حرکت‌هاست…");
    else if (state.turn === humanColor) setOfflineMessage(status.check ? "کیش هستی؛ با دقت حرکت کن." : `نوبت توست. مهره ${humanColor === 1 ? "سفید" : "سیاه"} را حرکت بده.`);
    else setOfflineMessage("نوبت کامپیوتر است.");
  }

  function showPromotion(moves) {
    pendingPromotion = moves;
    $("chess-offline-promotion").classList.remove("hidden");
  }

  function hidePromotion() {
    pendingPromotion = [];
    $("chess-offline-promotion")?.classList.add("hidden");
  }

  function onSquareClick(index) {
    if (!offlineActive || !state || aiThinking || state.turn !== humanColor || getStatus().done || pendingPromotion.length) return;
    const legal = rules.legalMoves(state);
    const piece = state.board[index];
    if (selected !== null) {
      const candidates = legal.filter(move => move.from === selected && move.to === index);
      if (candidates.length > 1) {
        showPromotion(candidates);
        return;
      }
      if (candidates.length === 1) {
        playHumanMove(candidates[0]);
        return;
      }
    }
    if (piece !== "." && rules.colorOf(piece) === humanColor) {
      selected = selected === index ? null : index;
      setOfflineMessage("حالا خانه مقصد را انتخاب کن.");
    } else {
      selected = null;
      setOfflineMessage(`یک مهره ${humanColor === 1 ? "سفید" : "سیاه"} انتخاب کن.`, true);
    }
    renderBoard();
  }

  function commitMove(move) {
    const wasCapture = move.flag === "ep" || state.board[move.to] !== ".";
    const uci = rules.moveToUci(move);
    state = rules.applyMove(state, move);
    history.push(state);
    moveHistory.push(uci);
    lastMoveUci = uci;
    selected = null;
    hidePromotion();
    const status = rules.gameStatus(history);
    if (status.done) window.ArcadeSFX?.play("chess-end");
    else if (status.check) window.ArcadeSFX?.play("chess-check");
    else window.ArcadeSFX?.play(wasCapture ? "chess-capture" : "chess-move");
  }

  function playHumanMove(move) {
    if (!offlineActive || aiThinking || state.turn !== humanColor) return;
    commitMove(move);
    const status = getStatus();
    if (status.done) {
      render();
      return;
    }
    aiThinking = true;
    render();
    requestComputerMove();
  }

  function ensureWorker() {
    if (worker) return worker;
    if (typeof Worker === "undefined") throw new Error("مرورگر این دستگاه از اجرای موتور شطرنج پشتیبانی نمی‌کند.");
    worker = new Worker("chess-ai-worker.js?v=offline-ai-1");
    worker.onmessage = event => {
      const data = event.data || {};
      if (!offlineActive || data.requestId !== requestId) return;
      aiThinking = false;
      if (data.error || !data.uci) {
        setOfflineMessage(data.error || "کامپیوتر نتوانست حرکتی پیدا کند.", true);
        render();
        return;
      }
      const move = rules.moveFromUci(state, data.uci);
      if (!move || state.turn !== -humanColor) {
        setOfflineMessage("حرکت کامپیوتر معتبر نبود؛ بازی را دوباره شروع کن.", true);
        render();
        return;
      }
      commitMove(move);
      const status = getStatus();
      render();
      if (status.done) setOfflineMessage(status.text);
      else if (status.check) setOfflineMessage("کیش! حالا نوبت توست.");
      else setOfflineMessage("نوبت توست. حرکت بعدی را انتخاب کن.");
    };
    worker.onerror = () => {
      if (!offlineActive) return;
      aiThinking = false;
      setOfflineMessage("موتور کامپیوتر بارگذاری نشد. صفحه را تازه‌سازی و دوباره امتحان کن.", true);
      render();
    };
    return worker;
  }

  function requestComputerMove() {
    const currentRequest = ++requestId;
    try {
      ensureWorker().postMessage({
        fen: rules.toFen(state),
        difficulty,
        requestId: currentRequest
      });
    } catch (error) {
      aiThinking = false;
      setOfflineMessage(error.message || "اجرای موتور شطرنج ممکن نشد.", true);
      render();
    }
  }

  function undoTurn() {
    if (!offlineActive || aiThinking || moveHistory.length < 2) return;
    history.splice(-2);
    moveHistory.splice(-2);
    state = history[history.length - 1];
    lastMoveUci = moveHistory[moveHistory.length - 1] || "";
    selected = null;
    hidePromotion();
    render();
    if (state.turn !== humanColor) {
      aiThinking = true;
      render();
      requestComputerMove();
    } else {
      setOfflineMessage("یک نوبت به عقب برگشتی. دوباره حرکت کن.");
    }
  }

  function returnToDifficulty() {
    stopWorker();
    offlineActive = false;
    state = null;
    history = [];
    moveHistory = [];
    selected = null;
    hidePromotion();
    $("chess-offline-ui").classList.add("hidden");
    $("chess-intro").classList.remove("hidden");
    $("chess-mode-select").classList.add("hidden");
    $("chess-online-settings").classList.add("hidden");
    $("chess-offline-settings").classList.remove("hidden");
  }

  chooseHumanColor(1);

  $("chess-select-online")?.addEventListener("click", () => {
    $("chess-mode-select").classList.add("hidden");
    $("chess-offline-settings").classList.add("hidden");
    $("chess-online-settings").classList.remove("hidden");
  });
  $("chess-select-offline")?.addEventListener("click", () => {
    $("chess-mode-select").classList.add("hidden");
    $("chess-online-settings").classList.add("hidden");
    $("chess-offline-settings").classList.remove("hidden");
  });
  $("chess-online-back-modes")?.addEventListener("click", () => {
    $("chess-online-settings").classList.add("hidden");
    $("chess-mode-select").classList.remove("hidden");
  });
  $("chess-offline-back-modes")?.addEventListener("click", () => {
    $("chess-offline-settings").classList.add("hidden");
    $("chess-mode-select").classList.remove("hidden");
  });

  function updateDifficultyLabel() {
    const slider = $("chess-ai-difficulty");
    if (!slider) return;
    const selectedLevel = Math.max(1, Math.min(3, Math.round(Number(slider.value))));
    setText("chess-ai-difficulty-name", DIFFICULTIES[selectedLevel]);
    slider.setAttribute("aria-valuetext", DIFFICULTIES[selectedLevel]);
  }

  const difficultySlider = $("chess-ai-difficulty");
  difficultySlider?.addEventListener("input", updateDifficultyLabel);
  difficultySlider?.addEventListener("change", updateDifficultyLabel);
  updateDifficultyLabel();

  function chooseHumanColor(color) {
    humanColor = color === -1 ? -1 : 1;
    const white = $("chess-color-white"), black = $("chess-color-black");
    white?.classList.toggle("active", humanColor === 1);
    black?.classList.toggle("active", humanColor === -1);
    white?.setAttribute("aria-pressed", String(humanColor === 1));
    black?.setAttribute("aria-pressed", String(humanColor === -1));
  }
  $("chess-color-white")?.addEventListener("click", () => chooseHumanColor(1));
  $("chess-color-black")?.addEventListener("click", () => chooseHumanColor(-1));
  $("chess-start-offline")?.addEventListener("click", startOfflineGame);
  $("chess-offline-undo")?.addEventListener("click", undoTurn);
  $("chess-offline-restart")?.addEventListener("click", startOfflineGame);
  $("chess-offline-change-level")?.addEventListener("click", returnToDifficulty);
  $("chess-offline-cancel-promotion")?.addEventListener("click", hidePromotion);
  document.querySelectorAll("[data-offline-promotion]").forEach(button => {
    button.addEventListener("click", () => {
      const promotion = button.dataset.offlinePromotion;
      const chosen = pendingPromotion.find(move => move.promotion === promotion);
      if (chosen) playHumanMove(chosen);
    });
  });

  $("open-chess")?.addEventListener("click", showModePicker);
  document.querySelectorAll(".back-home").forEach(button => {
    button.addEventListener("click", () => {
      stopWorker();
      offlineActive = false;
    });
  });
})();
