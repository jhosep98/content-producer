import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import { accountSchema, assetId, AuthorizationError, resolvePage, tokenExpiry } from "./meta.ts";
import { inventory } from "./meta-inventory.ts";
import { historySchema, report, sameAccount } from "./meta-report.ts";
import { desktopVault, promptUserToken } from "./meta-keyring.ts";

export const brandId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const services = { vault: desktopVault, prompt: promptUserToken, request: fetch, now: Date.now };

export async function readLocal<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
  try {
    if (!(await lstat(file)).isFile()) throw new Error();
    const data: unknown = JSON.parse(await readFile(file, "utf8"));
    return schema.parse(data);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error(`Revisa el formato y los permisos de ${file}.`);
  }
}

export async function save(file: string, data: unknown) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600, flag: "wx" });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function checkExpiry(token: string, request: typeof fetch, now: number) {
  try {
    const expiresAt = await tokenExpiry(token, request);
    const short = expiresAt !== null && Date.parse(expiresAt) - now < 7 * 86400000;
    return {
      expiresAt,
      warnings: short
        ? [
            `El token caduca el ${expiresAt}. Amplíalo en el depurador de tokens de Meta y vuelve a conectar.`,
          ]
        : [],
    };
  } catch {
    return { expiresAt: undefined, warnings: ["No se pudo comprobar cuándo caduca el token."] };
  }
}

export const metaUsage = `pnpm content meta list
pnpm content meta connect <marca> [id-pagina]
pnpm content meta report <marca> [--refresh|--offline]
pnpm content meta inventory <marca>
pnpm content meta disconnect <marca>`;

export async function metaCommand(args: string[], deps = services, root = "brands") {
  const [command, brand, option] = args;
  if (command === "list" && args.length === 1) {
    const profiles = [];
    const entries = await readdir(root, { withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      },
    );
    for (const entry of entries) {
      if (!entry.isDirectory() || !brandId.safeParse(entry.name).success) continue;
      const account = await readLocal(join(root, entry.name, "meta.json"), accountSchema);
      if (account) profiles.push({ brand: entry.name, ...account });
    }
    return profiles;
  }

  const validAction =
    (command === "connect" && (option === undefined || assetId.safeParse(option).success)) ||
    (command === "report" &&
      (option === undefined || option === "--offline" || option === "--refresh")) ||
    ((command === "disconnect" || command === "inventory") && args.length === 2);
  if (!brandId.safeParse(brand).success || args.length > 3 || !validAction) {
    throw new Error(metaUsage);
  }
  const dir = join(root, brand);
  const configPath = join(dir, "meta.json");
  for (const folder of [root, dir]) {
    if (command === "connect")
      await mkdir(folder, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "EEXIST") throw error;
      });
    const entry = await lstat(folder).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!entry)
      throw new Error(
        `Falta vincular la marca. Usa pnpm content meta connect ${brand} <id-pagina>.`,
      );
    if (!entry.isDirectory()) throw new Error(`Revisa la carpeta local de la marca ${brand}.`);
  }
  const configured = await readLocal(configPath, accountSchema);
  if (command === "connect") {
    const pageId = option ?? configured?.pageId;
    if (!pageId) throw new Error("Indica el ID de la página de Facebook para la primera conexión.");
    if (configured && configured.pageId !== pageId)
      throw new Error("La marca ya corresponde a otra página.");
    const token = await deps.prompt(brand, pageId);
    const page = await resolvePage(pageId, token, deps.request);
    const { account } = page;
    if (configured && !sameAccount(configured, account)) {
      throw new Error("El Instagram vinculado cambió. Revisa la asociación y el perfil local.");
    }
    const cachePath = join(dir, "meta-history.json");
    const history = (await readLocal(cachePath, historySchema)) ?? { account };
    const { result, updated } = await report(
      account,
      history,
      "refresh",
      () => token,
      deps.request,
      deps.now(),
      page,
    );
    if (result.reconnect || !updated)
      throw new Error(result.warnings.join(" ") || "Meta no devolvió datos.");
    const { expiresAt, warnings } = await checkExpiry(token, deps.request, deps.now());
    if (!configured) await save(configPath, account);
    deps.vault.store(brand, account, token);
    await save(cachePath, history);
    return {
      brand,
      ...account,
      authorized: true,
      expiresAt,
      warnings: [...warnings, ...result.warnings],
    };
  }
  if (!configured)
    throw new Error(`Falta vincular la marca. Usa pnpm content meta connect ${brand} <id-pagina>.`);
  if (command === "disconnect") {
    deps.vault.clear(brand, configured);
    return { brand, localCredentialRemoved: true };
  }

  if (command === "inventory") {
    const token = deps.vault.get(brand, configured);
    if (!token) throw new AuthorizationError("Falta la autorización local.");
    const page = await resolvePage(configured.pageId, token, deps.request);
    if (!sameAccount(configured, page.account))
      throw new Error("Cambió la cuenta vinculada. Verifica los activos antes de consultar.");
    const now = deps.now();
    const folder = join(dir, "inventario", new Date(now).toISOString().slice(0, 10));
    return { brand, ...(await inventory(configured, token, page, folder, deps.request, now)) };
  }

  const cachePath = join(dir, "meta-history.json");
  const history = (await readLocal(cachePath, historySchema)) ?? { account: configured };
  const mode = option === "--refresh" ? "refresh" : option === "--offline" ? "offline" : "auto";
  const { result, updated } = await report(
    configured,
    history,
    mode,
    () => deps.vault.get(brand, configured),
    deps.request,
    deps.now(),
  );
  if (updated) await save(cachePath, history);
  return { brand, ...result };
}
