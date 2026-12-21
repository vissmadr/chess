import { accessSync, constants, existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { parseEnv } from "node:util";
import { chooseProfile } from "./profile-dialog.ts";
import type { ProfileAction } from "./profile-dialog.ts";
import { profileStore } from "./profile.ts";

export class SelectionError extends Error {}

function settings(path: string) {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function remember(env: string, path: string) {
  const text = settings(env);
  const quote = path.includes("'") ? '"' : "'";
  const line = `CHESS_PROFILE_PATH=${quote}${path}${quote}`;
  const setting = /^[ \t]*(?:export[ \t]+)?CHESS_PROFILE_PATH[ \t]*=.*$/gm;
  const next = setting.test(text) ? text.replace(setting, () => line)
    : text + (text && !text.endsWith("\n") ? "\n" : "") + line + "\n";
  if (parseEnv(next).CHESS_PROFILE_PATH !== path) throw new SelectionError("Choose a simpler file name.");
  const temp = env + "." + process.pid + ".tmp";
  writeFileSync(temp, next, { mode: 0o600, flush: true });
  renameSync(temp, env);
}

export function profileSelection(env = ".env.local", choose = chooseProfile) {
  let active: ReturnType<typeof profileStore> | undefined;
  let selecting = false;

  function current() {
    const file = parseEnv(settings(env)).CHESS_PROFILE_PATH;
    const path = file?.startsWith("~/") ? join(homedir(), file.slice(2)) : file;
    if (active?.path !== path) {
      active?.close();
      active = path ? profileStore(path) : undefined;
    }
    return active;
  }

  async function select(action: ProfileAction) {
    if (selecting) throw new SelectionError("A file dialog is already open.");
    selecting = true;
    try {
      let file = await choose(action).catch(error => {
        console.error("Profile dialog failed.", error);
        throw new SelectionError("Could not open the desktop file dialog.");
      });
      if (!file) return false;
      if (!isAbsolute(file) || /[\r\n]/.test(file)) throw new SelectionError("Invalid file path.");
      if (action === "new" && !/\.json$/i.test(file)) file += ".json";
      const path = action === "open" ? realpathSync(file) : file;
      const store = profileStore(path);
      try {
        if (action === "new") store.create();
        else {
          accessSync(path, constants.W_OK);
          accessSync(dirname(path), constants.W_OK);
          store.load();
        }
        remember(env, path);
      } catch (error) {
        store.close();
        if (error instanceof Error && "code" in error && error.code === "EEXIST") {
          throw new SelectionError("That file already exists. Open it or choose a new name.");
        }
        if (error instanceof SelectionError) throw error;
        console.error("Profile selection failed.", error);
        throw new SelectionError(action === "new" ? "Could not create the stats file." : "Choose a valid, writable stats file.");
      }
      active?.close();
      active = store;
      return true;
    } finally {
      selecting = false;
    }
  }

  return { current, select };
}
