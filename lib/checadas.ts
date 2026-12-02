// Normalización de registros del API, filtros, conteos y helpers de formato.
// No importa nada del servidor: también lo usa el cliente.

import type { RegistroAsistencia } from "./ctrlit";
import type { FilaPersonal } from "./personal";

export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = lunes

export type Checada = {
  entrada: string; // "08:39"
  salida: string | null; // "18:09" o null si no hay salida
  salidaDiaSiguiente: boolean; // true → mostrar "+1"
  minutos: number | null; // minutos trabajados; null si no hay salida
  entradaReal: string | null; // hora real ("07:42") solo si la entrada se ajustó (regla H Flex); si no, null
  salidaReal: string | null; // hora real ("20:05") solo si la salida se ajustó (regla H Flex); si no, null
};

export type Colaborador = {
  id: string; // RFC normalizado: la única clave común a CtrlIT y Personal
  nombreCompleto: string; // "NOMBRE APELLIDO_PATERNO APELLIDO_MATERNO"
  rfc: string;
  iniciales: string; // "CN"
  personal: string | null; // número de personal ("0279"); null si no hay cruce
  departamento: string | null; // "VENTAS"; null si no hay cruce o falló la BD
  fuente: string | null; // "Aplica HE" | "H Flex" | null
  dias: (Checada | null)[]; // siempre 7 posiciones, de lunes a domingo; todas null si no checó en la semana
};

export type DatosSemana = {
  semana: string; // "2026-W49"
  lunes: string; // "2026-11-30" (ISO)
  consultadoEn: string; // ISO del momento de la consulta
  plantillaDisponible: boolean; // false cuando falló SQL Server (modo degradado)
  colaboradores: Colaborador[];
};

export type Filtro = "todos" | "completos" | "sinSalida" | "sinRegistro";

/** Etiqueta para quien no tiene departamento. En el modelo se guarda `null`. */
export const SIN_DEPARTAMENTO = "SIN DEPARTAMENTO";

export const META_DIARIA_MIN = 570; // 9.5h

// Ventana de horario H Flex (SPEC 03): la entrada cuenta desde las 08:00 y la salida hasta las 19:30.
export const FUENTE_H_FLEX = "H Flex";
export const H_FLEX_ENTRADA_MIN = 8 * 60; // 08:00, en minutos del día
export const H_FLEX_SALIDA_MAX = 19 * 60 + 30; // 19:30, en minutos del día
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

/** Clave de cruce entre CtrlIT y Personal. */
function claveRfc(rfc: string | null | undefined): string {
  return limpiar(rfc).toUpperCase();
}

/** Hora de pared `minutosDelDia` en la fecha `fecha` ("yyyy-MM-dd"). */
function horaEnFecha(fecha: string, minutosDelDia: number): HoraPared {
  const h = String(Math.floor(minutosDelDia / 60)).padStart(2, "0");
  const m = String(minutosDelDia % 60).padStart(2, "0");
  return { fecha, hora: `${h}:${m}`, ms: Date.parse(`${fecha}T00:00:00Z`) + minutosDelDia * 60000 };
}

/**
 * Convierte el acumulado de un día en la `Checada` que ve el cliente.
 *
 * Primero se valida la salida con las horas reales (una salida ≤ entrada se descarta).
 * Después, si `hFlex` y la salida no cae al día siguiente, se aplica la ventana H Flex:
 * entrada mínima 08:00 y salida máxima 19:30 de la fecha de entrada. Los minutos se
 * calculan con las horas ajustadas y nunca son negativos.
 */
function convertirDia(d: Acumulado | null, hFlex: boolean): Checada | null {
  if (!d) return null;
  const salidaValida = d.salida && d.salida.ms > d.entrada.ms ? d.salida : null;
  const salidaDiaSiguiente = !!salidaValida && salidaValida.fecha > d.entrada.fecha;

  let entrada = d.entrada;
  let salida = salidaValida;
  if (hFlex && !salidaDiaSiguiente) {
    const minima = horaEnFecha(d.entrada.fecha, H_FLEX_ENTRADA_MIN);
    if (entrada.ms < minima.ms) entrada = minima;
    const maxima = horaEnFecha(d.entrada.fecha, H_FLEX_SALIDA_MAX);
    if (salida && salida.ms > maxima.ms) salida = maxima;
  }

  return {
    entrada: entrada.hora,
    salida: salida?.hora ?? null,
    salidaDiaSiguiente,
    minutos: salida ? Math.max(0, Math.round((salida.ms - entrada.ms) / 60000)) : null,
    entradaReal: entrada !== d.entrada ? d.entrada.hora : null,
    salidaReal: salida && salidaValida && salida !== salidaValida ? salidaValida.hora : null,
  };
}

/** Iniciales a partir del nombre completo de Personal ("NOMBRE(S) PATERNO MATERNO"): primer nombre + paterno. */
function inicialesDeNombreCompleto(nombreCompleto: string): string {
  const partes = nombreCompleto.split(" ").filter(Boolean);
  const paterno = partes.length >= 3 ? partes[partes.length - 2] : partes[1];
  return `${partes[0]?.charAt(0) ?? ""}${paterno?.charAt(0) ?? ""}`.toUpperCase() || "?";
}

/**
 * Agrupa los registros crudos por colaborador (RFC) y día de la semana que empieza en `lunes`,
 * y los une con la plantilla de Personal.
 *
 * - El día se toma de la fecha de `entrada_format`; un turno nocturno queda en el día
 *   de entrada y su salida se marca con `salidaDiaSiguiente`.
 * - Si un colaborador tiene dos registros el mismo día, se toma la entrada más temprana
 *   y la salida más tardía.
 * - Registros fuera de la semana o sin entrada válida se ignoran.
 * - Con `plantilla`: el universo es ALTA ∪ quien checó. Quien está en ALTA sin checadas
 *   aparece con sus 7 días en `null`. Con cruce, nombre, número de personal, departamento
 *   y fuente salen de Personal.
 * - Con `plantilla = null` (modo degradado): solo quien checó, con los datos de CtrlIT.
 * - El resultado va ordenado alfabéticamente por nombre completo.
 */
export function agruparPorColaborador(
  registros: RegistroAsistencia[],
  lunes: string,
  plantilla: FilaPersonal[] | null,
): Colaborador[] {
  const porRfc = new Map<string, { base: RegistroAsistencia; dias: (Acumulado | null)[] }>();

  for (const r of registros) {
    const entrada = parseHoraPared(r.entrada_format);
    if (!entrada) continue;
    const dia = diasEntre(lunes, entrada.fecha);
    if (dia < 0 || dia > 6) continue;

    // Sin RFC se agrupa por trab_id para no perder el registro.
    const clave = claveRfc(r.rut_trabajador) || `trab:${r.trab_id}`;
    const salida = parseHoraPared(r.salida_format);
    let item = porRfc.get(clave);
    if (!item) {
      item = { base: r, dias: Array(7).fill(null) };
      porRfc.set(clave, item);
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

  // Quien checó en la semana (con o sin cruce en Personal).
  const filaPorRfc = new Map((plantilla ?? []).map((f) => [f.rfc, f]));
  for (const [clave, { base, dias }] of porRfc) {
    const nombre = limpiar(base.nombre);
    const paterno = limpiar(base.apellido_paterno);
    const fila = filaPorRfc.get(clave);
    const nombreCtrlit = limpiar(`${nombre} ${paterno} ${limpiar(base.apellido_materno)}`).toUpperCase();

    colaboradores.push({
      id: clave,
      nombreCompleto: fila?.nombre || nombreCtrlit,
      rfc: claveRfc(base.rut_trabajador),
      iniciales: `${nombre.charAt(0)}${paterno.charAt(0)}`.toUpperCase() || "?",
      personal: fila?.personal || null,
      departamento: fila?.departamento || null,
      fuente: fila?.fuente ?? null,
      dias: dias.map((d) => convertirDia(d, fila?.fuente === FUENTE_H_FLEX)),
    });
  }

  // Quien está en ALTA sin checadas en la semana.
  for (const fila of plantilla ?? []) {
    if (porRfc.has(fila.rfc)) continue;
    colaboradores.push({
      id: fila.rfc,
      nombreCompleto: fila.nombre,
      rfc: fila.rfc,
      iniciales: inicialesDeNombreCompleto(fila.nombre),
      personal: fila.personal || null,
      departamento: fila.departamento || null,
      fuente: fila.fuente,
      dias: Array(7).fill(null),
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
    case "sinRegistro":
      return checada === null;
  }
}

/**
 * `null` = todos los departamentos; `SIN_DEPARTAMENTO` = quien tiene `departamento === null`.
 */
function cumpleDepartamento(c: Colaborador, departamento: string | null): boolean {
  if (departamento === null) return true;
  if (departamento === SIN_DEPARTAMENTO) return c.departamento === null;
  return c.departamento === departamento;
}

/** Conteos de los 4 filtros dentro del departamento. `todos` no depende del día; los otros sí. */
export function contar(
  colaboradores: Colaborador[],
  dia: DiaSemana,
  departamento: string | null,
): Record<Filtro, number> {
  const delDepartamento = colaboradores.filter((c) => cumpleDepartamento(c, departamento));
  return {
    todos: delDepartamento.length,
    completos: delDepartamento.filter((c) => cumpleFiltro(c, dia, "completos")).length,
    sinSalida: delDepartamento.filter((c) => cumpleFiltro(c, dia, "sinSalida")).length,
    sinRegistro: delDepartamento.filter((c) => cumpleFiltro(c, dia, "sinRegistro")).length,
  };
}

/**
 * Aplica el departamento, el filtro del día y la búsqueda por nombre, RFC o número de personal
 * (sin mayúsculas ni acentos).
 */
export function filtrar(
  colaboradores: Colaborador[],
  dia: DiaSemana,
  filtro: Filtro,
  texto: string,
  departamento: string | null,
): Colaborador[] {
  const q = normalizarTexto(texto.trim());
  return colaboradores.filter(
    (c) =>
      cumpleDepartamento(c, departamento) &&
      cumpleFiltro(c, dia, filtro) &&
      (!q ||
        normalizarTexto(c.nombreCompleto).includes(q) ||
        normalizarTexto(c.rfc).includes(q) ||
        (c.personal !== null && c.personal.includes(q))),
  );
}

/** Departamentos presentes, ordenados; `SIN_DEPARTAMENTO` al final solo si alguien no tiene. */
export function departamentosDe(colaboradores: Colaborador[]): string[] {
  const nombres = new Set<string>();
  let haySinDepartamento = false;
  for (const c of colaboradores) {
    if (c.departamento) nombres.add(c.departamento);
    else haySinDepartamento = true;
  }
  const lista = [...nombres].sort((a, b) => a.localeCompare(b, "es"));
  return haySinDepartamento ? [...lista, SIN_DEPARTAMENTO] : lista;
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
