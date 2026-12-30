import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import type { Account } from "./meta.ts";

const script = fileURLToPath(new URL("../scripts/meta_keyring.py", import.meta.url));

function keyring(
  operation: "store" | "get" | "clear",
  brand: string,
  account: Account,
  token?: string,
) {
  const result = spawnSync(
    "/usr/bin/python3",
    ["-I", script, operation, brand, account.pageId, account.instagramId ?? "none"],
    { encoding: "utf8", input: token ?? "", timeout: 30000, maxBuffer: 16384 },
  );
  if (result.status !== 0) {
    throw new Error(
      "Llavero de Linux inaccesible. Revisa la sesión Secret Service y gir1.2-secret-1.",
    );
  }
  return result.stdout.trim();
}

export const desktopVault = {
  get: (brand: string, account: Account) => keyring("get", brand, account) || null,
  store(brand: string, account: Account, token: string) {
    keyring("store", brand, account, token);
  },
  clear(brand: string, account: Account) {
    keyring("clear", brand, account);
  },
};

export async function promptUserToken(brand: string, pageId: string) {
  const title = `Content Producer · ${brand} · Página ${pageId}`;
  if (!process.stdin.isTTY) {
    const dialog = spawnSync(
      "/usr/bin/zenity",
      ["--password", "--title", title + " · Pega tu token de usuario de Meta"],
      { encoding: "utf8", timeout: 180000, maxBuffer: 16384 },
    );
    if (dialog.status !== 0) {
      throw new Error(
        "Autorización cancelada o sin escritorio. Ejecuta la conexión desde una terminal local.",
      );
    }
    return dialog.stdout.trim();
  }
  process.stderr.write(`${title}\nToken de usuario de Meta (entrada oculta): `);
  const input = createInterface({ input: process.stdin, terminal: true });
  try {
    for await (const line of input) return line.trim();
    return "";
  } finally {
    input.close();
    process.stderr.write("\n");
  }
}
