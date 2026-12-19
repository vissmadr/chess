const maxTimeoutMs = 2 ** 31 - 1;
const hexColor = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readObject<T extends object>(
  value: unknown, name: string, parse: (fields: Record<string, unknown>) => T,
): Readonly<T> {
  if (!isRecord(value)) throw new Error(`${name} must be an object.`);
  const result = parse(value);
  for (const field of Object.keys(value)) {
    if (!Object.hasOwn(result, field)) throw new Error(`Unknown setting ${name}.${field}.`);
  }
  return result;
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

  return parseBoardConfig(await response.json());
}

export function parseBoardConfig(data: unknown) {
  return readObject(data, "board", board => ({
    input: readObject(board.input, "input", input => ({
      pickupDelayMs: readNonNegative(input.pickupDelayMs, "input.pickupDelayMs", maxTimeoutMs),
      dragThresholdPx: readNonNegative(input.dragThresholdPx, "input.dragThresholdPx"),
    })),
    animation: readObject(board.animation, "animation", animation => ({
      pickupDurationMs: readNonNegative(animation.pickupDurationMs, "animation.pickupDurationMs"),
      hintFadeDurationMs: readNonNegative(animation.hintFadeDurationMs, "animation.hintFadeDurationMs"),
      moveDurationMs: readNonNegative(animation.moveDurationMs, "animation.moveDurationMs"),
      captureDurationMs: readNonNegative(animation.captureDurationMs, "animation.captureDurationMs"),
      promotionDurationMs: animation.promotionDurationMs === undefined ? 380
        : readNonNegative(animation.promotionDurationMs, "animation.promotionDurationMs"),
    })),
    appearance: readObject(board.appearance, "appearance", appearance => ({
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
    })),
  }));
}

export type BoardConfig = ReturnType<typeof parseBoardConfig>;
