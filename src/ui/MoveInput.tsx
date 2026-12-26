import { createEffect, createMemo, createSignal, createUniqueId, on, onCleanup } from "solid-js";
import { matchingMoves, movePrefixLength, notation, pieceAt, promotions, squareName } from "../rules/index.ts";
import type { Game, Move, Promotion } from "../rules/index.ts";
import type { Command } from "./hotkeys";
import { Icon } from "./Icon";
import { describe } from "./board/piece-art";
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

function filterEntry(text: string) {
  return text.replace(/[^a-h0-8knqrox=+#-]/gi, "");
}

function prevent(event: Event) {
  event.preventDefault();
}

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
  readOnly: () => boolean,
  waiting: () => boolean,
  flipped: () => boolean,
  play: (move: Move) => boolean,
) {
  const enabled = createMemo(available);
  const [entry, setEntry] = createSignal("");
  const [hasFocus, setHasFocus] = createSignal(false);
  const [error, setError] = createSignal("");
  const [pending, setPending] = createSignal<Move>();
  const choice = createMemo(() => pending() ? matchPromotion(entry()) : undefined);
  const matches = createMemo(() => {
    const text = entry();
    return text && !pending() && !waiting() ? matchingMoves(game(), text) : [];
  });
  const validLength = createMemo(() => {
    const text = entry();
    if (!text) return 0;
    if (pending()) return matchPromotion(text.charAt(0)) ? 1 : 0;
    return waiting() || matches().length ? text.length : movePrefixLength(game(), text);
  });
  const candidate = createMemo(() => {
    const moves = matches();
    const first = moves[0];
    if (!first) return;
    if (moves.length === 1) return { move: first, needsChoice: false };
    if (moves.every(move =>
      move.promotion && move.from === first.from && move.to === first.to)) {
      return { move: first, needsChoice: true };
    }
  });
  const preview = () => hasFocus() ? candidate()?.move : undefined;
  const helpId = createUniqueId();
  const statusId = createUniqueId();
  let input!: HTMLInputElement;

  function edit(value: string) {
    setEntry(value);
    setError("");
  }

  function beforeInput(event: InputEvent) {
    if (!event.cancelable || !event.data) return;
    if (filterEntry(event.data) !== event.data) return event.preventDefault();
    if (error()) edit("");
  }

  function handleInput() {
    const text = filterEntry(input.value);
    if (input.value !== text) input.value = text;
    edit(text);
  }

  function requestPromotion({ from, to }: Move) {
    setPending({ from, to });
    edit("");
  }

  function choose(promotion: Promotion) {
    const move = pending();
    if (!move) return;
    if (!play({ ...move, promotion })) cancel();
  }

  function cancel() {
    edit("");
    setPending(undefined);
  }

  const promotion: PromotionInput = { pending, choice, request: requestPromotion, choose, cancel, inputFocused: hasFocus };

  function clear() {
    edit("");
  }

  createEffect(on(game, current => {
    setPending(undefined);
    setError("");
    if (current.result) clear();
  }));
  createEffect(on([flipped, enabled], clear));

  function handleShortcut(event: KeyboardEvent, command: Command | undefined) {
    if (!enabled()) return;
    const target = event.target;
    if (command === "Toggle move input") {
      if (target !== document.body && target !== input) {
        const control = target instanceof HTMLInputElement && (target.type === "range" || target.type === "checkbox");
        if (!(target instanceof HTMLButtonElement) && !control) return;
      }
      event.preventDefault();
      if (target === input) input.blur();
      else input.focus();
      return;
    }
    if (event.key === "Escape" && target instanceof HTMLElement && input.form?.contains(target)) {
      edit("");
      if (!pending()) target.blur();
    }
    if (command === "Confirm" && target === input) {
      event.preventDefault();
      if (waiting()) return;
      if (pending() ? choice() : candidate()) input.form?.requestSubmit();
      else edit("");
    }
  }

  createEffect(() => {
    if (!hasFocus()) return;
    function leaveField(event: PointerEvent) {
      if (event.target instanceof Node && !input.parentElement?.contains(event.target)) input.blur();
    }
    document.addEventListener("pointerdown", leaveField, true);
    onCleanup(() => document.removeEventListener("pointerdown", leaveField, true));
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (readOnly() || waiting()) return;
    input.focus();
    if (pending()) {
      const selected = choice();
      if (selected === "cancel") return cancel();
      if (selected) return choose(selected);
      return setError("Choose Q, N, R or B, or cancel with X or C.");
    }
    const match = candidate();
    if (match?.needsChoice) return requestPromotion(match.move);
    if (match) {
      if (!play(match.move)) edit("");
      return;
    }
    const choices = matches().map(candidate => notation(game(), candidate));
    setError(choices.length > 1 ? choices.join(" or ") : "Illegal move");
  }

  function Controls(props: { toggle: string | undefined; confirm: string | undefined }) {
    const confirmKeys = () => props.confirm ? "Enter or " + props.confirm : "Enter";
    let letters!: HTMLSpanElement;
    const [caretPosition, setCaretPosition] = createSignal("0ch");
    function syncCaret() {
      setCaretPosition(`calc(${input.selectionEnd ?? 0}ch - ${input.scrollLeft}px)`);
    }

    const turn = () => game().position.turn === "white" ? "White to move" : "Black to move";
    const submitLabel = () => choice() === "cancel" ? "Cancel promotion" : "Play move";
    return (
      <form class={styles.entry} onSubmit={submit} onFocusOut={event => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) edit("");
      }}>
        <span id={helpId} hidden>{pending()
          ? "Type Q for queen, N for knight, R for rook, B for bishop, or X or C to cancel. Press " + confirmKeys() + " to confirm."
          : "Type a move like e4, Nf3 or e2e4. Press " + confirmKeys() + " to play or Escape to clear."}</span>
        <span id={statusId} role="status" class={gameStyles.spoken}>
          {error() || (pending() ? "Choose a promotion piece." : describeLastMove(game()) + (game().result ? "" : turn()))}
        </span>
        <div class={styles.field} data-rejected={!!error()} onMouseDown={event => {
          if (event.target !== event.currentTarget || event.button !== 0) return;
          event.preventDefault();
          input.focus();
        }}>
          <span ref={letters} class={styles.letters} aria-hidden="true">
            {entry().slice(0, validLength())}<span>{entry().slice(validLength())}</span>
          </span>
          <input ref={input} maxlength={8} disabled={!enabled()} readOnly={readOnly()}
            aria-label="Chess move" aria-keyshortcuts={props.toggle}
            aria-describedby={statusId + " " + helpId} aria-invalid={!!error() || validLength() < entry().length}
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false}
            value={entry()} onBeforeInput={beforeInput} onInput={() => {
              handleInput();
              syncCaret();
            }}
            onScroll={() => {
              letters.scrollLeft = input.scrollLeft;
              syncCaret();
            }}
            onCopy={prevent} onCut={prevent} onPaste={prevent} onDrop={prevent}
            on:selectionchange={() => {
              if (input.selectionStart !== input.selectionEnd) input.selectionStart = input.selectionEnd;
              syncCaret();
            }}
            onFocus={() => {
              setHasFocus(true);
              syncCaret();
            }} onBlur={() => setHasFocus(false)} />
          <span class={styles.caret} style={{ "--caret-position": caretPosition() }} aria-hidden="true" />
          <button type="submit" disabled={!enabled() || readOnly() || waiting()} aria-label={submitLabel()}
            aria-keyshortcuts={props.confirm ? "Enter " + props.confirm : "Enter"}
            title={submitLabel() + " (" + confirmKeys() + ")"}>
            <Icon name="enter" />
          </button>
        </div>
      </form>
    );
  }

  return { Controls, preview, promotion, handleShortcut, clear, isMoveField: (target: EventTarget) => target === input };
}
