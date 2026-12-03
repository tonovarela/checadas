// Regla de acceso solo desde navegadores en macOS (SPEC 07).
// Es un filtro de uso normal, no un control de seguridad: el User-Agent se puede falsificar.
// Sin dependencias de Next, para probarla aislada.

/** Texto de la respuesta 403. */
export const MENSAJE_SOLO_MACOS = "Acceso permitido solo desde equipos macOS.";

/**
 * true si el navegador declara macOS: el User-Agent contiene "Macintosh" y, si viene
 * Sec-CH-UA-Platform, su valor (sin comillas) es "macOS".
 *
 * Safari en iPad (iPadOS 13+) manda el mismo User-Agent que una Mac: pasa como Mac (limitación aceptada).
 */
export function esNavegadorMac(userAgent: string | null, plataforma: string | null): boolean {
  if (!userAgent?.includes("Macintosh")) return false;
  // Safari y Firefox no mandan el Client Hint: basta el User-Agent.
  if (plataforma === null) return true;
  return plataforma.trim().replace(/^"|"$/g, "").toLowerCase() === "macos";
}

/** false solo si VALIDAR_MACOS es "false" (sin distinguir mayúsculas). */
export function validacionMacActiva(valor: string | undefined): boolean {
  return valor?.trim().toLowerCase() !== "false";
}
