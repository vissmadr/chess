import { uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";

const attack = "King's Indian Attack";
const defense = "King's Indian Defense";
const pirc = "Pirc Defense";

// A unique book match can precede the moves that make its advice useful.
const prerequisites = new Map([
  [attack + " · French", ["d7d5", "e7e6", "f1g2"]],
  [attack + " · Sicilian", ["c7c5", "f1g2"]],
  [attack + " · Symmetrical", ["e2e4", "e7e5"]],
  [attack + " · Wahls", ["c7c5", "d7d5"]],
  [attack + " · Yugoslav", ["c7c6", "c8g4"]],
  [attack + " · Pachman", ["d7d5", "e7e5"]],
  [attack + " · Dutch", ["f7f5", "f1g2"]],
  [attack + " · French · Early e4", ["e2e4", "e7e6", "d7d5"]],
  [attack + " · Sicilian · Early e4", ["e2e4", "c7c5"]],
  [attack + " · Caro-Kann", ["e2e4", "c7c6"]],
  [attack + " · Exposed rook", ["b7b6"]],
  [defense + " · Fianchetto", ["f1g2"]],
  [defense + " · English", ["c2c4", "f1g2"]],
  [defense + " · Réti", ["e2e4"]],
  [defense + " · Sämisch · Panno", ["g1e2"]],
  [pirc + " · Sveshnikov", ["f1g2"]],
  [pirc + " · Early Bc4 fork", ["e4e5"]],
]);

export function ideaReady(name: string, game: Game) {
  const required = prerequisites.get(name);
  if (!required) return true;
  const played = new Set<string>();
  for (let current: Game | null = game; current?.lastMove; current = current.previous) {
    played.add(uci(current.lastMove));
  }
  return required.every(move => played.has(move));
}

const ideas = new Map([
  [attack,
    "Nf3 controls e5. The fianchetto with g3 and Bg2 puts the bishop on the long diagonal and clears the way to castle."],
  [attack + " · French",
    "Black’s pawns on e6 and d5 give you a target. Support e4 so you can recapture on that square or push e5 to chase the f6 knight."],
  [attack + " · Sicilian",
    "Black’s c5 pawn controls d4. Build around e4 and d3 so Black has no easy way to trade the c-pawn and open the c-file."],
  [attack + " · Broad center",
    "Black has taken space with three pawns. Attack the middle one on d5 with e4, backed by d3 so you can recapture."],
  [attack + " · Closed center",
    "Black’s pawn on d4 cramps your pieces. Challenge it with c3, then use the e-pawn to attack any pawn that replaces it."],
  [attack + " · Symmetrical",
    "With both e-pawns facing each other, a knight on d2 guards e4 and leaves the c-pawn free to help prepare d4."],
  [attack + " · Wahls",
    "Black’s c5 and d5 pawns claim space. A knight on d2 supports e4, putting pressure on d5 before Black can settle in."],
  [attack + " · Keres",
    "The bishop on g4 can pin your knight to the queen. Developing the bishop to g2 breaks the pin and prepares castling."],
  [attack + " · Keres · Bxf3",
    "Recapturing with the bishop keeps your kingside pawns intact. You also have both bishops, which gain scope as the center opens."],
  [attack + " · Yugoslav",
    "Black holds d5 with c6 and pressures your knight with …Bg4. The d3 pawn and d2 knight support e4 even if Black trades on f3."],
  [attack + " · London setup",
    "The bishop on f5 sits in the path of your e-pawn. A supported e4 attacks both the bishop and d5, gaining time in the center."],
  [attack + " · Pachman",
    "Black’s pawns on d5 and e5 take space but leave d5 open to attack. Use e4 to challenge it while d3 protects your pawn."],
  [attack + " · Dutch",
    "Black’s f-pawn controls e4 but has left the king more exposed. Prepare e4 so that an exchange there opens lines for your pieces."],
  [attack + " · French · Early e4",
    "Use d3 to protect e4 against the French counterattack. A rook on e1 adds support for e5, which can drive away a key kingside defender."],
  [attack + " · Sicilian · Early e4",
    "Use d3 to defend e4. If Black strikes with d5, your knight on d2 helps you hold the center without trading immediately."],
  [attack + " · Caro-Kann",
    "Black has prepared d5 with c6. Support e4 with d3 and Nd2 so you can finish developing even under pressure."],

  [attack + " · Loose e-pawn",
    "Black wants to push e4 and chase your knight. The pawn on d5 cannot defend e5. Take the loose pawn, then retreat when the bishop attacks."],
  [attack + " · Exposed rook",
    "…b6 clears b7 on the long diagonal. Taking on e5 moves your knight off f3. If Black recaptures with the c6 knight, your bishop on g2 can take the rook on a8."],
  [attack + " · Early h-pawn",
    "Black wants to open the h-file. Take space with d4. If …h4 follows, your knight can take because the g3 pawn covers h4 against the rook."],

  [defense,
    "Develop the knight to f6 to control e4. Prepare …Bg7 with …g6 so the bishop can pressure the center when it opens."],
  [defense + " · Classical",
    "Challenge d4 with …e5. If White closes the center with d5, moving the f6 knight frees the f-pawn to attack e4."],
  [defense + " · Classical · Glek",
    "From a6 the knight can reach c5 without blocking the c-pawn. On c5 it attacks e4, and …a5 makes it harder for b4 to chase it away."],
  [defense + " · Classical · Bayonet",
    "White’s b4 starts a queenside race. Moving the knight to h5 clears the way for …f5, while …a5 directly challenges b4."],
  [defense + " · Petrosian",
    "White closes the center before castling. The a-pawn can slow b4 and secure c5 for a knight that will put pressure on e4."],
  [defense + " · Exchange",
    "White offers a queen trade. Recapturing on e5 with the d-pawn opens the d-file so your rook can take it over after the trade."],
  [defense + " · Sämisch",
    "White’s f3 reinforces e4 but takes away the knight’s usual square. Challenge d4 while White is still organizing the kingside."],
  [defense + " · Sämisch · Panno",
    "White may castle queenside. Prepare …b5 with …a6 and …Rb8, aiming to open files toward the king if it goes there."],
  [defense + " · Four Pawns",
    "White’s big center took time to build. Attack d4 before the pieces catch up, then undermine an advanced d5 pawn with …e6."],
  [defense + " · Averbakh",
    "The bishop on g5 pressures your f6 knight. A pawn strike at d4 makes White defend the center before starting a kingside attack."],
  [defense + " · Makogonov",
    "White plays h3 to keep your pieces off g4 and may expand with g4. Strike at d4 with …e5 while White spends time on the wing."],
  [defense + " · Fianchetto",
    "White’s bishop on g2 helps guard the king. Focus on the center, where a knight on d7 supports the …e5 break against d4."],
  [defense + " · London",
    "The London bishop on f4 gives you a target. A well-supported …e5 hits that bishop and the d4 pawn at the same time."],
  [defense + " · English",
    "White’s c4 pawn controls d5. A pawn on e5 backed by d6 takes a share of the center and makes it harder for White to play d4."],
  [defense + " · Réti",
    "White waits to commit the central pawns. Keep d6 ready to support …e5, meeting White’s e4 and controlling d4."],

  [pirc,
    "Use …d6 to control e5 before attacking e4 with the knight. Then …g6 prepares to develop the bishop on g7."],
  [pirc + " · Classical",
    "White develops quietly behind d4 and e4. Pressure d4 to provoke a pawn advance, then look for a square on e5 for your knight."],
  [pirc + " · Classical · Bc4",
    "White’s bishop eyes f7. Once your king is safe, …Nxe4 lures a knight onto e4 so …d5 can fork the knight and bishop."],
  [pirc + " · Austrian",
    "White’s f4 supports an e5 advance. Strike at d4 while White’s king and pieces are still getting into place."],
  [pirc + " · Austrian · e5",
    "White’s e5 drives your knight back. From d7 it attacks the advanced pawn alongside the bishop on g7."],
  [pirc + " · Austrian · Dragon",
    "The c-pawn attacks d4 from the side. If White pushes e5 and e6, the f-pawn can remove the advanced pawn before it disrupts your pieces."],
  [pirc + " · 150 Attack",
    "White is preparing a kingside attack. Use …c6 to support …b5. A further push to b4 can chase away the c3 knight that guards e4."],
  [pirc + " · 150 Attack · Bh6",
    "White wants to trade off your dark-squared bishop. With White’s pieces drawn toward h6, look for counterplay against the knight on c3."],
  [pirc + " · Bayonet",
    "White wants to push h5 and open a file beside your king. Meeting the pawn on h4 with …h5 keeps that file closed."],
  [pirc + " · Byrne",
    "White’s bishop on g5 can team up with the queen on d2. Attack the bishop with …h6 and prepare queenside play in case White castles long."],
  [pirc + " · Sveshnikov",
    "White’s bishop on g2 helps hold e4. Attack the other central pawn with …e5, using d6 to support the advance."],
  [pirc + " · Kholmov",
    "The bishop on c4 targets f7. Castle to put a rook behind that pawn, then use the queen’s knight to attack d4."],
  [pirc + " · Early e5",
    "White plays e5 to chase your knight. After …dxe5 and dxe5, …Qxd1+ costs White castling rights. Now …Ng4 attacks both e5 and f2."],
  [pirc + " · Scholar’s Mate attempt",
    "White wants to mate on f7. Chase the queen with …g6 and block its path from f3 with …Nf6. After the pawn trade, …Ng4 lets both knight and bishop attack e5."],
  [pirc + " · Early Bc4 fork",
    "White targets f7 and pushes e5. Trade on e5 to open the d-file. If the king takes on d1, …Ng4 sets up a fork of king and rook on f2."],
]);

export function repertoireIdea(name: string) {
  return ideas.get(name);
}
