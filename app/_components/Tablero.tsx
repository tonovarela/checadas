"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type MouseEvent } from "react";
import {
  NOMBRES_DIAS,
  contar,
  departamentosDe,
  filtrar,
  type DatosSemana,
  type DiaSemana,
  type Filtro,
} from "@/lib/checadas";
import {
  ZONA,
  diasDeSemana,
  formatoCorto,
  numeroSemana,
  semanaAnterior,
  semanaDeFecha,
  semanaSiguiente,
} from "@/lib/semana";
import { actualizar } from "../actions";
import { AvisoCarga, BarraProgreso } from "./Cargando";
import TarjetaColaborador from "./TarjetaColaborador";

const FILTROS: { id: Filtro; etiqueta: string; punto: string }[] = [
  { id: "todos", etiqueta: "TODOS", punto: "bg-slate-400" },
  { id: "completos", etiqueta: "COMPLETOS", punto: "bg-green-400" },
  { id: "sinSalida", etiqueta: "SIN SALIDA", punto: "bg-sky-400" },
  { id: "sinRegistro", etiqueta: "SIN REGISTRO", punto: "bg-slate-500" },
  { id: "vacaciones", etiqueta: "VACACIONES (SEMANA)", punto: "bg-amber-400" },
];

// Clases completas para que Tailwind las detecte: 5 filtros con plantilla y Buk, 3 o 4 en modo degradado.
const COLUMNAS_FILTROS: Record<number, string> = {
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-5",
};

/** ISO → "08:33 a.m." en la zona de México. */
function horaActualizado(iso: string): string {
  const texto = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
  return texto.replace(/\s?AM$/i, " a.m.").replace(/\s?PM$/i, " p.m.");
}

type Props = {
  datos: DatosSemana;
  /** Fecha de hoy ("yyyy-MM-dd") en México, calculada en el servidor. */
  hoy: string;
};

export default function Tablero({ datos, hoy }: Props) {
  const fechas = useMemo(() => diasDeSemana(datos.semana), [datos.semana]);
  const esSemanaActual = datos.semana === semanaDeFecha(hoy);

  const [dia, setDia] = useState<DiaSemana>(() =>
    esSemanaActual ? (Math.max(0, fechas.indexOf(hoy)) as DiaSemana) : 0,
  );
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [texto, setTexto] = useState("");
  // null = todos los departamentos. Sin plantilla no hay selector y siempre es null.
  const [departamentoElegido, setDepartamento] = useState<string | null>(null);
  const [actualizando, startTransition] = useTransition();
  // Cambio de semana: router.push dentro de una transición mantiene `navegando` en true
  // hasta que el servidor termina de construir la nueva semana.
  const router = useRouter();
  const [navegando, startNavegacion] = useTransition();
  const [semanaDestino, setSemanaDestino] = useState<string | null>(null);
  const ocupado = navegando || actualizando;
  const textoCarga =
    navegando && semanaDestino ? `Cargando semana ${numeroSemana(semanaDestino)}…` : "Actualizando datos…";

  /** Clic normal en ‹ ›: navega en una transición. Ctrl/⌘/clic medio conservan el comportamiento del enlace. */
  function irASemana(e: MouseEvent<HTMLAnchorElement>, semana: string) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setSemanaDestino(semana);
    startNavegacion(() => router.push(`?semana=${semana}`));
  }

  const departamento = datos.plantillaDisponible ? departamentoElegido : null;
  const departamentos = useMemo(() => departamentosDe(datos.colaboradores), [datos.colaboradores]);
  // Sin plantilla no existe SIN REGISTRO (SPEC 02); sin Buk no existe VACACIONES (SPEC 05).
  const filtros = FILTROS.filter(
    (f) =>
      (f.id !== "sinRegistro" || datos.plantillaDisponible) && (f.id !== "vacaciones" || datos.incidenciasDisponibles),
  );

  const conteos = useMemo(
    () => contar(datos.colaboradores, dia, departamento),
    [datos.colaboradores, dia, departamento],
  );
  const visibles = useMemo(
    () => filtrar(datos.colaboradores, dia, filtro, texto, departamento),
    [datos.colaboradores, dia, filtro, texto, departamento],
  );

  const botonSemana =
    "flex h-10 w-10 items-center justify-center rounded-lg text-xl transition-colors";

  return (
    <div>
      {ocupado && <BarraProgreso />}
      <section className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-4 sm:p-6">
        {/* Navegación de semanas y estado */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href={`?semana=${semanaAnterior(datos.semana)}`}
              onClick={(e) => irASemana(e, semanaAnterior(datos.semana))}
              aria-label="Semana anterior"
              className={`${botonSemana} bg-slate-700/60 text-slate-200 hover:bg-slate-600`}
            >
              ‹
            </Link>
            <span className="rounded-lg bg-green-500 px-4 py-2 text-lg font-medium text-slate-950">
              Semana {numeroSemana(datos.semana)}
            </span>
            {esSemanaActual ? (
              <span
                aria-disabled="true"
                aria-label="Semana siguiente"
                className={`${botonSemana} cursor-not-allowed bg-slate-800 text-slate-600`}
              >
                ›
              </span>
            ) : (
              <Link
                href={`?semana=${semanaSiguiente(datos.semana)}`}
                onClick={(e) => irASemana(e, semanaSiguiente(datos.semana))}
                aria-label="Semana siguiente"
                className={`${botonSemana} bg-slate-700/60 text-slate-200 hover:bg-slate-600`}
              >
                ›
              </Link>
            )}
          </div>

          <div className="flex items-center gap-3 text-sm text-slate-400">
            <span>
              {datos.colaboradores.length} colaboradores
              {/* Quien está en ALTA sin checadas en la semana no se manda al cliente (SPEC 04). */}
              {datos.plantillaDisponible && datos.sinChecadasSemana > 0 &&
                ` · ${datos.sinChecadasSemana} sin checadas en la semana`}
              {" "}· actualizado {horaActualizado(datos.consultadoEn)}
            </span>
            <button
              type="button"
              disabled={actualizando}
              onClick={() => startTransition(() => actualizar())}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-slate-200 transition-colors hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60"
            >
              {actualizando ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        </div>

        {/* Fila de días */}
        <div className="mb-4 grid grid-cols-7 gap-1.5 sm:gap-2">
          {fechas.map((fecha, i) => {
            const futuro = fecha > hoy;
            const activo = i === dia;
            return (
              <button
                key={fecha}
                type="button"
                disabled={futuro}
                onClick={() => setDia(i as DiaSemana)}
                aria-pressed={activo}
                className={`flex h-14 flex-col items-center justify-center rounded-lg text-sm transition-colors ${
                  activo
                    ? "bg-slate-100 text-slate-900"
                    : futuro
                      ? "cursor-not-allowed bg-slate-800/60 text-slate-500"
                      : "bg-slate-700/50 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <span className="font-medium">{NOMBRES_DIAS[i]}</span>
                {!futuro && (
                  <span className={`text-xs ${activo ? "text-slate-600" : "text-slate-400"}`}>
                    {formatoCorto(fecha)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!datos.plantillaDisponible && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-300"
          >
            No se pudo cargar la plantilla. Se muestran solo las checadas, sin departamentos ni SIN REGISTRO.
          </p>
        )}

        {!datos.incidenciasDisponibles && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-300"
          >
            No se pudieron cargar vacaciones y permisos
          </p>
        )}

        {/* Búsqueda y departamento */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 items-center gap-3 rounded-lg border border-slate-600 bg-slate-900/40 px-4 py-3 focus-within:border-slate-400">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar por nombre, RFC o número de empleado"
              className="w-full bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </label>
          {datos.plantillaDisponible && (
            <select
              aria-label="Departamento"
              value={departamento ?? ""}
              onChange={(e) => setDepartamento(e.target.value || null)}
              className="rounded-lg border border-slate-600 bg-slate-900/40 px-4 py-3 text-slate-100 focus:border-slate-400 focus:outline-none sm:w-72"
            >
              <option value="">Todos los departamentos</option>
              {departamentos.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Filtros */}
        <div
          className={`grid grid-cols-1 gap-3 ${COLUMNAS_FILTROS[filtros.length] ?? "sm:grid-cols-3"}`}
        >
          {filtros.map((f) => {
            const activo = filtro === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                aria-pressed={activo}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 transition-colors ${
                  activo
                    ? "border-green-500 bg-green-500/5"
                    : "border-slate-700 bg-slate-800/60 hover:border-slate-500"
                }`}
              >
                <span className="flex items-center gap-2 text-sm tracking-wide text-slate-300">
                  <span className={`h-2 w-2 rounded-full ${f.punto}`} />
                  {f.etiqueta}
                </span>
                <span className="text-xl font-semibold text-slate-100">{conteos[f.id]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tarjetas: mientras el servidor trabaja se atenúan y aparece el aviso de carga. */}
      <div aria-busy={ocupado}>
        {ocupado && <AvisoCarga texto={textoCarga} />}
        <div className={`transition-opacity ${ocupado ? "pointer-events-none opacity-40" : ""}`}>
          {datos.colaboradores.length === 0 ? (
            <EstadoVacio texto="Sin checadas en esta semana" />
          ) : visibles.length === 0 ? (
            <EstadoVacio texto="Ningún colaborador coincide" />
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibles.map((c) => (
                <TarjetaColaborador
                  key={c.id}
                  colaborador={c}
                  diaSeleccionado={dia}
                  plantillaDisponible={datos.plantillaDisponible}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EstadoVacio({ texto }: { texto: string }) {
  return (
    <p className="mt-5 rounded-2xl border border-dashed border-slate-700 p-10 text-center text-slate-400">
      {texto}
    </p>
  );
}
