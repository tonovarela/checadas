// Reenvía la foto del colaborador desde el servicio interno de Lito.
// El host es fijo y `personal` solo admite dígitos, para evitar SSRF o path traversal.

import type { NextRequest } from "next/server";

const ORIGEN_FOTOS = "https://servicios.litoprocess.com/colaboradores/api/foto/";
const PERSONAL_VALIDO = /^\d{1,10}$/;

function sinFoto(status: 400 | 404): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/foto/[personal]">) {
  const { personal } = await ctx.params;
  if (!PERSONAL_VALIDO.test(personal)) return sinFoto(400);

  let upstream: Response;
  try {
    upstream = await fetch(`${ORIGEN_FOTOS}${personal}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return sinFoto(404);
  }

  const tipo = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !tipo.startsWith("image/") || !upstream.body) {
    await upstream.body?.cancel();
    return sinFoto(404);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": tipo,
      "Cache-Control": "private, max-age=86400",
    },
  });
}
