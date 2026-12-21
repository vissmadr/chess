import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export type ProfileAction = "open" | "new";

export async function chooseProfile(action: ProfileAction) {
  const create = action === "new";
  const title = create ? "New stats file" : "Open stats file";
  if (process.platform === "darwin") {
    const dialog = create ? 'choose file name default name "chess.json"' : 'choose file of type {"public.json"}';
    const script = `try
      return POSIX path of (${dialog})
    on error number -128
      return ""
    end try`;
    const { stdout } = await run("osascript", ["-e", script]);
    return stdout.trimEnd();
  }
  if (process.platform === "win32") {
    const dialog = create ? "SaveFileDialog" : "OpenFileDialog";
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
      $picker = New-Object System.Windows.Forms.${dialog}
      $picker.Title = '${title}'
      $picker.Filter = 'Chess profiles (*.json)|*.json'
      ${create ? "$picker.FileName = 'chess.json'" : ""}
      if ($picker.ShowDialog() -eq 'OK') { $picker.FileName }
    `;
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-STA", "-Command", script]);
    return stdout.trimEnd();
  }
  try {
    const args = ["--file-selection", "--title=" + title, "--file-filter=Chess profiles | *.json"];
    if (create) args.push("--save", "--filename=chess.json");
    const { stdout } = await run("zenity", args);
    return stdout.trimEnd();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 1 && !error.message.includes("cannot open display")) return "";
    throw error;
  }
}
