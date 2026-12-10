#pragma once

#include <array>
#include <bitset>
#include <cstdint>
#include <optional>
#include <span>
#include <vector>

#define N_PLAYERS 6
#define N_STATIONS 200
#define N_ROUNDS 24
#define N_REVEAL_STATIONS 5

enum Transport : uint8_t { TAXI = 1, BUS = 2, UNDERGROUND = 4, FERRY = 8 };

constexpr std::array<uint8_t, N_REVEAL_STATIONS> REVEAL_ROUNDS = {3, 8, 13, 18,
                                                                  24};

struct Edge {
  uint16_t to;
  uint8_t modes;
}; // modes is a bitmask

class Graph {
public:
  int n = 0;
  std::vector<std::vector<Edge>> adj;
  std::vector<std::vector<uint8_t>> dist;

  void load_classic();

private:
  void compute_dist();
};

enum Ticket { T_TAXI, T_BUS, T_UG, T_BLACK, T_DOUBLE, NUM_TICKETS };

class Player {
public:
  int pos;
  std::array<uint8_t, NUM_TICKETS> tickets;
};

struct Move {
  uint16_t to;
  Ticket t;
};

class GameState {
public:
  std::array<Player, N_PLAYERS> players; // index 0 is for Mr. X

  uint8_t to_move;
  uint8_t round;

  std::bitset<N_STATIONS> xPossible; // where Mr. X could be, for the detectives
  std::array<uint8_t, N_ROUNDS> xTickets; // the public log of Mr. X's tickets
  uint16_t xLastSeen;

  std::vector<Move> legal_moves(const Graph &g) const;
  GameState apply(const Move &m) const;
  GameState pass() const;
  bool game_over() const;
  bool x_to_move() const { return to_move == 0; }

private:
  bool occupied_by_detective(int node) const;
  void advance_turn();
};
