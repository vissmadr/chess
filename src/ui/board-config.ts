const maxTimeoutMs = 2 ** 31 - 1;
const hexColor = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readObject(value: unknown, name: string, fields: readonly string[]) {
  if (!isRecord(value)) throw new Error(`${name} must be an object.`);
  for (const field of Object.keys(value)) {
    if (!fields.includes(field)) throw new Error(`Unknown setting ${name}.${field}.`);
  }
  return value;
}

function readNonNegative(value: unknown, name: string, maximum = Infinity) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > maximum) {
    const upperBound = Number.isFinite(maximum) ? ` and at most ${maximum}` : "";
    throw new Error(`${name} must be a finite number at least 0${upperBound}.`);
  }
  return value;
}

function readSizePercent(value: unknown, name: string) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 50) {
    throw new Error(`${name} must be a percentage greater than 0 and at most 50.`);
  }
  return value;
}

function readColor(value: unknown, name: string) {
  if (typeof value !== "string" || !hexColor.test(value)) {
    throw new Error(`${name} must be a #RRGGBB or #RRGGBBAA color.`);
  }
  return value;
}

export async function loadBoardConfig(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url} (HTTP ${response.status}).`);

  const data: unknown = await response.json();
  const board = readObject(data, "board", ["input", "animation", "appearance"]);
  const input = readObject(board.input, "input", ["pickupDelayMs", "dragThresholdPx"]);
  const animation = readObject(board.animation, "animation", [
    "pickupDurationMs", "hintFadeDurationMs", "moveDurationMs", "captureDurationMs", "promotionDurationMs",
  ]);
  const appearance = readObject(board.appearance, "appearance", [
    "lightSquareColor",
    "darkSquareColor",
    "lightSquareLabelColor",
    "darkSquareLabelColor",
    "lastMoveColor",
    "checkColor",
    "sourceHighlightColor",
    "moveHintColor",
    "moveDotRadiusPercent",
    "captureRingWidthPercent",
    "dropOutlineColor",
    "dropOutlineWidthPercent",
  ]);
  return {
    input: {
      pickupDelayMs: readNonNegative(input.pickupDelayMs, "input.pickupDelayMs", maxTimeoutMs),
      dragThresholdPx: readNonNegative(input.dragThresholdPx, "input.dragThresholdPx"),
    },
    animation: {
      pickupDurationMs: readNonNegative(animation.pickupDurationMs, "animation.pickupDurationMs"),
      hintFadeDurationMs: readNonNegative(animation.hintFadeDurationMs, "animation.hintFadeDurationMs"),
      moveDurationMs: readNonNegative(animation.moveDurationMs, "animation.moveDurationMs"),
      captureDurationMs: readNonNegative(animation.captureDurationMs, "animation.captureDurationMs"),
      promotionDurationMs: animation.promotionDurationMs === undefined ? 380
        : readNonNegative(animation.promotionDurationMs, "animation.promotionDurationMs"),
    },
    appearance: {
      lightSquareColor: readColor(appearance.lightSquareColor, "appearance.lightSquareColor"),
      darkSquareColor: readColor(appearance.darkSquareColor, "appearance.darkSquareColor"),
      lightSquareLabelColor: readColor(appearance.lightSquareLabelColor, "appearance.lightSquareLabelColor"),
      darkSquareLabelColor: readColor(appearance.darkSquareLabelColor, "appearance.darkSquareLabelColor"),
      lastMoveColor: readColor(appearance.lastMoveColor, "appearance.lastMoveColor"),
      checkColor: readColor(appearance.checkColor, "appearance.checkColor"),
      sourceHighlightColor: readColor(appearance.sourceHighlightColor, "appearance.sourceHighlightColor"),
      moveHintColor: readColor(appearance.moveHintColor, "appearance.moveHintColor"),
      moveDotRadiusPercent: readSizePercent(appearance.moveDotRadiusPercent, "appearance.moveDotRadiusPercent"),
      captureRingWidthPercent: readSizePercent(appearance.captureRingWidthPercent, "appearance.captureRingWidthPercent"),
      dropOutlineColor: readColor(appearance.dropOutlineColor, "appearance.dropOutlineColor"),
      dropOutlineWidthPercent: readSizePercent(appearance.dropOutlineWidthPercent, "appearance.dropOutlineWidthPercent"),
    },
  } as const;
}

export type BoardConfig = Awaited<ReturnType<typeof loadBoardConfig>>;
