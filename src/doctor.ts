import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { pythonExecutable } from "./ingest.ts";

const require = createRequire(import.meta.url);

function probe(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 5000 });
  if (result.status === 0) {
    return result.stdout.trim().split("\n")[0] || "disponible";
  }
  return null;
}

function packagePresent(name: string) {
  try {
    require.resolve(name);
    return true;
  } catch {
    return false;
  }
}

export function doctor() {
  const configuredPython = pythonExecutable();
  const python =
    process.env.CONTENT_PRODUCER_PYTHON ||
    (existsSync(configuredPython) ? configuredPython : "python3");
  let chromium = null;
  if (packagePresent("playwright")) {
    const executable: string = require("playwright").chromium.executablePath();
    chromium = existsSync(executable) ? executable : null;
  }
  const node = /^v(?:24|26)\./.test(process.version);
  const ffmpeg = probe("ffmpeg", ["-version"]);
  const ffprobe = probe("ffprobe", ["-version"]);
  const asr = probe(python, [
    "-c",
    "from importlib.metadata import version; import faster_whisper; print(version('faster-whisper'))",
  ]);
  return {
    node: { version: process.version, supported: node },
    ffmpeg,
    ffprobe,
    static: { playwright: packagePresent("playwright"), chromium },
    transcription: { python: probe(python, ["--version"]), fasterWhisper: asr },
    composition: { remotion: packagePresent("@remotion/renderer") },
  };
}
