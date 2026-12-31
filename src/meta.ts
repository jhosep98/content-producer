import { z } from "zod";

export const assetId = z.string().regex(/^[1-9]\d{0,29}$/);
export const accountSchema = z.object({
  pageId: assetId,
  instagramId: assetId.nullable(),
});
export type Account = z.infer<typeof accountSchema>;

const tokenSchema = z
  .string()
  .min(1)
  .max(8192)
  .regex(/^[A-Za-z0-9._~-]+$/);
const graph = "https://graph.facebook.com/v27.0/";

export class AuthorizationError extends Error {}
export class AccountChanged extends Error {}
class PermissionError extends Error {}

export async function get(path: string, token: string, request: typeof fetch) {
  const response = await request(graph + path, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new Error("No se pudo conectar con Meta.");
  });
  // Los mensajes de error y los enlaces de paginación pueden contener credenciales.
  const body: unknown = await response.json().catch(() => null);
  const failure = z.object({ error: z.object({ code: z.number().int() }) }).safeParse(body);
  if (failure.success) {
    const { code } = failure.data.error;
    if (code === 190 || code === 102)
      throw new AuthorizationError("Autorización vencida o revocada.");
    if (code === 10 || (code >= 200 && code <= 299))
      throw new PermissionError("Revisa los permisos de lectura del activo.");
    throw new Error(`Meta devolvió el código ${code}.`);
  }
  if (response.status === 401) throw new AuthorizationError("Meta rechazó la credencial.");
  if (!response.ok || !body)
    throw new Error(`Respuesta inválida de Meta (HTTP ${response.status}).`);
  return body;
}

export async function resolvePage(pageId: string, userToken: string, request: typeof fetch) {
  if (!assetId.safeParse(pageId).success || !tokenSchema.safeParse(userToken).success) {
    throw new Error("Verifica el ID de página y el token de usuario de Meta.");
  }
  const fields = "id,instagram_business_account,access_token";
  const page = z
    .object({
      id: z.literal(pageId),
      instagram_business_account: z.object({ id: assetId }).nullish(),
      access_token: tokenSchema,
    })
    .safeParse(await get(`${pageId}?fields=${fields}`, userToken, request));
  if (!page.success)
    throw new Error("Verifica el ID de página y el permiso para obtener su token.");
  return {
    account: { pageId, instagramId: page.data.instagram_business_account?.id ?? null },
    pageToken: page.data.access_token,
  };
}

const expiry = z.object({
  data: z.object({
    expires_at: z.number().int().nonnegative(),
    data_access_expires_at: z.number().int().nonnegative().default(0),
  }),
});

// Meta usa 0 cuando no hay fecha límite. Aquí se representa con null.
export async function tokenExpiry(userToken: string, request: typeof fetch) {
  const result = expiry.safeParse(
    await get(`debug_token?input_token=${userToken}`, userToken, request),
  );
  if (!result.success) throw new Error("Meta no informó la caducidad.");
  const limits = [result.data.data.expires_at, result.data.data.data_access_expires_at].filter(
    Boolean,
  );
  return limits.length ? new Date(Math.min(...limits) * 1000).toISOString() : null;
}

// Meta a veces devuelve +0000. Usamos un único cierre UTC incluso si cambia el formato.
export const time = z
  .string()
  .transform((value) => value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"))
  .pipe(z.iso.datetime({ offset: true }))
  .transform((value) => new Date(value).toISOString());

export const pointSchema = z.object({ value: z.number().nonnegative(), end_time: time });
export type Point = z.infer<typeof pointSchema>;
const insights = z.object({
  data: z.array(
    z.object({
      name: z.string(),
      period: z.literal("day"),
      values: z.array(pointSchema),
    }),
  ),
});

export const metrics = { instagram: "reach", facebook: "page_media_view" } as const;
export type Network = keyof typeof metrics;

export async function daily(
  network: Network,
  id: string,
  token: string,
  now: number,
  request: typeof fetch,
) {
  const name = metrics[network];
  const until = Math.floor(now / 1000);
  const since = until - 28 * 86400;
  const path = `${id}/insights?metric=${name}&period=day&since=${since}&until=${until}`;
  const result = insights.safeParse(await get(path, token, request));
  if (!result.success) throw new Error(`Serie inesperada para ${name}.`);
  const metric = result.data.data.find((item) => item.name === name);
  const values = metric?.values.filter((item) => {
    const end = Date.parse(item.end_time) / 1000;
    return end > since && end <= until;
  });
  if (!values?.length) throw new Error(`Sin datos diarios completos para ${name}.`);
  return values;
}

const count = z.number().int().nonnegative().nullish();
export const publicationSchema = z.object({
  id: z.string().regex(/^\d+(?:_\d+)?$/),
  publishedAt: time,
  comments: count,
  likes: count,
  shares: count,
  format: z.enum(["IMAGE", "CAROUSEL_ALBUM", "VIDEO", "REELS", "FEED"]).optional(),
});
export type Publication = z.infer<typeof publicationSchema>;

const instagramMedia = z.object({
  data: z.array(
    z.object({
      id: assetId,
      timestamp: time,
      media_type: z.string(),
      media_product_type: z.string().optional(),
      like_count: count,
      comments_count: count,
    }),
  ),
});
const facebookPosts = z.object({
  data: z.array(
    z.object({
      id: z.string().regex(/^\d+(?:_\d+)?$/),
      created_time: time,
      shares: z.object({ count }).nullish(),
      comments: z.object({ summary: z.object({ total_count: count }) }).nullish(),
    }),
  ),
});

export async function recent(
  network: Network,
  id: string,
  token: string,
  request: typeof fetch,
): Promise<Publication[]> {
  if (network === "instagram") {
    const path = `${id}/media?fields=id,timestamp,media_type,media_product_type,like_count,comments_count&limit=12`;
    const result = instagramMedia.safeParse(await get(path, token, request));
    if (!result.success) throw new Error("Formato de publicaciones inesperado en Instagram.");
    return result.data.data.map((item) => ({
      id: item.id,
      publishedAt: item.timestamp,
      comments: item.comments_count,
      likes: item.like_count,
      format: publicationSchema.shape.format
        .catch(undefined)
        .parse(item.media_product_type === "REELS" ? "REELS" : item.media_type),
    }));
  }
  const path = `${id}/published_posts?limit=12&fields=id,created_time,shares`;
  // El conteo de comentarios exige pages_read_user_content, un permiso opcional.
  const body = await get(`${path},comments.limit(0).summary(true)`, token, request).catch(
    (error: unknown) => {
      if (error instanceof PermissionError) return get(path, token, request);
      throw error;
    },
  );
  const result = facebookPosts.safeParse(body);
  if (!result.success) throw new Error("Formato de publicaciones inesperado en Facebook.");
  return result.data.data.map((item) => ({
    id: item.id,
    publishedAt: item.created_time,
    comments: item.comments?.summary.total_count,
    shares: item.shares?.count,
  }));
}
