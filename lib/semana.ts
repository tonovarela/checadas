// Utilidades de semanas ISO (lunes a domingo).
// Las fechas se manejan como cadenas "yyyy-MM-dd" y la aritmética se hace en UTC
// para no depender de la zona del servidor. Solo "hoy" depende de la zona de México.

export const ZONA = "America/Mexico_City";

const RE_SEMANA = /^(\d{4})-W(\d{2})$/;

/** Fecha de hoy ("yyyy-MM-dd") en la zona America/Mexico_City. */
export function hoyEnMexico(ahora: Date = new Date()): string {
  // en-CA formatea como yyyy-MM-dd
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

function aUTC(fecha: string): Date {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function aISO(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function sumarDias(fecha: string, dias: number): string {
  const f = aUTC(fecha);
  f.setUTCDate(f.getUTCDate() + dias);
  return aISO(f);
}

/** Semana ISO ("2026-W49") a la que pertenece una fecha "yyyy-MM-dd". */
export function semanaDeFecha(fecha: string): string {
  const f = aUTC(fecha);
  const diaIso = f.getUTCDay() || 7; // 1 = lunes … 7 = domingo
  // El jueves de la misma semana determina el año ISO.
  f.setUTCDate(f.getUTCDate() + 4 - diaIso);
  const anio = f.getUTCFullYear();
  const inicioAnio = Date.UTC(anio, 0, 1);
  const numero = Math.ceil(((f.getTime() - inicioAnio) / 86400000 + 1) / 7);
  return `${anio}-W${String(numero).padStart(2, "0")}`;
}

/** Lunes ("yyyy-MM-dd") de una semana ISO ya válida. */
export function lunesDeSemana(semana: string): string {
  const m = RE_SEMANA.exec(semana);
  if (!m) throw new Error(`Semana inválida: ${semana}`);
  const anio = Number(m[1]);
  const numero = Number(m[2]);
  // El 4 de enero siempre cae en la semana 1.
  const cuatroEnero = new Date(Date.UTC(anio, 0, 4));
  const diaIso = cuatroEnero.getUTCDay() || 7;
  cuatroEnero.setUTCDate(cuatroEnero.getUTCDate() - (diaIso - 1) + (numero - 1) * 7);
  return aISO(cuatroEnero);
}

export function semanaActual(ahora: Date = new Date()): string {
  return semanaDeFecha(hoyEnMexico(ahora));
}

/**
 * Valida "YYYY-Www". Si el valor no es válido, no existe (p. ej. W53 en un año
 * de 52 semanas) o es posterior a la semana actual, devuelve la semana actual.
 */
export function parseSemana(valor: string | string[] | undefined | null, ahora: Date = new Date()): string {
  const actual = semanaActual(ahora);
  if (typeof valor !== "string") return actual;
  const m = RE_SEMANA.exec(valor);
  if (!m) return actual;
  const numero = Number(m[2]);
  if (numero < 1 || numero > 53) return actual;
  // Rechaza semanas inexistentes: la ida y vuelta debe dar el mismo valor.
  if (semanaDeFecha(lunesDeSemana(valor)) !== valor) return actual;
  if (valor > actual) return actual; // "YYYY-Www" se compara bien como texto
  return valor;
}

/** Las 7 fechas ("yyyy-MM-dd") de la semana, de lunes a domingo. */
export function diasDeSemana(semana: string): string[] {
  const lunes = lunesDeSemana(semana);
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

export function semanaAnterior(semana: string): string {
  return semanaDeFecha(sumarDias(lunesDeSemana(semana), -7));
}

export function semanaSiguiente(semana: string): string {
  return semanaDeFecha(sumarDias(lunesDeSemana(semana), 7));
}

/** Número de semana ("49") para la etiqueta "Semana 49". */
export function numeroSemana(semana: string): number {
  return Number(semana.slice(-2));
}

/** "yyyy-MM-dd" → "dd-MM-yyyy" (formato que espera el API). */
export function formatoApi(fecha: string): string {
  const [y, m, d] = fecha.split("-");
  return `${d}-${m}-${y}`;
}

/** "yyyy-MM-dd" → "dd/mm" (formato de la fila de días). */
export function formatoCorto(fecha: string): string {
  const [, m, d] = fecha.split("-");
  return `${d}/${m}`;
}
