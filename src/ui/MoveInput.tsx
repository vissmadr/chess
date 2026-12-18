import { createEffect, createMemo, createSignal, createUniqueId, on, onCleanup } from "solid-js";
import { matchingMoves, notation, pieceAt, promotions, squareName } from "../rules/index.ts";
import type { Game, Move, Promotion } from "../rules/index.ts";
import { Icon } from "./Icon";
import { describe } from "./piece-art";
import type { PuzzleCommand } from "./Practice";
import gameStyles from "./GameView.module.css";
import styles from "./MoveInput.module.css";

export type PromotionInput = {
  pending: () => Move | undefined;
  choice: () => Promotion | "cancel" | undefined;
  request: (move: Move) => void;
  choose: (piece: Promotion) => void;
  cancel: () => void;
  inputFocused: () => boolean;
};

function matchPromotion(text: string): Promotion | "cancel" | undefined {
  const key = text.toLowerCase();
  if (key === "x" || key === "c") return "cancel";
  return promotions.find(piece => piece === key);
}

function describeLastMove(game: Game) {
  const { previous, lastMove } = game;
  if (!previous || !lastMove) return "";
  const { from, to, capture, promotion, castle } = lastMove;
  const piece = describe(pieceAt(previous.position.squares, from));
  if (castle) return piece + (to > from ? " castles kingside. " : " castles queenside. ");
  const action = capture === undefined ? " to " : " captures on ";
  const promoted = promotion ? ", promoting to " + describe(pieceAt(game.position.squares, to)) : "";
  return piece + " from " + squareName(from) + action + squareName(to) + promoted + ". ";
}

export function createMoveInput(
  game: () => Game,
  available: () => boolean,
  flipped: () => boolean,
  play: (move: Move) => boolean,
  puzzleCommand: (key: string) => PuzzleCommand | undefined,
) {
  const enabled = createMemo(available);
  const [entry, setEntry] = createSignal("");
  const [hasFocus, setHasFocus] = createSignal(false);
  const [error, setError] = createSignal("");
  const [pending, setPending] = createSignal<Move>();
  const choice = createMemo(() => pending() ? matchPromotion(entry().trim()) : undefined);
  const command = createMemo(() => matchCommand(entry().trim()));
  const matches = createMemo(() => {
    const text = entry();
    return text && !pending() ? matchingMoves(game(), text) : [];
  });
  const candidate = createMemo(() => {
    const moves = matches();
    const first = moves[0];
    if (!first) return;
    if (moves.length === 1) return { move: first, needsChoice: false };
    if (first.promotion && moves.every(move =>
      move.promotion && move.from === first.from && move.to === first.to)) {
      return { move: first, needsChoice: true };
    }
  });
  const preview = () => hasFocus() ? candidate()?.move : undefined;
  const helpId = createUniqueId();
  const statusId = createUniqueId();
  let input!: HTMLInputElement;

  function matchCommand(text: string) {
    if (pending() || text.length !== 1) return;
    return puzzleCommand(text.toLowerCase());
  }

  function edit(value: string) {
    setEntry(value);
    setError("");
  }

  function requestPromotion({ from, to }: Move) {
    setPending({ from, to });
    edit("");
  }

  function choose(promotion: Promotion) {
    const move = pending();
    if (!move) return;
    if (!play({ ...move, promotion })) throw new Error("Invalid pending promotion.");
  }

  function cancel() {
    edit("");
    setPending(undefined);
  }

  const promotion: PromotionInput = { pending, choice, request: requestPromotion, choose, cancel, inputFocused: hasFocus };

  createEffect(on(game, () => setPending(undefined)));
  createEffect(on([game, flipped, enabled], () => edit("")));
  // A pending download can make the same entry valid without another keystroke.
  createEffect(on(command, () => setError("")));

  function canStartEntry(key: string) {
    if (pending()) return !!matchPromotion(key);
    return /^[a-hknqro0]$/i.test(key) || !!matchCommand(key);
  }

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target !== document.body && target !== input) {
      if (!(target instanceof HTMLButtonElement)) return;
      if (!input.closest("main")?.contains(target)) return;
    }
    if (event.key === "Escape") {
      if (target instanceof HTMLElement && input.form?.contains(target)) {
        edit("");
        if (!pending()) target.blur();
      }
      return;
    }
    if (target === input) return;
    if (event.key !== "/" && !canStartEntry(event.key)) return;
    event.preventDefault();
    if (event.key !== "/") edit(event.key);
    input.focus();
  }

  createEffect(() => {
    if (!enabled()) return;
    document.addEventListener("keydown", handleShortcut);
    onCleanup(() => document.removeEventListener("keydown", handleShortcut));
  });

  function reject(message: string) {
    setError(message);
    input.select();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    input.focus();
    if (pending()) {
      const selected = choice();
      if (selected === "cancel") return cancel();
      if (selected) return choose(selected);
      return reject("Choose Q, N, R or B, or cancel with X or C.");
    }
    const action = command();
    if (action) {
      if ("error" in action) return reject(action.error);
      edit("");
      return action.run();
    }
    const match = candidate();
    if (match?.needsChoice) return requestPromotion(match.move);
    if (match && play(match.move)) return;
    const choices = matches().map(candidate => notation(game(), candidate));
    reject(choices.length > 1 ? choices.join(" or ") : "Illegal move");
  }

  function Controls() {
    const turn = () => game().position.turn === "white" ? "White to move" : "Black to move";
    const submitLabel = () => {
      if (choice() === "cancel") return "Cancel promotion";
      const action = command();
      return action && "label" in action ? action.label : "Play move";
    };
    return (
      <form class={styles.entry} onSubmit={submit}>
        <span id={helpId} hidden>{pending()
          ? "Type Q for queen, N for knight, R for rook, B for bishop, or X or C to cancel. Press Enter to confirm."
          : "Type a move like e4, Nf3 or e2e4. Press Enter to play or Escape to clear."}</span>
        <span id={statusId} role="status" class={gameStyles.spoken}>
          {error() || (pending() ? "Choose a promotion piece." : describeLastMove(game()) + (game().result ? "" : turn()))}
        </span>
        <div class={styles.field}>
          <input ref={input} disabled={!enabled()} aria-label="Chess move" aria-keyshortcuts="/"
            aria-describedby={statusId + " " + helpId} aria-invalid={!!error()}
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false}
            value={entry()} onInput={event => edit(event.currentTarget.value)}
            onFocus={() => setHasFocus(true)} onBlur={() => setHasFocus(false)} />
          <button type="submit" disabled={!enabled()} aria-label={submitLabel()} title={submitLabel() + " (Enter)"}>
            <Icon name="enter" />
          </button>
        </div>
      </form>
    );
  }

  return { Controls, preview, promotion };
}
