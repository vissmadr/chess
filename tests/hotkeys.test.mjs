import assert from "node:assert/strict";
import { test } from "node:test";

import { tools } from "../src/tools.ts";
import { bindingError, defaultHotkeys, hotkeyCommand, hotkeyName, readHotkeys } from "../src/ui/hotkeys.ts";
import { initialTab } from "../src/ui/progress.ts";

test("all nine tabs have stable shortcuts and Programs can reopen without a profile", t => {
  for (const [index, tool] of tools.entries()) {
    const key = String(index + 1);
    assert.equal(hotkeyCommand(defaultHotkeys, key, false), tool.title);
    assert.equal(hotkeyCommand(defaultHotkeys, key, true), undefined);
  }
  assert.equal(hotkeyCommand(defaultHotkeys, "2", false), "Programs");
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: key => key === "chess.lastTab" ? "Programs" : null },
  });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  });
  assert.equal(initialTab(null), "Programs");
  assert.equal(initialTab(undefined), "Programs");
});

test("number keys stay reserved and older tab overrides leave other shortcuts intact", () => {
  const keys = readHotkeys(JSON.stringify({ Programs: "P", Evaluation: null, Reload: "2", Confirm: "L" }));
  assert.deepEqual(keys, { ...defaultHotkeys, Reload: null, Confirm: "L" });
  assert.equal(hotkeyCommand(keys, "P", false), undefined);
  assert.equal(hotkeyCommand(keys, "1", false), "Evaluation");
  assert.equal(hotkeyCommand(keys, "2", false), "Programs");
  assert.equal(hotkeyCommand(keys, "0", false), undefined);
  for (const digit of "1234567890") assert.match(bindingError(keys, "Reload", digit), /reserved for tabs/);
  assert.equal(bindingError(keys, "Reload", "Control+2"), undefined);
});

test("capture distinguishes modifiers, reserves native keys and reports conflicts", () => {
  assert.equal(hotkeyName({ key: "s" }), "S");
  assert.equal(hotkeyName({ key: "S", shiftKey: true }), "Shift+S");
  assert.equal(hotkeyName({ key: "v", ctrlKey: true, altKey: true }), "Control+Alt+V");
  for (const key of ["Enter", "Shift+Enter", "Escape", "Tab", "Control", "Backspace", "Delete"]) {
    assert.ok(bindingError(defaultHotkeys, "Confirm", key));
  }
  assert.match(bindingError(defaultHotkeys, "Confirm", "M"), /Play best move/);
  assert.match(bindingError(defaultHotkeys, "Confirm", "E"), /typing/);
  assert.equal(bindingError(defaultHotkeys, "Confirm", "Control+E"), undefined);
  assert.equal(bindingError(defaultHotkeys, "Confirm", "J"), undefined);
});

test("changing or clearing a command also releases its default aliases", () => {
  for (const [key, command] of [
    ["I", "Toggle move input"], ["Shift+J", "Confirm"], ["Shift+<", "Previous move"], [">", "Next move"],
    ["M", "Play best move"], ["S", "Start / Advance"], ["Shift+S", "Retry"], ["Shift+R", "Reload"],
  ]) {
    assert.equal(hotkeyCommand(defaultHotkeys, key, true), command);
    assert.equal(hotkeyCommand({ ...defaultHotkeys, [command]: null }, key, true), undefined);
  }
  const keys = readHotkeys(JSON.stringify({ ...defaultHotkeys, Confirm: "L", "Play best move": "E", Retry: null }));
  assert.equal(hotkeyCommand(keys, "L", true), "Confirm");
  assert.equal(hotkeyCommand(keys, "J", true), undefined);
  assert.equal(hotkeyCommand(keys, "Shift+J", true), undefined);
  assert.equal(hotkeyCommand(keys, "E", true), undefined);
  assert.equal(hotkeyCommand(keys, "E", false), "Play best move");
  assert.equal(hotkeyCommand(keys, "Shift+S", false), undefined);
});

test("stored hotkeys support swaps and reject duplicate or reserved keys", t => {
  t.mock.method(console, "warn", () => {});
  const keys = readHotkeys(JSON.stringify({ Confirm: "I", "Toggle move input": "J" }));
  assert.equal(hotkeyCommand(keys, "I", true), "Confirm");
  assert.equal(hotkeyCommand(keys, "J", true), "Toggle move input");
  for (const value of [null, "{", '{"Confirm":"M"}', '{"Reload":"Enter"}', '{"Confirm":"Escape"}']) {
    assert.deepEqual(readHotkeys(value), defaultHotkeys);
  }
});

test("variation shortcuts work during move entry and respect older custom bindings", () => {
  assert.equal(hotkeyCommand(defaultHotkeys, "V", true), "Toggle variation");
  assert.equal(hotkeyCommand(defaultHotkeys, "Shift+V", true), "Discard variation");
  assert.equal(hotkeyCommand(defaultHotkeys, "Shift+M", true), "Make main line");
  const keys = readHotkeys(JSON.stringify({ Confirm: "V", Retry: "Shift+M", Evaluation: "Shift+V" }));
  assert.equal(keys.Confirm, "V");
  assert.equal(keys.Retry, "Shift+M");
  assert.equal(keys["Toggle variation"], null);
  assert.equal(keys["Make main line"], null);
  assert.equal(keys["Discard variation"], "Shift+V");
});
