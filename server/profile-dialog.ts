import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function chooseProfile() {
  const title = "Open or create stats file";
  if (process.platform === "darwin") {
    const script = `try
      return POSIX path of (choose file name with prompt "${title}" default name "chess.json")
    on error number -128
      return ""
    end try`;
    const { stdout } = await run("osascript", ["-e", script]);
    return stdout.trimEnd();
  }
  if (process.platform === "win32") {
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
      $picker = New-Object System.Windows.Forms.OpenFileDialog
      $picker.Title = '${title}'
      $picker.Filter = 'Chess profiles (*.json)|*.json'
      $picker.CheckFileExists = $false
      $picker.DefaultExt = 'json'
      if ($picker.ShowDialog() -eq 'OK') { $picker.FileName }
    `;
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-STA", "-Command", script]);
    return stdout.trimEnd();
  }
  try {
    const { stdout } = await run("zenity", [
      "--file-selection", "--save", "--filename=chess.json", "--title=" + title,
      "--ok-label=Choose", "--file-filter=Chess profiles | *.json",
    ]);
    return stdout.trimEnd();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 1 && !error.message.includes("cannot open display")) return "";
    throw error;
  }
}
