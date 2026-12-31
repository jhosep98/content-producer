import { createSign } from "node:crypto";
import { z } from "zod";

export const propertySchema = z
  .string()
  .regex(/^(sc-domain:[a-z0-9-]+(\.[a-z0-9-]+)+|https?:\/\/[a-z0-9.-]+\/[\w./-]*)$/);
export const keySchema = z.object({
  type: z.literal("service_account"),
  client_email: z.string().regex(/^[a-z0-9.-]+@[a-z0-9.-]+\.gserviceaccount\.com$/),
  private_key: z.string().startsWith("-----BEGIN PRIVATE KEY-----"),
});
export type ServiceKey = z.infer<typeof keySchema>;

const tokenUrl = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/webmasters.readonly";

const failure = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});
export class PropertyDenied extends Error {}

async function send(url: string, options: RequestInit, request: typeof fetch) {
  const response = await request(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  }).catch(() => {
    throw new Error("No se pudo conectar con Google.");
  });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 403 || response.status === 404) {
    // El mensaje de Google se descarta. Solo se usa el motivo.
    const reason = failure.safeParse(body).data?.error.errors[0]?.reason;
    if (reason === "accessNotConfigured")
      throw new Error("La API de Search Console no está habilitada en el proyecto de la clave.");
    throw new PropertyDenied(
      "La cuenta de servicio no tiene acceso a esa propiedad. Revisa que figure entre sus usuarios.",
    );
  }
  if (!response.ok || !body) throw new Error(`Google respondió con HTTP ${response.status}.`);
  return body;
}

export async function accessToken(key: ServiceKey, request: typeof fetch, now: number) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const issued = Math.floor(now / 1000);
  const claims = { iss: key.client_email, scope, aud: tokenUrl, iat: issued, exp: issued + 600 };
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  let signature;
  try {
    signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  } catch {
    throw new Error("La clave de la cuenta de servicio no es válida.");
  }
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: `${unsigned}.${signature}`,
  });
  const result = z
    .object({ access_token: z.string().min(1) })
    .safeParse(await send(tokenUrl, { method: "POST", body }, request));
  if (!result.success) throw new Error("Google no devolvió un token de acceso.");
  return result.data.access_token;
}

export async function visibleProperties(token: string, request: typeof fetch) {
  const headers = { Authorization: `Bearer ${token}` };
  const body = await send("https://www.googleapis.com/webmasters/v3/sites", { headers }, request);
  const sites = z.object({ siteEntry: z.array(z.object({ siteUrl: z.string() })).default([]) });
  return sites.parse(body).siteEntry.map((site) => site.siteUrl);
}

const row = z.object({
  keys: z.array(z.string()).default([]),
  clicks: z.number().nonnegative(),
  impressions: z.number().nonnegative(),
  ctr: z.number().nonnegative(),
  position: z.number().nonnegative(),
});
const rows = z.object({ rows: z.array(row).default([]) });
const sitemaps = z.object({
  sitemap: z
    .array(
      z.object({
        path: z.string(),
        lastDownloaded: z.string().optional(),
        isPending: z.boolean().optional(),
        errors: z.coerce.number().optional(),
        warnings: z.coerce.number().optional(),
      }),
    )
    .default([]),
});

const tables = {
  daily: ["date"],
  queries: ["query"],
  pages: ["page"],
  queryPages: ["query", "page"],
  countries: ["country"],
  devices: ["device"],
};
const limit = 1000;

export async function searchReport(
  property: string,
  token: string,
  request: typeof fetch,
  now: number,
) {
  const site = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const date = (time: number) => new Date(time).toISOString().slice(0, 10);
  const range = { startDate: date(now - 90 * 86400000), endDate: date(now) };
  const query = async (dimensions: string[]) => {
    const body = JSON.stringify({ ...range, dimensions, rowLimit: limit, dataState: "final" });
    const result = rows.safeParse(
      await send(`${site}/searchAnalytics/query`, { method: "POST", headers, body }, request),
    );
    if (!result.success) throw new Error("Formato inesperado en Search Console.");
    return result.data.rows;
  };

  const warnings: string[] = [];
  const [total] = await query([]);
  const data: Record<string, object[]> = {};
  for (const [name, dimensions] of Object.entries(tables)) {
    const found = await query(dimensions);
    if (found.length === limit) warnings.push(`${name}: solo las primeras ${limit} filas.`);
    data[name] = found.map(({ keys, ...values }) => ({
      ...Object.fromEntries(dimensions.map((dimension, index) => [dimension, keys[index]])),
      ...values,
    }));
  }
  const listed = z
    .array(z.object({ clicks: z.number(), impressions: z.number() }))
    .parse(data.queries);
  const sum = (field: "clicks" | "impressions") =>
    listed.reduce((result, item) => result + item[field], 0);
  const maps = sitemaps.safeParse(await send(`${site}/sitemaps`, { headers }, request));
  if (!maps.success) warnings.push("No se pudo leer el estado de los sitemaps.");
  return {
    ...range,
    totals: total
      ? {
          clicks: total.clicks,
          impressions: total.impressions,
          ctr: total.ctr,
          position: total.position,
        }
      : null,
    listedQueries: { clicks: sum("clicks"), impressions: sum("impressions") },
    ...data,
    sitemaps: maps.success ? maps.data.sitemap : null,
    warnings,
  };
}
