import { onCleanup } from "solid-js";
import type { Game } from "../../rules/index.ts";
import boardUrl from "./board.wav";

// Offset and duration in seconds in board.wav.
const clips = {
  move: [0, 0.15],
  capture: [0.15, 0.25],
  castle: [0.4, 0.3],
  promotion: [0.7, 0.25],
  check: [0.95, 0.25],
  mate: [1.2, 0.35],
  draw: [1.55, 0.25],
} as const;

function boardSound(game?: Game): keyof typeof clips {
  if (!game) return "move";
  if (game.result) return game.result === "Checkmate" ? "mate" : "draw";
  if (game.checkedKing !== null) return "check";
  const move = game.lastMove;
  if (move?.promotion) return "promotion";
  if (move?.castle) return "castle";
  if (move?.capture !== undefined) return "capture";
  return "move";
}

async function loadSounds(context: AudioContext) {
  const response = await fetch(boardUrl);
  if (!response.ok) throw new Error(`Could not load board sounds (HTTP ${response.status}).`);
  return context.decodeAudioData(await response.arrayBuffer());
}

function openAudio() {
  const context = new AudioContext();
  const gain = context.createGain();
  gain.connect(context.destination);
  const sounds = loadSounds(context).catch(error => {
    console.warn("Could not load board sounds.", error);
    return undefined;
  });
  return { context, gain, sounds };
}

export function createBoardSounds(outputGain: () => number) {
  let audio: ReturnType<typeof openAudio> | undefined;
  const input = new AbortController();

  function prepare() {
    try {
      audio ??= openAudio();
      const { context } = audio;
      if (context.state === "running") input.abort();
      else if (context.state === "suspended") {
        void context.resume().then(() => input.abort())
          .catch(error => console.warn("Could not resume board sounds.", error));
      }
      return audio;
    } catch (error) {
      console.warn("Could not start board sounds.", error);
    }
  }

  // Unlock audio on the first gesture, even if the first move is a computer reply.
  const options = { capture: true, signal: input.signal };
  document.addEventListener("pointerup", prepare, options);
  document.addEventListener("keydown", prepare, options);
  onCleanup(() => {
    input.abort();
    void audio?.context.close();
  });

  async function play(game?: Game) {
    const player = audio?.context.state === "running" ? audio : prepare();
    if (!player) return;
    const { context, gain, sounds } = player;
    const buffer = await sounds;
    if (!buffer || context.state === "closed") return;
    gain.gain.value = outputGain();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start(context.currentTime, ...clips[boardSound(game)]);
  }

  return { play };
}
