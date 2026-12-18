import { createEffect, createMemo, createSignal, createUniqueId, on, onCleanup, Show } from "solid-js";
import { matchingMoves, notation, pieceAt, squareName } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import { Icon } from "./Icon";
import { describe } from "./piece-art";
import gameStyles from "./GameView.module.css";
import styles from "./MoveInput.module.css";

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
  canPlay: () => boolean,
  flipped: () => boolean,
  play: (move: Move) => boolean,
) {
  const [enabled, setEnabled] = createSignal(false);
  const isOpen = createMemo(() => enabled() && canPlay());
  const [entry, setEntry] = createSignal("");
  const [hasFocus, setHasFocus] = createSignal(false);
  const [error, setError] = createSignal("");
  const matches = createMemo(() => {
    const text = entry();
    return text ? matchingMoves(game(), text) : [];
  });
  const uniqueMove = () => matches().length === 1 ? matches()[0] : undefined;
  const preview = () => hasFocus() ? uniqueMove() : undefined;
  const helpId = createUniqueId();
  const statusId = createUniqueId();
  let toggle!: HTMLButtonElement;
  let input!: HTMLInputElement;

  function edit(value: string) {
    setEntry(value);
    setError("");
  }

  createEffect(on([game, flipped], () => edit("")));

  createEffect(() => {
    if (!isOpen()) return;
    input.focus();
    onCleanup(() => {
      setHasFocus(false);
      edit("");
    });
  });

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (!/^[a-hknqro0/]$/i.test(event.key)) return;
    const target = event.target;
    if (target !== document.body) {
      if (!(target instanceof HTMLButtonElement) || target.closest("dialog")) return;
      if (!toggle.closest("main")?.contains(target)) return;
    }
    event.preventDefault();
    if (event.key !== "/") edit(event.key);
    if (isOpen()) input.focus();
    else setEnabled(true);
  }

  createEffect(() => {
    if (!canPlay()) return;
    document.addEventListener("keydown", handleShortcut);
    onCleanup(() => document.removeEventListener("keydown", handleShortcut));
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    input.focus();
    const move = uniqueMove();
    if (move && play(move)) return;
    const choices = matches().map(candidate => notation(game(), candidate));
    setError(choices.length > 1 ? choices.join(" or ") : "Illegal move");
    input.select();
  }

  function Toggle() {
    return (
      <button ref={toggle} disabled={!canPlay()} aria-pressed={enabled()} aria-expanded={isOpen()}
        aria-label="Type a move" aria-keyshortcuts="/" title={enabled() ? "Close move input" : "Type a move (/)"}
        onClick={() => setEnabled(value => !value)}>
        <Icon name={enabled() ? "hideKeyboard" : "keyboard"} />
      </button>
    );
  }

  function Controls() {
    const turn = () => game().position.turn === "white" ? "White to move" : "Black to move";
    return (
      <Show when={isOpen()}>
        <form class={styles.entry} onSubmit={submit} onKeyDown={event => {
          if (event.key !== "Escape" || event.isComposing) return;
          setEnabled(false);
          toggle.focus();
        }}>
          <span id={helpId} hidden>Type a move like e4, Nf3 or e2e4. Press Enter to play or Escape to close.</span>
          <span id={statusId} role="status" class={error() ? styles.error : gameStyles.spoken}>
            {error() || describeLastMove(game()) + turn()}
          </span>
          <div class={styles.field}>
            <input ref={input} aria-label="Chess move" aria-describedby={statusId + " " + helpId} aria-invalid={!!error()}
              autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false}
              value={entry()} onInput={event => edit(event.currentTarget.value)}
              onFocus={() => setHasFocus(true)} onBlur={() => setHasFocus(false)} />
            <button type="submit" aria-label="Play move" title="Play move (Enter)"><Icon name="enter" /></button>
          </div>
        </form>
      </Show>
    );
  }

  return { Toggle, Controls, preview };
}
