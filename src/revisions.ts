import { lstat, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Campaign } from "./contracts.ts";

export type RenderMode = "preview" | "final";

export function approvedRevision(campaign: Campaign, mode: RenderMode) {
  if (!campaign.direction?.approval || !campaign.preview) {
    throw new Error("Registra la dirección aprobada y la revisión de previsualización");
  }
  if (mode === "final" && !campaign.preview.approval) {
    throw new Error("La revisión de previsualización requiere aprobación explícita");
  }
  return campaign.preview.revision;
}

export async function ensureDirectory(root: string, parts: string[]) {
  let path = root;
  for (const part of parts) {
    if (!part || part === "." || part === ".." || /[/\\]/.test(part)) {
      throw new Error(`Directorio de salida inválido: ${part}`);
    }
    path = join(path, part);
    await mkdir(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "EEXIST") throw error;
    });
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error(`Directorio de salida inválido: ${path}`);
    }
  }
  return path;
}

export async function writeRevision(
  root: string,
  parts: string[],
  name: string,
  build: (temporary: string) => Promise<void>,
) {
  const parent = await ensureDirectory(root, parts);
  const target = join(parent, name);
  try {
    await lstat(target);
    throw new Error(`Ya existe una salida para esta revisión: ${target}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const temporary = await mkdtemp(join(parent, `.${name}-`));
  try {
    await build(temporary);
    await rename(temporary, target).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOTEMPTY" || error.code === "EEXIST") {
        throw new Error(`Ya existe una salida para esta revisión: ${target}`);
      }
      throw error;
    });
    return target;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
