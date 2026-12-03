// Acceso solo desde navegadores en macOS (SPEC 07).
// Corre antes de la página, de las navegaciones RSC, de la Server Action y de /api/foto.
// Si rechaza, no se renderiza ni se consulta nada.

import { NextResponse, type NextRequest } from "next/server";
import { MENSAJE_SOLO_MACOS, esNavegadorMac, validacionMacActiva } from "./lib/acceso";

export function proxy(request: NextRequest) {
  // Se lee en cada petición: VALIDAR_MACOS=false la apaga sin reconstruir la imagen.
  if (!validacionMacActiva(process.env.VALIDAR_MACOS)) return NextResponse.next();

  const userAgent = request.headers.get("user-agent");
  if (esNavegadorMac(userAgent, request.headers.get("sec-ch-ua-platform"))) return NextResponse.next();

  // Solo ruta y User-Agent recortado: sin IP, cookies ni otros headers.
  console.warn(
    `[acceso] Rechazado (no macOS): ${request.nextUrl.basePath}${request.nextUrl.pathname} UA="${(userAgent ?? "").slice(0, 200)}"`,
  );
  return new NextResponse(MENSAJE_SOLO_MACOS, {
    status: 403,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  // basePath (/checadas) se antepone solo. "/" cubre la raíz exacta (/checadas): el segundo
  // patrón con basePath exige "/checadas/…". Los estáticos no tienen datos y quedan fuera.
  matcher: ["/", "/((?!_next/static|favicon.ico).*)"],
};
