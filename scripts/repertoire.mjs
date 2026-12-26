// Each line ends with a decision for the player. Keep preferred hints first.
export const repertoire = [
  {
    family: "King's Indian Attack",
    side: "white",
    lines: [
      ["French", "Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6 Re1"],
      ["Sicilian", "Nf3 c5 g3 Nc6 Bg2 g6 O-O Bg7 d3 d6 Nbd2 Nf6 e4 O-O Re1"],
      ["Broad center", "Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 Nf6 e4 Be7 Nbd2"],
      ["Closed center", "Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 d4 c3 Nf6 cxd4 cxd4 e3"],
      ["Symmetrical", "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 e5 Nbd2"],
      ["Wahls", "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d5 Nbd2 c5 e4"],
      ["Keres", "Nf3 d5 g3 Bg4 Bg2 Nd7 O-O c6 d3 e5 Nbd2 Ngf6 e4"],
      ["Keres · Bxf3", "Nf3 d5 g3 Bg4 Bg2 Bxf3 Bxf3 e6 O-O Nf6 d3"],
      ["Yugoslav", "Nf3 Nf6 g3 d5 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e5 e4"],
      ["London setup", "Nf3 Nf6 g3 d5 Bg2 c6 O-O Bf5 d3 e6 Nbd2 h6 e4"],
      ["Pachman", "Nf3 d5 g3 g6 Bg2 Bg7 O-O e5 d3 Ne7 e4 O-O Nbd2"],
      ["Dutch", "Nf3 f5 g3 Nf6 Bg2 g6 O-O Bg7 d3 O-O Nbd2 d6 e4"],
      ["French · Early e4", "e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5 g3 Nc6 Bg2 Be7 O-O O-O Re1"],
      ["Sicilian · Early e4", "e4 c5 Nf3 e6 d3 Nc6 g3 d5 Nbd2 Nf6 Bg2 Be7 O-O O-O Re1"],
      ["Caro-Kann", "e4 c6 d3 d5 Nd2 e5 Ngf3 Bd6 g3 Nf6 Bg2 O-O O-O"],
      ["Loose e-pawn", "Nf3 d5 g3 e5 Nxe5 Bd6 Nf3 Nf6 Bg2 O-O O-O"],
      ["Exposed rook", "Nf3 Nc6 g3 Nf6 Bg2 e5 d3 Bc5 O-O O-O Nbd2 b6 Nxe5 Nxe5 Bxa8"],
      ["Early h-pawn", "Nf3 d5 g3 h5 d4 h4 Nxh4 Rxh4 gxh4 e5 dxe5"],
    ],
    // Alternate orders and replies. A null name inherits the variations at the position the route rejoins.
    routes: [
      ["French", "Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 dxe4 dxe4"],
      ["Sicilian", "Nf3 c5 g3 Nc6 Bg2 g6 O-O Bg7 d3 d6 e4 Nf6 Nbd2"],
      ["Broad center", "Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 Nf6 Nbd2 Be7 e4"],
      ["Symmetrical", "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 Nbd2 e5 e4"],
      ["Pachman", "Nf3 d5 g3 g6 Bg2 Bg7 O-O e5 d3 Ne7 Nbd2 O-O e4"],
      ["French", "Nf3 e6 g3 d5 Bg2 Nf6 O-O c5 d3 Nc6 Nbd2 Be7 e4 O-O Re1"],
      ["French", "Nf3 d5 g3 c5 Bg2 Nf6 O-O e6 d3 Nc6 Nbd2 Be7 e4 O-O Re1"],
      [null, "Nf3 c5 g3 Nc6 Bg2 d5 O-O e5 d3"],
      [null, "Nf3 Nf6 g3 d5 Bg2 g6 O-O Bg7 d3 O-O Nbd2"],
      ["Symmetrical", "Nf3 g6 g3 Bg7 Bg2 d6 O-O Nf6 d3 O-O e4"],
      ["London setup", "Nf3 c6 g3 d5 Bg2 Nf6 O-O Bf5 d3"],
      ["Yugoslav", "Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3"],
      ["French", "Nf3 Nf6 g3 d5 Bg2 e6 O-O Be7 d3"],
      ["Sicilian", "e4 c5 d3 Nc6 Nf3 g6 g3 Bg7 Bg2 d6 O-O Nf6 Nbd2"],
      ["French · Early e4", "e4 e6 d3 d5 Nf3 Nf6 Nbd2 c5 g3"],
      ["French · Early e4", "e4 e6 Nf3 d5 d3 Nf6 Nbd2 c5 g3"],
      ["French", "Nf3 e6 e4 d5 d3 Nf6 Nbd2 c5 g3"],
      ["Sicilian", "Nf3 c5 e4 e6 d3 Nc6 g3"],
      ["Caro-Kann", "e4 c6 Nf3 d5 d3 Nf6 Nbd2 e5 g3 Bd6 Bg2 O-O O-O"],
      ["Caro-Kann", "Nf3 c6 e4 d5 d3 Nf6 Nbd2 e5 g3 Bd6 Bg2 O-O O-O"],
      ["French · Early e4", "e4 e6 d3 d5 Nd2 c5 Ngf3 Nc6 g3 Nf6 Bg2"],
    ],
  },
  {
    family: "King's Indian Defense",
    side: "black",
    lines: [
      // ...Na6 keeps the c-pawn free. After d5, ...Nc5 pressures e4 and ...a5 discourages b4.
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 Na6 O-O e5 d5 Nc5 Qc2 a5"],
      ["Classical", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 f3 f5"],
      ["Classical · Bayonet", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 b4 Nh5"],
      ["Petrosian", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 a5"],
      ["Exchange", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 d5 e6"],
      ["Sämisch · Panno", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 Nc6 Nge2 a6 Qd2 Rb8"],
      ["Four Pawns", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6"],
      ["Averbakh", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 e6"],
      ["Makogonov", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Be3 e5"],
      ["Fianchetto", "d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5"],
      ["London", "d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 O-O Nbd7 h3 Re8 Nbd2 e5"],
      ["English", "c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O d3 d6 Nf3 e5"],
      ["Réti", "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 e5"],
    ],
    routes: [
      [null, "d4 Nf6 Nf3 g6 c4 Bg7 Nc3 O-O e4 d6"],
      [null, "c4 Nf6 d4 g6 Nc3 Bg7 e4 d6"],
      [null, "Nf3 Nf6 d4 g6 c4 Bg7 Nc3 O-O"],
      ["Fianchetto", "d4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nf3 d6"],
      [null, "d4 Nf6 c4 g6 Nc3 Bg7 Nf3 d6 e4 O-O"],
      ["London", "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O Nbd7 c3 Re8 Nbd2 e5"],
      ["London", "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O Nbd7 h3 Re8 c3 b6 Nbd2 Bb7"],
      ["London", "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O Nbd7 c3 Re8 h3 b6"],
      ["London", "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Bd3 d6 O-O Nbd7 c3 Re8 Nbd2 e5"],
      ["London", "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O Nbd7 h3 e5"],
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Na6"],
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 Na6 Be3 e5 O-O Ng4"],
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 Na6 O-O e5 Be3 Ng4 Bg5 Qe8"],
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 Na6 O-O e5 Re1 exd4 Nxd4 Nc5"],
      ["Classical · Glek", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 Na6 O-O e5 dxe5 dxe5 Qxd8 Rxd8"],
      ["Classical", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Be3 f5"],
      ["Classical", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Nd2 a5"],
      ["Classical · Bayonet", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 b4 a5"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 Nge2 Nc6"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 dxc5 dxc5 Qxd8 Rxd8"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 c5"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 Nbd7 Qd2 c5 Nge2 a6"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c6 Bd3 a6"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 c6 Be3 a6 Qd2 b5"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 c6 Be3 Qa5 Qd2 a6 Bd3 b5"],
      ["Sämisch", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 Nfd7 Be3 e5 d5 Bh6 Bxh6 Qh4+ g3 Qxh6"],
      ["Four Pawns", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 Na6 Be2 e5 fxe5 dxe5 d5 Nc5"],
      ["Averbakh", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 Na6 Qd2 e5 d5 Nc5 f3 a5"],
      ["Averbakh", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 Na6 Nf3 e5"],
    ],
  },
  {
    family: "Pirc Defense",
    side: "black",
    lines: [
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Nc6 d5 Ne5 Nxe5 dxe5"],
      ["Classical · Bc4", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Bc4 O-O O-O Nxe4 Nxe4 d5"],
      ["Austrian", "e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Nc6 O-O e5"],
      ["Austrian · e5", "e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O e5 Nfd7"],
      ["Austrian · Dragon", "e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 c5 Bb5+ Bd7 e5 Ng4 e6 fxe6"],
      // Against Be3 and Qd2, start queenside play before committing the king.
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 b5 O-O-O b4 Nb1 Nxe4"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 Bh6 Bxh6 Qxh6 Qa5"],
      ["Bayonet", "e4 d6 d4 Nf6 Nc3 g6 Be2 Bg7 h4 h5"],
      ["Byrne", "e4 d6 d4 Nf6 Nc3 g6 Bg5 Bg7 Qd2 h6 Be3 c6 f3 b5 O-O-O Nbd7"],
      ["Sveshnikov", "e4 d6 d4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nge2 e5"],
      ["Kholmov", "e4 d6 d4 Nf6 Nc3 g6 Bc4 Bg7 Qe2 O-O Nf3 Nc6"],
      ["Early e5", "e4 d6 d4 Nf6 e5 dxe5 dxe5 Qxd1 Kxd1 Ng4"],
      ["Scholar’s Mate attempt", "e4 d6 Qh5 g6 Qf3 Nf6 Bc4 Bg7 d4 O-O e5 dxe5 dxe5 Ng4"],
      ["Early Bc4 fork", "e4 d6 Bc4 Nf6 Nc3 g6 d4 Bg7 e5 dxe5 dxe5 Qxd1+ Kxd1 Ng4 f4 Nf2+"],
    ],
    routes: [
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Nc6 h3 e5"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Nc6 Be3 e5"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 a4 Nbd7"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 Re1 b5"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Bg4 h3 Bxf3 Bxf3 Nbd7"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O Bg4 Be3 Nc6"],
      ["Austrian", "e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6 O-O c5"],
      ["Austrian · Dragon", "e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 c5 dxc5 Qa5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Nbd7 g4 b4 Nce2 a5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 f3 b5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Nbd7 h4 h5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Nbd7 a4 b4"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Qa5 g4 b4"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Qa5 O-O-O Nbd7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 Be3 b5 Qd2 Bg7 O-O-O b4"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 Bg7 Be3 c6 Qd2 b5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 f3 c6 Qd2 b5"],
      // White can stop ...b5 with a4 or prepare e5 with Nf3.
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 f3 c6 a4 Bg7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 a4 Bg7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Nf3 Bg7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 h3 Nbd7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 b5 Bd3 Nbd7 Nf3 e5"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 b5 Bh6 b4 Nd1 Nxe4"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 b5 f3 Nbd7 O-O-O Nb6"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 Nbd7 O-O-O b5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 a6 Qd2 b5 O-O-O Nbd7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 O-O-O b5 f3 Nbd7"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 O-O-O b5 Bh6 Bxh6 Qxh6 b4"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 Bh6 Bxh6 Qxh6 Nbd7"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 Bh6 Bxh6 Qxh6 e5"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 Nf3 b5"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Bh6 Bxh6 Qxh6 Nbd7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 a6 O-O-O b5"],
      ["150 Attack · Bh6", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 a6 Bh6 Bxh6 Qxh6 Nbd7"],
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 Bg7 O-O-O b5"],
      // Castling is playable, but keep it behind the two queenside plans in hint order.
      ["150 Attack", "e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 O-O O-O-O c6"],
      [null, "e4 d6 Nf3 Nf6 Nc3 g6 d4 Bg7"],
      [null, "e4 d6 Nc3 Nf6 d4 g6"],
      ["Classical", "e4 d6 d4 Nf6 Nc3 g6 Be2 Bg7 Nf3 O-O"],
      ["Classical · Bc4", "e4 d6 d4 Nf6 Nc3 g6 Bc4 Bg7 Nf3 O-O"],
    ],
  },
];

// Shuffle the development moves while preserving dependencies and the
// opponent's replies. The generator verifies each order rejoins the line.
function developmentOrders(remaining, played = []) {
  if (!remaining.length) return [played];
  const orders = [];
  for (const move of remaining) {
    if (move === "Bg2" && remaining.includes("g3")) continue;
    if (move === "Bg7" && remaining.includes("g6")) continue;
    if (move === "O-O" && remaining.some(other => other.startsWith("N") || other.startsWith("B"))) continue;
    const rest = remaining.filter(other => other !== move);
    orders.push(...developmentOrders(rest, [...played, move]));
  }
  return orders;
}

const whiteOrders = developmentOrders(["Nf3", "g3", "Bg2", "O-O", "d3"]);
const blackOrders = developmentOrders(["Nf6", "g6", "Bg7", "O-O", "d6"]);

export function transpositions(line, side) {
  const tokens = line.split(" ");
  // The queen chase depends on playing ...g6 immediately after Qh5.
  if (tokens[2] === "Qh5") return [];
  const offset = side === "white" ? 0 : 1;
  const setup = tokens.filter((_, i) => i % 2 === offset).slice(0, 5);
  const orders = side === "white" ? whiteOrders : blackOrders;
  // Some lines branch before castling. Preserve that decision.
  const length = setup.includes("O-O") ? 5 : 4;
  if (!orders.some(order => order.slice(0, length).every((move, i) => move === setup[i]))) return [];
  const alternatives = [];
  for (const order of orders) {
    if (length === 4 && order[4] !== "O-O") continue;
    // In the Pirc, cover e5 before developing the knight.
    if (side === "black" && tokens[0] === "e4" && order.indexOf("Nf6") < order.indexOf("d6")) continue;
    // The Keres bishop targets the knight on f3.
    if (tokens[3] === "Bg4" && order.indexOf("Nf3") > 1) continue;
    const moves = [...tokens];
    for (let i = 0; i < length; i++) moves[i * 2 + offset] = order[i];
    const alternative = moves.join(" ");
    if (alternative !== line) alternatives.push(alternative);
  }
  return alternatives;
}
