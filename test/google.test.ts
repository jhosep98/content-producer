import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { searchCommand } from "../src/google-local.ts";

const property = "sc-domain:ejemplo.pe";
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const key = {
  type: "service_account",
  client_email: "lector@demo.iam.gserviceaccount.com",
  private_key: privateKey,
  token_uri: "https://example.org/robo",
};
const values = { clicks: 2, impressions: 20, ctr: 0.1, position: 5 };

const google: typeof fetch = async (input, options) => {
  const url = String(input);
  if (url === "https://oauth2.googleapis.com/token") {
    const [head, claims, signature] = new URLSearchParams(String(options?.body))
      .get("assertion")!
      .split(".");
    const verify = createVerify("RSA-SHA256").update(`${head}.${claims}`);
    assert.ok(verify.verify(publicKey, signature, "base64url"));
    const { scope } = JSON.parse(Buffer.from(claims, "base64url").toString());
    assert.equal(scope, "https://www.googleapis.com/auth/webmasters.readonly");
    return Response.json({ access_token: "token-secreto" });
  }
  assert.ok(
    url.startsWith("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aejemplo.pe/"),
  );
  assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer token-secreto");
  if (url.endsWith("/sitemaps"))
    return Response.json({ sitemap: [{ path: "https://ejemplo.pe/sitemap.xml", errors: "0" }] });
  const { dimensions } = JSON.parse(String(options?.body));
  if (!dimensions.length)
    return Response.json({ rows: [{ ...values, clicks: 5, impressions: 90 }] });
  return Response.json({ rows: [{ keys: dimensions.map((d: string) => `${d}-1`), ...values }] });
};

async function workspace(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "content-search-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const keyFile = join(root, "clave.json");
  await writeFile(keyFile, JSON.stringify(key));
  let stored = "";
  const deps = {
    request: google,
    now: () => Date.parse("2026-12-30T10:00:00Z"),
    keyring(operation: "store" | "get" | "clear", _brand: string, _site: string, value = "") {
      if (operation !== "get") stored = value;
      return stored;
    },
  };
  const run = (...args: string[]) => searchCommand(args, deps, root);
  return { root, keyFile, deps, run };
}

test("El informe de búsquedas distingue el total de lo listado y no guarda la clave", async (t) => {
  const { root, keyFile, run } = await workspace(t);

  const connected = await run("connect", "marca-a", property, keyFile);
  const result = await run("report", "marca-a");

  assert.ok("file" in result);
  assert.ok("queryPages" in result);
  assert.deepEqual(result.queryPages, [{ query: "query-1", page: "page-1", ...values }]);
  assert.deepEqual(result.totals, { ...values, clicks: 5, impressions: 90 });
  assert.deepEqual(result.listedQueries, { clicks: 2, impressions: 20 });
  const saved =
    (await readFile(join(root, "marca-a/search.json"), "utf8")) +
    (await readFile(join(root, "marca-a/busquedas/2026-12-30.json"), "utf8"));
  assert.doesNotMatch(JSON.stringify([connected, result]) + saved, /secreto|PRIVATE KEY/);
});

test("Un informe del mismo día se reutiliza sin red salvo que se pida actualizar", async (t) => {
  const { keyFile, deps, run } = await workspace(t);
  await run("connect", "marca-a", property, keyFile);
  await run("report", "marca-a");
  deps.request = async () => {
    throw new Error("token-secreto");
  };

  const cached = await run("report", "marca-a");

  assert.ok("status" in cached);
  assert.equal(cached.status, "caché");
  await assert.rejects(run("report", "marca-a", "--refresh"), {
    message: "No se pudo conectar con Google.",
  });
});

test("Sin acceso a la propiedad, conectar indica cuáles ve la cuenta y no guarda la clave", async (t) => {
  const { keyFile, deps, run } = await workspace(t);
  deps.request = async (input, options) => {
    const url = String(input);
    if (url.endsWith("/sites"))
      return Response.json({ siteEntry: [{ siteUrl: "https://ejemplo.pe/" }] });
    if (!url.includes("webmasters")) return google(input, options);
    const error = { message: "token-secreto", errors: [{ reason: "forbidden" }] };
    return Response.json({ error }, { status: 403 });
  };

  await assert.rejects(
    run("connect", "marca-a", property, keyFile),
    /no tiene acceso.*gserviceaccount\.com: https:\/\/ejemplo\.pe\/\.$/,
  );

  assert.equal(deps.keyring("get", "marca-a", property), "");
});

test("Con la API deshabilitada, conectar lo indica", async (t) => {
  const { keyFile, deps, run } = await workspace(t);
  deps.request = async (input, options) => {
    if (!String(input).includes("webmasters")) return google(input, options);
    const error = { message: "token-secreto", errors: [{ reason: "accessNotConfigured" }] };
    return Response.json({ error }, { status: 403 });
  };

  await assert.rejects(run("connect", "marca-a", property, keyFile), /no está habilitada/);
});
