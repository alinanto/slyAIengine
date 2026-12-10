#include "game_types.h"
#include "graph_data.h"

/* Helpers */

constexpr bool is_reveal(uint8_t round) {
  for (uint8_t i = 0; i < N_REVEAL_STATIONS; ++i) {
    if (REVEAL_ROUNDS[i] == round)
      return true;
  }
  return false;
}

inline uint8_t modes_for(Ticket t) {
  switch (t) {
  case T_TAXI:
    return TAXI;
  case T_BUS:
    return BUS;
  case T_UG:
    return UNDERGROUND;
  case T_BLACK:
    return TAXI | BUS | UNDERGROUND | FERRY;
  default:
    return 0;
  }
}

/* Graph Functions */

void Graph::compute_dist() {
  uint8_t allowed = TAXI | BUS | UNDERGROUND;
  const uint8_t INF = 255;
  dist.assign(n + 1, std::vector<uint8_t>(n + 1, INF));

  for (int v = 1; v <= n; ++v) {
    dist[v][v] = 0;
    for (const Edge &e : adj[v])
      if (e.modes & allowed)
        dist[v][e.to] = 1;
  }

  for (int k = 1; k <= n; ++k)
    for (int i = 1; i <= n; ++i) {
      if (dist[i][k] == INF)
        continue;
      for (int j = 1; j <= n; ++j)
        if (dist[i][k] + dist[k][j] < dist[i][j])
          dist[i][j] = dist[i][k] + dist[k][j];
    }
};

void Graph::load_classic() {
  n = NUM_NODES;
  adj.resize(n + 1);
  for (int v = 1; v <= n; ++v)
    adj[v].assign(EDGES + OFFSET[v], EDGES + OFFSET[v + 1]);
  compute_dist();
}

/* GameState Functions */

bool GameState::occupied_by_detective(int node) const {
  for (int d = 1; d < N_PLAYERS; ++d) {
    if (d != to_move && players[d].pos == node)
      return true;
  }
  return false;
}

std::vector<Move> GameState::legal_moves(const Graph &g) const {
  std::vector<Move> out = std::vector<Move>();
  const Player &p = players[to_move];
  for (const Edge &e : g.adj[p.pos]) {
    if (occupied_by_detective(e.to))
      continue;
    for (int t = T_TAXI; t < NUM_TICKETS; ++t) {
      if (p.tickets[t] && (e.modes & modes_for((Ticket)t)))
        out.push_back({e.to, (Ticket)t});
    }
  }
  return out;
}

void GameState::advance_turn() {
  to_move = (to_move + 1) % 6;
  if (to_move == 0)
    round++;
}

bool GameState::game_over() const {
  for (int d = 1; d <= 5; ++d)
    if (players[d].pos == players[0].pos)
      return true;
  return round > 24;
}

GameState GameState::apply(const Move &m) const {
  GameState s = *this;
  Player &p = s.players[s.to_move];
  p.pos = m.to;
  p.tickets[m.t]--;
  if (s.to_move > 0)
    s.players[0].tickets[m.t]++;
  s.advance_turn();
  return s;
}

GameState GameState::pass() const {
  GameState s = *this;
  s.advance_turn();
  return s;
}
