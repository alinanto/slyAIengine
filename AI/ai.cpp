#include "game_types.h"
#include <algorithm>
#include <climits>

/*
 * TODO: Add double moves
 * TODO: Update xPossible
 * TODO: Better Heuristic Function
 */

int evaluate(const Graph &g, const GameState &s) {
  int x = s.players[0].pos;
  int minD = 255, sumD = 0;
  for (int d = 1; d <= 5; ++d) {
    int k = g.dist[x][s.players[d].pos];
    if (k == 0)
      return -10000; // caught
    minD = std::min(minD, k);
    sumD += k;
  }
  if (s.round > 24)
    return 10000; // Mr. X escaped

  int safeExits = 0;
  for (auto e : g.adj[x]) {
    bool safe = true;
    for (int d = 1; d <= 5; ++d)
      if (g.dist[e.to][s.players[d].pos] <= 1)
        safe = false;
    safeExits += safe;
  }
  int uncertainty = (int)s.xPossible.count();

  return 20 * minD + 2 * sumD + 15 * safeExits + 3 * uncertainty;
}

constexpr int INF = INT_MAX;

int alphabeta(const Graph &g, const GameState &s, int depth, int alpha,
              int beta) {
  if (depth == 0 || s.game_over())
    return evaluate(g, s);

  std::vector<Move> moves = s.legal_moves(g);

  if (moves.empty())
    return alphabeta(g, s.pass(), depth - 1, alpha, beta);

  if (s.x_to_move()) {
    int best = -INF;
    for (const Move &m : moves) {
      best = std::max(best, alphabeta(g, s.apply(m), depth - 1, alpha, beta));
      alpha = std::max(alpha, best);
      if (alpha >= beta)
        break;
    }
    return best;
  }

  int best = INF;
  for (const Move &m : moves) {
    best = std::min(best, alphabeta(g, s.apply(m), depth - 1, alpha, beta));
    beta = std::min(beta, best);
    if (alpha >= beta)
      break;
  }

  return best;
}

Move best_move(const Graph &g, const GameState &s, int depth) {
  const bool maximise = s.x_to_move();
  int alpha = -INF, beta = INF;
  Move best{};
  for (const Move &m : s.legal_moves(g)) {
    const int v = alphabeta(g, s.apply(m), depth - 1, alpha, beta);
    if (maximise && v > alpha) {
      alpha = v;
      best = m;
    }
    if (!maximise && v < beta) {
      beta = v;
      best = m;
    }
  }
  return best;
}
