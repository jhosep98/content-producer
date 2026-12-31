import { spawnSync } from "node:child_process";
import { lstat, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  accessToken,
  keySchema,
  PropertyDenied,
  propertySchema,
  searchReport,
  visibleProperties,
} from "./google-search.ts";
import { brandId, readLocal, save } from "./meta-local.ts";

const script = fileURLToPath(new URL("../scripts/google_keyring.py", import.meta.url));

function keyring(operation: "store" | "get" | "clear", brand: string, site: string, key = "") {
  const result = spawnSync("/usr/bin/python3", ["-I", script, operation, brand, site], {
    encoding: "utf8",
    input: key,
    timeout: 30000,
    maxBuffer: 16384,
  });
  if (result.status !== 0)
    throw new Error(
      "Llavero de Linux inaccesible. Revisa la sesión Secret Service y gir1.2-secret-1.",
    );
  return result.stdout.trim();
}

const services = { keyring, request: fetch, now: Date.now };
const configSchema = z.object({ property: propertySchema, serviceAccount: z.string() });
const reportSchema = z.looseObject({ checkedAt: z.iso.datetime(), property: propertySchema });

export const searchUsage = `pnpm content search connect <marca> <propiedad> <clave.json>
pnpm content search report <marca> [--refresh]
pnpm content search disconnect <marca>`;

export async function searchCommand(args: string[], deps = services, root = "brands") {
  const [command, brand, option, keyFile] = args;
  const valid =
    (command === "connect" && args.length === 4 && propertySchema.safeParse(option).success) ||
    (command === "report" &&
      (args.length === 2 || (args.length === 3 && option === "--refresh"))) ||
    (command === "disconnect" && args.length === 2);
  if (!valid || !brandId.safeParse(brand).success) throw new Error(searchUsage);
  const dir = join(root, brand);
  if (command === "connect") await mkdir(dir, { recursive: true, mode: 0o700 });
  for (const folder of [root, dir]) {
    const entry = await lstat(folder).catch(() => null);
    if (!entry?.isDirectory()) throw new Error(`Revisa la carpeta local de la marca ${brand}.`);
  }
  const configPath = join(dir, "search.json");
  const config = await readLocal(configPath, configSchema);

  if (command === "connect") {
    if (config && config.property !== option)
      throw new Error("La marca ya corresponde a otra propiedad.");
    const key = await readLocal(keyFile, keySchema);
    if (!key) throw new Error("No existe el archivo de clave indicado.");
    const token = await accessToken(key, deps.request, deps.now());
    const { totals } = await searchReport(option, token, deps.request, deps.now()).catch(
      async (error: unknown) => {
        if (!(error instanceof PropertyDenied)) throw error;
        const visible = await visibleProperties(token, deps.request);
        throw new Error(
          `${error.message} Propiedades visibles para ${key.client_email}: ${visible.join(", ") || "ninguna"}.`,
        );
      },
    );
    deps.keyring("store", brand, option, JSON.stringify(key));
    await save(configPath, { property: option, serviceAccount: key.client_email });
    return {
      brand,
      property: option,
      authorized: true,
      totals,
      next: `La clave quedó en el llavero. Borra ${keyFile}.`,
    };
  }

  if (!config) throw new Error(`Falta vincular la marca.\n${searchUsage}`);
  const { property } = config;
  if (command === "disconnect") {
    deps.keyring("clear", brand, property);
    return { brand, localCredentialRemoved: true };
  }
  const now = deps.now();
  const checkedAt = new Date(now).toISOString();
  const folder = join(dir, "busquedas");
  const file = join(folder, `${checkedAt.slice(0, 10)}.json`);
  const cached = option === "--refresh" ? undefined : await readLocal(file, reportSchema);
  if (cached?.property === property) return { brand, file, status: "caché", ...cached };
  const stored = deps.keyring("get", brand, property);
  if (!stored) throw new Error("Falta la clave local. Vuelve a conectar la marca.");
  const token = await accessToken(keySchema.parse(JSON.parse(stored)), deps.request, now);
  const result = {
    checkedAt,
    property,
    ...(await searchReport(property, token, deps.request, now)),
  };
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await save(file, result);
  return { brand, file, status: "actualizado", ...result };
}
