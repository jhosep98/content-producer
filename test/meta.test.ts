import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { metaCommand } from "../src/meta-local.ts";
import { report } from "../src/meta-report.ts";
import type { Account } from "../src/meta.ts";

const account = { pageId: "111", instagramId: "222" };
const now = Date.parse("2026-12-30T10:00:00Z");
const closure = "2026-12-29T08:00:00+0000";

function graph(assets: Account, value = 14, expiry: object = { expires_at: 0 }): typeof fetch {
  return async (input, options) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://graph.facebook.com");
    assert.equal(url.searchParams.has("access_token"), false);
    assert.equal(options?.redirect, "error");
    const page = `/v27.0/${assets.pageId}`;
    const ig = `/v27.0/${assets.instagramId}`;
    const isPage = url.pathname.startsWith(page + "/");
    const token = isPage ? "page-secret" : "user-secret";
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
    if (url.pathname === "/v27.0/debug_token") return Response.json({ data: expiry });
    if (url.pathname === page) {
      return Response.json({
        id: assets.pageId,
        access_token: "page-secret",
        instagram_business_account: assets.instagramId ? { id: assets.instagramId } : null,
      });
    }
    if (url.pathname === page + "/published_posts") {
      return Response.json({
        data: [
          {
            id: "111_44",
            created_time: closure,
            shares: { count: 0 },
            comments: { summary: { total_count: 4 } },
            message: "texto privado",
          },
        ],
      });
    }
    if (url.pathname === ig + "/media") {
      return Response.json({
        data: [
          {
            id: "88",
            timestamp: closure,
            like_count: 2,
            media_type: "VIDEO",
            media_product_type: "REELS",
            caption: "texto privado",
          },
        ],
      });
    }
    assert.equal(url.pathname, (isPage ? page : ig) + "/insights");
    assert.equal(
      Number(url.searchParams.get("until")) - Number(url.searchParams.get("since")),
      28 * 86400,
    );
    const name = isPage ? "page_media_view" : "reach";
    assert.equal(url.searchParams.get("metric"), name);
    const values = [{ value: isPage ? value : 0, end_time: closure }];
    return Response.json({
      data: [{ name, period: "day", values, description: token }],
      paging: { next: `https://example.org/?access_token=${token}` },
    });
  };
}

const invalid = () =>
  Response.json({ error: { code: 190, message: "user-secret" } }, { status: 400 });

async function workspace(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "content-meta-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const secrets = new Map<string, string>();
  const key = (brand: string, a: Account) => brand + a.pageId;
  const deps = {
    now: () => now,
    request: graph(account),
    prompt: async () => "user-secret",
    vault: {
      store(brand: string, a: Account, token: string) {
        secrets.set(key(brand, a), token);
      },
      get(brand: string, a: Account) {
        return secrets.get(key(brand, a)) ?? null;
      },
      clear(brand: string, a: Account) {
        secrets.delete(key(brand, a));
      },
    },
  };
  const run = (...args: string[]) => metaCommand(args, deps, root);
  const read = async (...args: string[]) => {
    const result = await run("report", ...args);
    assert.ok("mode" in result);
    return result;
  };
  const file = (brand: string, name: string) => join(root, brand, name);
  return { deps, run, read, file };
}

test("Tras conectar una vez, el informe se lee sin volver a pedir el token ni exponerlo", async (t) => {
  const { deps, run, read, file } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  deps.prompt = async () => {
    throw new Error("No debe pedir otro token.");
  };

  const result = await read("marca-a", "--refresh");

  assert.equal(result.facebook.values[0].value, 14);
  assert.equal(result.instagram?.values[0].value, 0);
  assert.equal(result.instagram?.values[0].end_time, "2026-12-29T08:00:00.000Z");
  assert.equal(result.instagram?.posts.items[0].format, "REELS");
  assert.equal(result.facebook.posts.items[0].comments, 4);
  assert.equal(result.facebook.posts.items[0].shares, 0);
  const saved =
    (await readFile(file("marca-a", "meta-history.json"), "utf8")) +
    (await readFile(file("marca-a", "meta.json"), "utf8"));
  assert.doesNotMatch(JSON.stringify(result) + saved, /secret|paging|texto privado/);
});

test("Un corte reciente se reutiliza sin abrir el llavero ni consultar la red", async (t) => {
  const { deps, run, read } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  deps.now = () => now + 1000;
  deps.vault.get = () => {
    throw new Error("Llavero innecesario");
  };
  deps.request = async () => {
    throw new Error("Red innecesaria");
  };

  const result = await read("marca-a");

  assert.equal(result.facebook.status, "caché");
  assert.deepEqual(result.warnings, []);
});

test("Actualizar un cierre ya guardado reemplaza su valor sin duplicarlo", async (t) => {
  const { deps, run, read } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  deps.request = graph(account, 16);

  const result = await read("marca-a", "--refresh");

  assert.deepEqual(
    result.facebook.values.map((point) => point.value),
    [16],
  );
});

test("Desconectar una marca conserva su historial y no afecta a las demás", async (t) => {
  const { deps, run, read } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  deps.request = graph({ pageId: "333", instagramId: null });
  await run("connect", "marca-b", "333");

  await run("disconnect", "marca-a");

  const removed = await read("marca-a", "--refresh");
  const other = await read("marca-b", "--refresh");
  assert.equal(removed.reconnect, true);
  assert.equal(removed.facebook.status, "histórico");
  assert.equal(removed.facebook.values[0].value, 14);
  assert.equal(other.reconnect, false);
  assert.equal(other.facebook.status, "actualizado");
  assert.equal(other.instagram, null);
});

test("Rechaza otra página, un historial ajeno y argumentos fuera de formato", async (t) => {
  const { run, file } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  const foreign = { account: { pageId: "333", instagramId: null } };
  await writeFile(file("marca-a", "meta-history.json"), JSON.stringify(foreign));

  await assert.rejects(run("report", "marca-a", "--offline"), /otra cuenta/);
  await assert.rejects(run("connect", "marca-a", "333"), /otra página/);
  await assert.rejects(run("report", "../otra"), /meta report/);
  await assert.rejects(run("connect", "marca-a", "111?test"), /meta connect/);
});

test("Conectar informa la fecha límite más próxima y avisa si el token dura poco", async (t) => {
  const { deps, run } = await workspace(t);
  const seconds = now / 1000;

  deps.request = graph(account, 14, {
    expires_at: seconds + 60 * 86400,
    data_access_expires_at: seconds + 90 * 86400,
  });
  const long = await run("connect", "marca-a", account.pageId);
  deps.request = graph(account, 14, {
    expires_at: seconds + 3600,
    data_access_expires_at: seconds + 90 * 86400,
  });
  const short = await run("connect", "marca-a");
  deps.request = graph(account, 14, { expires_at: 0, data_access_expires_at: 0 });
  const unlimited = await run("connect", "marca-a");
  deps.request = graph(account, 14, {});
  const unknown = await run("connect", "marca-a");

  assert.ok(
    "expiresAt" in long &&
      "expiresAt" in short &&
      "expiresAt" in unlimited &&
      "expiresAt" in unknown,
  );
  assert.equal(long.expiresAt, "2027-02-28T10:00:00.000Z");
  assert.deepEqual(long.warnings, []);
  assert.equal(short.expiresAt, "2026-12-30T11:00:00.000Z");
  assert.match(short.warnings[0], /caduca el 2026-12-30/);
  assert.equal(unlimited.expiresAt, null);
  assert.deepEqual(unlimited.warnings, []);
  assert.equal(unknown.expiresAt, undefined);
  assert.match(unknown.warnings[0], /No se pudo comprobar/);
});

test("Las credenciales revocadas y el cambio de Instagram detienen la lectura y conservan el último corte", async () => {
  const history = { account };
  const getToken = () => "user-secret";
  await report(account, history, "auto", getToken, graph(account), now);
  let calls = 0;
  const expired = await report(
    account,
    history,
    "auto",
    getToken,
    async () => {
      calls++;
      return invalid();
    },
    now + 7 * 3600000,
  );
  assert.equal(calls, 1);
  assert.equal(expired.result.reconnect, true);
  assert.equal(expired.result.facebook.status, "histórico");
  assert.doesNotMatch(JSON.stringify(expired), /secret/);
  const changed = await report(
    account,
    history,
    "refresh",
    getToken,
    graph({ ...account, instagramId: "555" }),
    now + 1000,
  );
  assert.equal(changed.updated, false);
  assert.match(changed.result.warnings[0], /vinculada/);
  const offline = await report(
    account,
    history,
    "offline",
    () => {
      throw new Error("Sin llavero");
    },
    graph(account),
    now + 1000,
  );
  assert.equal(offline.result.instagram?.status, "histórico");
  assert.deepEqual(offline.result.warnings, []);
});

test("Conserva una serie histórica si una red falla y distingue los ceros de los huecos", async () => {
  const history = { account };
  const token = () => "user-secret";
  await report(account, history, "auto", token, graph(account), now);
  const request: typeof fetch = async (input, options) => {
    if (String(input).includes("metric=reach")) return Response.json({ data: [] });
    if (String(input).includes("published_posts")) throw new Error("page-secret");
    return graph(account, 19)(input, options);
  };
  const { result } = await report(account, history, "refresh", token, request, now + 3600000);
  assert.equal(result.warnings.length, 2);
  assert.equal(result.instagram?.status, "histórico");
  assert.equal(result.instagram?.values[0].value, 0);
  assert.equal(result.facebook.status, "actualizado");
  assert.equal(result.facebook.values[0].value, 19);
  assert.equal(result.facebook.posts.status, "histórico");
  assert.doesNotMatch(JSON.stringify(result), /secret/);
});

test("Sin permiso para contar comentarios, lee las publicaciones de Facebook y deja el dato vacío", async () => {
  const request: typeof fetch = async (input, options) => {
    const url = String(input);
    if (url.includes("comments.limit"))
      return Response.json({ error: { code: 10 } }, { status: 400 });
    if (url.includes("published_posts")) {
      return Response.json({ data: [{ id: "111_44", created_time: closure }] });
    }
    return graph(account)(input, options);
  };

  const { result } = await report(
    account,
    { account },
    "refresh",
    () => "user-secret",
    request,
    now,
  );

  assert.deepEqual(result.warnings, []);
  assert.equal(result.facebook.posts.items[0].id, "111_44");
  assert.equal(result.facebook.posts.items[0].comments, undefined);
});

test("Descarta fallos de autorización al conectar y evita sobrescribir la credencial", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "content-connect-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const fail = () => {
    throw new Error("No debe acceder al llavero.");
  };
  const deps = {
    prompt: async () => "user-secret",
    request: async () => invalid(),
    now: Date.now,
    vault: { get: fail, store: fail, clear: fail },
  };
  await assert.rejects(metaCommand(["connect", "demo", "444"], deps, root), {
    message: "Autorización vencida o revocada.",
  });
  assert.deepEqual(await metaCommand(["list"], deps, root), []);
});

test("El inventario guarda textos e imágenes sin enlaces firmados y sigue si falta una métrica", async (t) => {
  const { deps, run, file } = await workspace(t);
  await run("connect", "marca-a", account.pageId);
  const cdn = "https://scontent.fbcdn.net/foto.jpg?firma=cdn-secret";
  deps.request = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname === "scontent.fbcdn.net") {
      assert.equal(new Headers(options?.headers).has("Authorization"), false);
      const type = url.pathname.endsWith(".mp4") ? "video/mp4" : "image/jpeg";
      return new Response("bytes", { headers: { "content-type": type } });
    }
    const fields = url.searchParams.get("fields") ?? "";
    if (url.pathname === "/v27.0/111" && fields.startsWith("name")) {
      return Response.json({ name: "Marca A", about: "Bio", cover: { source: cdn } });
    }
    if (url.pathname.endsWith("/published_posts")) {
      return Response.json({
        data: [
          {
            id: "111_44",
            created_time: closure,
            message: "Hola",
            full_picture: cdn,
            attachments: {
              data: [
                {
                  subattachments: {
                    data: [{ media: { image: { src: cdn } } }, { media: { image: { src: cdn } } }],
                  },
                },
              ],
            },
          },
        ],
        paging: { next: "https://example.org/?access_token=page-secret" },
      });
    }
    if (url.pathname.endsWith("/video_reels")) {
      return Response.json({
        data: [{ id: "77", created_time: closure, source: cdn.replace(".jpg", ".mp4") }],
      });
    }
    if (url.pathname === "/v27.0/222") return Response.json({ username: "marca" });
    if (url.pathname === "/v27.0/222/media") {
      return Response.json({
        data: [
          {
            id: "88",
            timestamp: closure,
            media_type: "IMAGE",
            media_url: "https://example.org/ajena.jpg",
          },
        ],
      });
    }
    if (url.pathname === "/v27.0/88/insights") {
      return Response.json({ data: [{ name: "reach", values: [{ value: 0 }] }] });
    }
    if (url.pathname === "/v27.0/111_44/insights") {
      return Response.json({ error: { code: 100, message: "page-secret" } }, { status: 400 });
    }
    return graph(account)(input, options);
  };

  const result = await run("inventory", "marca-a");

  assert.ok("file" in result);
  const post = result.facebook.posts?.[0];
  assert.equal(post?.message, "Hola");
  assert.equal(post?.metrics, null);
  assert.deepEqual(result.facebook.reels?.[0].videos, ["videos/facebook-reel-77.mp4"]);
  assert.equal(post?.images.length, 2);
  assert.equal(result.instagram?.posts?.[0].metrics?.reach, 0);
  assert.equal(result.instagram?.posts?.[0].metrics?.views, null);
  assert.deepEqual(result.instagram?.posts?.[0].images, []);
  assert.equal(result.warnings.length, 3, result.warnings.join("\n"));
  const folder = join("inventario", "2026-12-30");
  assert.equal(await readFile(file("marca-a", join(folder, post!.images[0])), "utf8"), "bytes");
  const saved = await readFile(file("marca-a", join(folder, "inventario.json")), "utf8");
  assert.doesNotMatch(JSON.stringify(result) + saved, /secret/);
});
