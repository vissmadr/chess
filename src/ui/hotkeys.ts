import { tools } from "../tools.ts";

export const tabKeys = "1234567890";
const variationCommands = ["Toggle variation", "Discard variation", "Make main line"] as const;
export type VariationCommand = typeof variationCommands[number];

export const commands = [
  "Toggle move input", "Confirm", "Previous move", "Next move", "Play best move",
  ...variationCommands, "Start / Advance", "Retry", "Reload",
] as const;

export type Command = typeof commands[number];
export type Hotkeys = Readonly<Record<Command, string | null>>;

export const defaultHotkeys: Hotkeys = {
  "Toggle move input": "I",
  Confirm: "J",
  "Previous move": ",",
  "Next move": ".",
  "Play best move": "M",
  "Toggle variation": "V",
  "Discard variation": "Shift+V",
  "Make main line": "Shift+M",
  "Start / Advance": "S",
  Retry: "Shift+S",
  Reload: "Shift+R",
};

function isTabKey(key: string) {
  return key.length === 1 && tabKeys.includes(key);
}

const modifiers = /^(Control\+)?(Alt\+)?(Shift\+)?(Meta\+)?/;
const validKey = /^(Space|F[1-9]|F1[0-2]|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Insert|[^\sa-z])$/u;
const moveCharacter = /^[A-H0-8KNQROX=+#-]$/;

export function hotkeyName(event: KeyboardEvent) {
  const key = event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return (event.ctrlKey ? "Control+" : "") + (event.altKey ? "Alt+" : "")
    + (event.shiftKey ? "Shift+" : "") + (event.metaKey ? "Meta+" : "") + key;
}

export function bindingError(keys: Hotkeys, command: Command, key: string) {
  if (isTabKey(key)) return key + " is reserved for tabs.";
  if (!validKey.test(key.replace(modifiers, ""))) return "Choose another key.";
  if ((command === "Confirm" || command === "Toggle move input") && moveCharacter.test(key)) {
    return key + " is used for typing moves. Try a modifier.";
  }
  const conflict = commands.find(other => other !== command && keys[other] === key);
  if (conflict) return key + " is assigned to " + conflict + ".";
}

export function readHotkeys(stored: string | null): Hotkeys {
  if (stored === null) return defaultHotkeys;
  try {
    const data: unknown = JSON.parse(stored);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid hotkeys.");
    const keys = { ...defaultHotkeys };
    for (const command of commands) {
      const key: unknown = Object.getOwnPropertyDescriptor(data, command)?.value;
      if (key === undefined) continue;
      if (key !== null && typeof key !== "string") throw new Error("Invalid hotkey for " + command);
      // Older settings could reuse a digit after moving its tab shortcut.
      keys[command] = key !== null && isTabKey(key) ? null : key;
    }
    // Older maps may already use one of the new variation defaults.
    for (const command of variationCommands) {
      if (Object.hasOwn(data, command)) continue;
      if (commands.some(other => other !== command && keys[other] === keys[command])) keys[command] = null;
    }
    for (const command of commands) {
      const key = keys[command];
      if (key !== null && bindingError(keys, command, key)) throw new Error("Invalid hotkey for " + command);
    }
    return keys;
  } catch (error) {
    console.warn("Could not read hotkeys.", error);
    return defaultHotkeys;
  }
}

const shiftedDefaults = new Map<string, Command>([
  ["Shift+I", "Toggle move input"], ["Shift+J", "Confirm"],
  ["Shift+<", "Previous move"], ["Shift+>", "Next move"],
  ["<", "Previous move"], [">", "Next move"],
]);

export function hotkeyCommand(keys: Hotkeys, key: string, typing: boolean) {
  if (isTabKey(key)) return typing ? undefined : tools[tabKeys.indexOf(key)]?.title;
  if (typing && moveCharacter.test(key)) return;
  const command = commands.find(command => keys[command] === key);
  if (command) return command;
  const alias = shiftedDefaults.get(key);
  if (alias && keys[alias] === defaultHotkeys[alias]) return alias;
}

export function shortcutTitle(label: string, key: string | undefined) {
  return key ? label + " (" + key + ")" : label;
}
