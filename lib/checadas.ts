// Normalización de registros del API, filtros, conteos y helpers de formato.
// No importa nada del servidor: también lo usa el cliente.

import type { RegistroAsistencia } from "./ctrlit";

export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = lunes

export type Checada = {
  entrada: string; // "08:39"
  salida: string | null; // "18:09" o null si no hay salida
  salidaDiaSiguiente: boolean; // true → mostrar "+1"
  minutos: number | null; // minutos trabajados; null si no hay salida
};

export type Colaborador = {
  id: number; // trab_id
  nombreCompleto: string; // "NOMBRE APELLIDO_PATERNO APELLIDO_MATERNO"
  rfc: string;
  iniciales: string; // "CN"
  dias: (Checada | null)[]; // siempre 7 posiciones, de lunes a domingo
};

export type DatosSemana = {
  semana: string; // "2026-W49"
  lunes: string; // "2026-11-30" (ISO)
  consultadoEn: string; // ISO del momento de la consulta
  colaboradores: Colaborador[];
};

export type Filtro = "todos" | "completos" | "sinSalida";

export const META_DIARIA_MIN = 570; // 9.5h
export const TOPE_GRAFICA_MIN = 720; // 12h

export const NOMBRES_DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;
export const LETRAS_DIAS = ["L", "M", "M", "J", "V", "S", "D"] as const;

// ---------- Parseo de horas de pared ----------

type HoraPared = { fecha: string; hora: string; ms: number };

/** "2026/12/02 08:39:00" → { fecha: "2026-12-02", hora: "08:39", ms } o null si viene "-" o mal formado. */
function parseHoraPared(valor: string | null | undefined): HoraPared | null {
  const m = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})/.exec(valor?.trim() ?? "");
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  return {
    fecha: `${y}-${mo}-${d}`,
    hora: `${h}:${mi}`,
    ms: Date.UTC(+y, +mo - 1, +d, +h, +mi),
  };
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}

function limpiar(texto: string | null | undefined): string {
  return (texto ?? "").trim().replace(/\s+/g, " ");
}

/** Minúsculas y sin acentos, para buscar ("Núñez" → "nunez"). */
export function normalizarTexto(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// ---------- Agrupación ----------

type Acumulado = { entrada: HoraPared; salida: HoraPared | null };

/**
 * Agrupa los registros crudos por colaborador y día de la semana que empieza en `lunes`.
 *
 * - El día se toma de la fecha de `entrada_format`; un turno nocturno queda en el día
 *   de entrada y su salida se marca con `salidaDiaSiguiente`.
 * - Si un colaborador tiene dos registros el mismo día, se toma la entrada más temprana
 *   y la salida más tardía.
 * - Registros fuera de la semana o sin entrada válida se ignoran.
 * - El resultado va ordenado alfabéticamente por nombre completo.
 */
export function agruparPorColaborador(registros: RegistroAsistencia[], lunes: string): Colaborador[] {
  const porId = new Map<number, { base: RegistroAsistencia; dias: (Acumulado | null)[] }>();

  for (const r of registros) {
    const entrada = parseHoraPared(r.entrada_format);
    if (!entrada) continue;
    const dia = diasEntre(lunes, entrada.fecha);
    if (dia < 0 || dia > 6) continue;

    const salida = parseHoraPared(r.salida_format);
    let item = porId.get(r.trab_id);
    if (!item) {
      item = { base: r, dias: Array(7).fill(null) };
      porId.set(r.trab_id, item);
    }

    const previo = item.dias[dia];
    if (!previo) {
      item.dias[dia] = { entrada, salida };
    } else {
      if (entrada.ms < previo.entrada.ms) previo.entrada = entrada;
      if (salida && (!previo.salida || salida.ms > previo.salida.ms)) previo.salida = salida;
    }
  }

  const colaboradores: Colaborador[] = [];
  for (const [id, { base, dias }] of porId) {
    const nombre = limpiar(base.nombre);
    const paterno = limpiar(base.apellido_paterno);
    const nombreCompleto = limpiar(`${nombre} ${paterno} ${limpiar(base.apellido_materno)}`).toUpperCase();
    const iniciales = `${nombre.charAt(0)}${paterno.charAt(0)}`.toUpperCase() || "?";

    colaboradores.push({
      id,
      nombreCompleto,
      rfc: limpiar(base.rut_trabajador).toUpperCase(),
      iniciales,
      dias: dias.map((d) => {
        if (!d) return null;
        const salidaValida = d.salida && d.salida.ms > d.entrada.ms ? d.salida : null;
        return {
          entrada: d.entrada.hora,
          salida: salidaValida?.hora ?? null,
          salidaDiaSiguiente: !!salidaValida && salidaValida.fecha > d.entrada.fecha,
          minutos: salidaValida ? Math.round((salidaValida.ms - d.entrada.ms) / 60000) : null,
        };
      }),
    });
  }

  return colaboradores.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, "es"));
}

// ---------- Filtros y conteos ----------

function cumpleFiltro(c: Colaborador, dia: DiaSemana, filtro: Filtro): boolean {
  const checada = c.dias[dia];
  switch (filtro) {
    case "todos":
      return true;
    case "completos":
      return !!checada && checada.salida !== null;
    case "sinSalida":
      return !!checada && checada.salida === null;
  }
}

/** Conteos de los 3 filtros. `todos` no depende del día; los otros dos sí. */
export function contar(colaboradores: Colaborador[], dia: DiaSemana): Record<Filtro, number> {
  return {
    todos: colaboradores.length,
    completos: colaboradores.filter((c) => cumpleFiltro(c, dia, "completos")).length,
    sinSalida: colaboradores.filter((c) => cumpleFiltro(c, dia, "sinSalida")).length,
  };
}

/** Aplica el filtro del día y la búsqueda por nombre o RFC (sin mayúsculas ni acentos). */
export function filtrar(colaboradores: Colaborador[], dia: DiaSemana, filtro: Filtro, texto: string): Colaborador[] {
  const q = normalizarTexto(texto.trim());
  return colaboradores.filter(
    (c) =>
      cumpleFiltro(c, dia, filtro) &&
      (!q || normalizarTexto(c.nombreCompleto).includes(q) || normalizarTexto(c.rfc).includes(q)),
  );
}

// ---------- Formato y semáforo ----------

/** 603 → "10h 03m" */
export function formatoHoras(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export type Semaforo = "verde" | "ambar" | "rojo";

/** Por día: ≥ 9.5h verde, < 9.5h ámbar. */
export function semaforoDia(minutos: number): Semaforo {
  return minutos >= META_DIARIA_MIN ? "verde" : "ambar";
}

export function totalSemana(c: Colaborador): number {
  return c.dias.reduce((acc, d) => acc + (d?.minutos ?? 0), 0);
}

export function diasConChecada(c: Colaborador): number {
  return c.dias.filter((d) => d !== null).length;
}

/** Por semana: verde si total ≥ 9.5h × días con checada; si no, rojo. */
export function semaforoSemana(c: Colaborador): Semaforo {
  return totalSemana(c) >= META_DIARIA_MIN * diasConChecada(c) ? "verde" : "rojo";
}

/** Tope del eje de la gráfica: 12h, o más si algún día lo supera. */
export function topeGrafica(c: Colaborador): number {
  return Math.max(TOPE_GRAFICA_MIN, ...c.dias.map((d) => d?.minutos ?? 0));
}
