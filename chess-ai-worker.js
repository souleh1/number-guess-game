"use strict";
importScripts("offline_chess_engine.js");
self.onmessage = event => {
  const { fen, difficulty, requestId } = event.data || {};
  try {
    const uci = self.OfflineChessRules.chooseAiMove(fen, difficulty);
    self.postMessage({ requestId, uci });
  } catch (error) {
    self.postMessage({ requestId, error: "موتور حریف نتوانست حرکت بعدی را پیدا کند." });
  }
};
