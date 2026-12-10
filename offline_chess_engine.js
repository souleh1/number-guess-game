/* Lightweight local chess rules + search engine for ARCADE NEXUS.
 * Original application code; runs in both the page and a Web Worker.
 */
(function (root) {
  "use strict";
  const FILES = "abcdefgh";
  const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
  const BISHOP = [-17, -15, 15, 17];
  const ROOK = [-16, -1, 1, 16];
  const KING = [-17, -16, -15, -1, 1, 15, 16, 17];
  const VALUE = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
  const INF = 1000000;
  const MATE = 900000;

  function onBoard(i) { return i >= 0 && i < 128 && (i & 0x88) === 0; }
  function colorOf(piece) {
    if (!piece || piece === ".") return 0;
    return piece === piece.toUpperCase() ? 1 : -1;
  }
  function squareName(i) { return FILES[i & 7] + String(8 - (i >> 4)); }
  function squareIndex(name) {
    if (!/^[a-h][1-8]$/.test(name)) throw new Error("خانه شطرنج نامعتبر است.");
    return (8 - Number(name[1])) * 16 + FILES.indexOf(name[0]);
  }
  function parseFen(fen) {
    const fields = String(fen || "").trim().split(/\s+/);
    if (fields.length < 4) throw new Error("FEN نامعتبر است.");
    const rows = fields[0].split("/");
    if (rows.length !== 8 || !/^[wb]$/.test(fields[1])) throw new Error("FEN نامعتبر است.");
    if (!/^(?:-|K?Q?k?q?)$/.test(fields[2]) || !/^(?:-|[a-h][36])$/.test(fields[3])) throw new Error("FEN نامعتبر است.");
    const board = Array(128).fill(".");
    rows.forEach((row, r) => {
      let file = 0;
      for (const token of row) {
        if (/^[1-8]$/.test(token)) file += Number(token);
        else {
          if (!/^[prnbqkPRNBQK]$/.test(token) || file >= 8) throw new Error("ردیف FEN نامعتبر است.");
          board[r * 16 + file] = token;
          file += 1;
        }
      }
      if (file !== 8) throw new Error("ردیف FEN نامعتبر است.");
    });
    if (board.filter(p => p === "K").length !== 1 || board.filter(p => p === "k").length !== 1) {
      throw new Error("موقعیت باید یک شاه از هر رنگ داشته باشد.");
    }
    let castling = 0;
    if (fields[2].includes("K")) castling |= 1;
    if (fields[2].includes("Q")) castling |= 2;
    if (fields[2].includes("k")) castling |= 4;
    if (fields[2].includes("q")) castling |= 8;
    const ep = fields[3] === "-" ? -1 : squareIndex(fields[3]);
    const halfmove = Math.max(0, Number(fields[4] || 0));
    const fullmove = Math.max(1, Number(fields[5] || 1));
    if (!Number.isFinite(halfmove) || !Number.isFinite(fullmove)) throw new Error("شمارنده‌های FEN نامعتبرند.");
    return { board, turn: fields[1] === "w" ? 1 : -1, castling, ep, halfmove, fullmove };
  }
  function toFen(state) {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let row = "", empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = state.board[r * 16 + f];
        if (p === ".") empty++;
        else {
          if (empty) row += String(empty);
          empty = 0;
          row += p;
        }
      }
      if (empty) row += String(empty);
      rows.push(row);
    }
    let rights = "";
    if (state.castling & 1) rights += "K";
    if (state.castling & 2) rights += "Q";
    if (state.castling & 4) rights += "k";
    if (state.castling & 8) rights += "q";
    return `${rows.join("/")} ${state.turn === 1 ? "w" : "b"} ${rights || "-"} ${state.ep < 0 ? "-" : squareName(state.ep)} ${state.halfmove} ${state.fullmove}`;
  }
  function isAttacked(state, target, byColor) {
    const b = state.board;
    for (let from = 0; from < 128; from++) {
      if (!onBoard(from) || colorOf(b[from]) !== byColor) continue;
      const p = b[from].toLowerCase();
      if (p === "p") {
        if (target === from - 16 * byColor - 1 || target === from - 16 * byColor + 1) return true;
        continue;
      }
      const directions = p === "n" ? KNIGHT : p === "b" ? BISHOP : p === "r" ? ROOK : p === "q" ? KING.slice(0, 8) : KING;
      for (const d of directions) {
        for (let to = from + d; onBoard(to); to += d) {
          if (to === target) return true;
          if (b[to] !== "." || p === "n" || p === "k") break;
        }
      }
    }
    return false;
  }
  function kingSquare(state, color) {
    return state.board.indexOf(color === 1 ? "K" : "k");
  }
  function inCheck(state, color = state.turn) {
    const king = kingSquare(state, color);
    return king < 0 || isAttacked(state, king, -color);
  }
  function applyMove(state, move) {
    const board = state.board.slice();
    const piece = board[move.from];
    const moving = piece.toLowerCase();
    let captured = board[move.to];
    if (move.flag === "ep") {
      const cap = move.to + 16 * state.turn;
      captured = board[cap];
      board[cap] = ".";
    }
    board[move.from] = ".";
    board[move.to] = move.promotion
      ? (state.turn === 1 ? move.promotion.toUpperCase() : move.promotion)
      : piece;

    let castling = state.castling;
    if (piece === "K") castling &= ~3;
    if (piece === "k") castling &= ~12;
    const rookRight = { 119: 1, 112: 2, 7: 4, 0: 8 };
    if (moving === "r") castling &= ~(rookRight[move.from] || 0);
    if (captured.toLowerCase() === "r") castling &= ~(rookRight[move.to] || 0);

    if (move.flag === "castle") {
      const rookFrom = move.to > move.from ? move.from + 3 : move.from - 4;
      const rookTo = move.to > move.from ? move.from + 1 : move.from - 1;
      board[rookTo] = board[rookFrom];
      board[rookFrom] = ".";
    }

    const doublePawn = moving === "p" && Math.abs(move.to - move.from) === 32;
    return {
      board,
      turn: -state.turn,
      castling,
      ep: doublePawn ? (move.from + move.to) / 2 : -1,
      halfmove: moving === "p" || captured !== "." ? 0 : state.halfmove + 1,
      fullmove: state.fullmove + (state.turn === -1 ? 1 : 0)
    };
  }
  function pseudoMoves(state) {
    const b = state.board, color = state.turn, out = [];
    const add = (from, to, flag = "") => {
      if (!onBoard(to) || colorOf(b[to]) === color || b[to].toLowerCase() === "k") return;
      if (b[from].toLowerCase() === "p" && ((to >> 4) === 0 || (to >> 4) === 7)) {
        for (const promotion of ["q", "r", "b", "n"]) out.push({ from, to, promotion, flag });
      } else out.push({ from, to, promotion: "", flag });
    };

    for (let from = 0; from < 128; from++) {
      if (!onBoard(from) || colorOf(b[from]) !== color) continue;
      const p = b[from].toLowerCase();
      if (p === "p") {
        const one = from - 16 * color;
        if (onBoard(one) && b[one] === ".") {
          add(from, one);
          const homeRow = color === 1 ? 6 : 1;
          const two = one - 16 * color;
          if ((from >> 4) === homeRow && b[two] === ".") add(from, two);
        }
        for (const df of [-1, 1]) {
          const to = one + df;
          if (!onBoard(to)) continue;
          if (colorOf(b[to]) === -color) add(from, to);
          else if (to === state.ep && b[to] === "." && b[to + 16 * color] === (color === 1 ? "p" : "P")) add(from, to, "ep");
        }
        continue;
      }
      const directions = p === "n" ? KNIGHT : p === "b" ? BISHOP : p === "r" ? ROOK : KING;
      for (const d of directions) {
        for (let to = from + d; onBoard(to); to += d) {
          if (colorOf(b[to]) === color) break;
          add(from, to);
          if (b[to] !== "." || p === "n" || p === "k") break;
        }
      }

      const home = color === 1 ? 116 : 4;
      const rook = color === 1 ? "R" : "r";
      const kingSide = color === 1 ? 1 : 4;
      const queenSide = color === 1 ? 2 : 8;
      if (p === "k" && from === home && !inCheck(state, color)) {
        if ((state.castling & kingSide) && b[from + 3] === rook && b[from + 1] === "." && b[from + 2] === "." &&
            !isAttacked(state, from + 1, -color) && !isAttacked(state, from + 2, -color)) {
          add(from, from + 2, "castle");
        }
        if ((state.castling & queenSide) && b[from - 4] === rook && b[from - 1] === "." && b[from - 2] === "." && b[from - 3] === "." &&
            !isAttacked(state, from - 1, -color) && !isAttacked(state, from - 2, -color)) {
          add(from, from - 2, "castle");
        }
      }
    }
    return out;
  }
  function legalMoves(state) {
    return pseudoMoves(state).filter(move => !inCheck(applyMove(state, move), state.turn));
  }
  function moveToUci(move) {
    return squareName(move.from) + squareName(move.to) + (move.promotion || "");
  }
  function moveFromUci(state, uci) {
    return legalMoves(state).find(move => moveToUci(move) === uci) || null;
  }
  function positionKey(state) {
    const effectiveEp = state.ep >= 0 && legalMoves(state).some(move => move.flag === "ep") ? state.ep : -1;
    return state.board.join("") + ":" + state.turn + ":" + state.castling + ":" + effectiveEp;
  }
  function insufficientMaterial(state) {
    const pieces = [];
    for (let i = 0; i < 128; i++) {
      if (!onBoard(i) || state.board[i] === "." || state.board[i].toLowerCase() === "k") continue;
      pieces.push({ type: state.board[i].toLowerCase(), colorSquare: ((i >> 4) + (i & 7)) % 2 });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && ["b", "n"].includes(pieces[0].type)) return true;
    return pieces.every(piece => piece.type === "b") && new Set(pieces.map(piece => piece.colorSquare)).size === 1;
  }
  function gameStatus(history) {
    const state = history[history.length - 1];
    const moves = legalMoves(state);
    const check = inCheck(state);
    if (!moves.length) {
      if (check) return { done: true, check, text: state.turn === 1 ? "مات شدی؛ کامپیوتر برنده شد." : "آفرین! کامپیوتر مات شد و تو برنده شدی." };
      return { done: true, check: false, text: "بازی مساوی شد؛ پات." };
    }
    if (insufficientMaterial(state)) return { done: true, check, text: "بازی مساوی شد؛ مهره کافی برای مات وجود ندارد." };
    if (state.halfmove >= 100) return { done: true, check, text: "بازی مساوی شد؛ قانون ۵۰ حرکت." };
    const key = positionKey(state);
    if (history.filter(item => positionKey(item) === key).length >= 3) return { done: true, check, text: "بازی مساوی شد؛ تکرار سه‌باره موقعیت." };
    return { done: false, check, text: check ? "کیش!" : (state.turn === 1 ? "نوبت توست." : "نوبت کامپیوتر است.") };
  }
  function evaluate(state) {
    let score = 0;
    for (let i = 0; i < 128; i++) {
      if (!onBoard(i)) continue;
      const piece = state.board[i];
      if (piece === ".") continue;
      const color = colorOf(piece), type = piece.toLowerCase();
      const file = i & 7, rank = 7 - (i >> 4);
      const relativeRank = color === 1 ? rank - 1 : 6 - rank;
      const center = 7 - (Math.abs(3.5 - file) + Math.abs(3.5 - rank));
      let positional = 0;
      if (type === "p") positional = relativeRank * 7 + center * 2;
      else if (type === "n") positional = center * 13;
      else if (type === "b") positional = center * 7;
      else if (type === "r") positional = relativeRank * 2;
      else if (type === "q") positional = center * 3;
      else if (type === "k") positional = state.fullmove > 30 ? center * 7 : -center * 5;
      score += color * (VALUE[type] + positional);
    }
    return score * state.turn;
  }
  function moveOrderScore(state, move) {
    const moving = state.board[move.from].toLowerCase();
    const captured = move.flag === "ep" ? "p" : state.board[move.to].toLowerCase();
    let score = captured && captured !== "." ? 10 * VALUE[captured] - VALUE[moving] : 0;
    if (move.promotion) score += VALUE[move.promotion] + 800;
    if (move.flag === "castle") score += 40;
    return score;
  }
  function sortMoves(state, moves) {
    return moves.sort((a, b) => moveOrderScore(state, b) - moveOrderScore(state, a));
  }
  function timeCheck(ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 511) === 0 && Date.now() > ctx.deadline) throw new Error("SEARCH_TIMEOUT");
  }
  function quiescence(state, alpha, beta, ply, depth, ctx) {
    timeCheck(ctx);
    if (state.halfmove >= 100 || insufficientMaterial(state)) return 0;
    const checked = inCheck(state);
    let moves = legalMoves(state);
    if (!moves.length) return checked ? -MATE + ply : 0;
    if (!checked) {
      const stand = evaluate(state);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      if (depth <= 0) return alpha;
      moves = moves.filter(move => move.flag === "ep" || state.board[move.to] !== "." || !!move.promotion);
    } else if (depth <= 0) {
      return evaluate(state);
    }
    sortMoves(state, moves);
    for (const move of moves) {
      const value = -quiescence(applyMove(state, move), -beta, -alpha, ply + 1, depth - 1, ctx);
      if (value >= beta) return beta;
      if (value > alpha) alpha = value;
    }
    return alpha;
  }
  function negamax(state, depth, alpha, beta, ply, ctx) {
    timeCheck(ctx);
    if (state.halfmove >= 100 || insufficientMaterial(state)) return 0;
    const checked = inCheck(state);
    const moves = legalMoves(state);
    if (!moves.length) return checked ? -MATE + ply : 0;
    if (depth <= 0) return quiescence(state, alpha, beta, ply, 5, ctx);
    sortMoves(state, moves);
    let best = -INF;
    for (const move of moves) {
      const value = -negamax(applyMove(state, move), depth - 1, -beta, -alpha, ply + 1, ctx);
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return best;
  }
  function rootSearch(state, depth, deadline) {
    const ctx = { nodes: 0, deadline };
    const moves = sortMoves(state, legalMoves(state));
    const scored = [];
    for (const move of moves) {
      const value = -negamax(applyMove(state, move), depth - 1, -INF, INF, 1, ctx);
      scored.push({ move, score: value });
    }
    return scored;
  }
  function chooseAiMove(fen, difficulty) {
    const state = parseFen(fen);
    const legal = legalMoves(state);
    if (!legal.length) return null;
    const settings = {
      1: { maxDepth: 1, timeMs: 350, noise: 180 },
      2: { maxDepth: 2, timeMs: 900, noise: 55 },
      3: { maxDepth: 3, timeMs: 1800, noise: 0 }
    }[Number(difficulty)] || { maxDepth: 1, timeMs: 350, noise: 180 };
    const deadline = Date.now() + settings.timeMs;
    let scored = legal.map(move => ({ move, score: moveOrderScore(state, move) / 100 }));
    for (let depth = 1; depth <= settings.maxDepth; depth++) {
      try {
        scored = rootSearch(state, depth, deadline);
      } catch (error) {
        if (error?.message !== "SEARCH_TIMEOUT") throw error;
        break;
      }
      if (Date.now() >= deadline) break;
    }
    const best = Math.max(...scored.map(item => item.score));
    const shortlist = scored.filter(item => item.score >= best - settings.noise);
    const picked = shortlist[Math.floor(Math.random() * shortlist.length)] || scored[0];
    return moveToUci(picked.move);
  }

  root.OfflineChessRules = {
    START_FEN: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    onBoard, colorOf, squareName, squareIndex, parseFen, toFen, isAttacked, inCheck,
    applyMove, pseudoMoves, legalMoves, moveToUci, moveFromUci, gameStatus,
    positionKey, insufficientMaterial, chooseAiMove
  };
})(typeof self !== "undefined" ? self : globalThis);
