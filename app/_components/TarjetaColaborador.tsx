"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  NOMBRES_DIAS,
  SIN_DEPARTAMENTO,
  formatoHoras,
  semaforoDia,
  semaforoSemana,
  totalSemana,
  type Colaborador,
  type DiaSemana,
  type Incidencia,
  type Semaforo,
} from "@/lib/checadas";
import { BASE_PATH } from "@/lib/rutas";
import GraficaSemana from "./GraficaSemana";

const COLOR_INSIGNIA: Record<Semaforo, string> = {
  verde: "bg-green-500/15 text-green-400",
  ambar: "bg-amber-500/15 text-amber-400",
  rojo: "bg-red-500/15 text-red-400",
};

function Insignia({ color, children }: { color: Semaforo; children: ReactNode }) {
  return (
    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 font-semibold tabular-nums ${COLOR_INSIGNIA[color]}`}>{children}</span>
  );
}

const GUION = <span className="text-slate-600">—</span>;

const COLOR_INCIDENCIA: Record<Incidencia["clase"], string> = {
  vacaciones: "bg-amber-500/15 text-amber-300",
  permiso: "bg-violet-500/15 text-violet-300",
};

/** Vacación o permiso de Buk (SPEC 05). Truncado con "…"; el detalle completo va en el tooltip. */
function ChipIncidencia({ incidencia }: { incidencia: Incidencia }) {
  return (
    <span
      title={incidencia.detalle}
      aria-label={incidencia.detalle}
      className={`max-w-full truncate rounded px-1.5 text-[10px] leading-4 ${COLOR_INCIDENCIA[incidencia.clase]}`}
    >
      {incidencia.etiqueta}
    </span>
  );
}

function Chips({ incidencias }: { incidencias: Incidencia[] }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-1">
      {incidencias.map((incidencia, i) => (
        <ChipIncidencia key={i} incidencia={incidencia} />
      ))}
    </div>
  );
}

/**
 * Hora mostrada. Si la regla H Flex la ajustó (`real !== null`), lleva junto una etiqueta
 * pequeña con la hora real checada, y el tooltip "Hora real: HH:MM".
 */
function Hora({ hora, real }: { hora: string; real: string | null }) {
  if (real === null) return <>{hora}</>;
  return (
    <span
      title={`Hora real: ${real}`}
      aria-label={`${hora}, ajustada; hora real ${real}`}
      className="inline-flex flex-col items-start whitespace-nowrap @xs:flex-row @xs:items-center @xs:gap-1"
    >
      {hora}
      <span aria-hidden="true" className="rounded bg-sky-500/15 px-1 text-[10px] leading-4 text-sky-300">
        {real}
      </span>
    </span>
  );
}

const CIRCULO = "flex h-12 w-12 shrink-0 items-center justify-center rounded-full";

/** Foto desde /api/foto/{personal}. Sin número de personal o si la imagen falla, muestra las iniciales. */
function Avatar({ personal, iniciales }: { personal: string | null; iniciales: string }) {
  const [fallo, setFallo] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  // Si la imagen falló antes de la hidratación, onError ya no se dispara: se revisa al montar.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFallo(true);
  }, []);

  if (!personal || fallo) {
    return (
      <div aria-hidden="true" className={`${CIRCULO} bg-slate-600 font-semibold text-slate-100`}>
        {iniciales}
      </div>
    );
  }

  return (
    // Sin next/image: el optimizador no aporta nada en un círculo de 48px (ver SPEC 02).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      // basePath no se agrega solo en un <img>: va explícito (SPEC 06).
      src={`${BASE_PATH}/api/foto/${encodeURIComponent(personal)}`}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFallo(true)}
      className={`${CIRCULO} bg-slate-600 object-cover`}
    />
  );
}

type Props = {
  colaborador: Colaborador;
  diaSeleccionado: DiaSemana;
  /** false en modo degradado: el subtítulo vuelve a ser solo el RFC, como en SPEC 01. */
  plantillaDisponible: boolean;
};

export default function TarjetaColaborador({ colaborador: c, diaSeleccionado, plantillaDisponible }: Props) {
  const total = totalSemana(c);
  const subtitulo = !plantillaDisponible
    ? c.rfc
    : c.personal
      ? `${c.departamento ?? SIN_DEPARTAMENTO} · ${c.personal}`
      : `${SIN_DEPARTAMENTO} · ${c.rfc}`;

  return (
    <article className="@container flex flex-col rounded-2xl border border-slate-700/60 bg-slate-800/40 p-4">
      <header className="mb-4 flex items-center gap-3">
        <Avatar key={c.personal ?? c.id} personal={c.personal} iniciales={c.iniciales} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold tracking-wide text-slate-100" title={c.nombreCompleto}>
            {c.nombreCompleto}
          </h2>
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-sm tracking-wide text-slate-400" title={subtitulo}>
              {subtitulo}
            </p>
            {c.fuente && (
              <span className="shrink-0 rounded border border-slate-600 px-1.5 py-px text-[11px] text-slate-300">
                {c.fuente}
              </span>
            )}
          </div>
        </div>
      </header>

      <table className="w-full table-fixed border-separate border-spacing-y-0.5 text-sm">
        <colgroup>
          <col className="w-[16%]" />
          <col className="w-[26%]" />
          <col className="w-[28%]" />
          <col className="w-[30%]" />
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th>Día</th>
            <th>Entrada</th>
            <th>Salida</th>
            <th>Horas</th>
          </tr>
        </thead>
        <tbody>
          {NOMBRES_DIAS.map((nombre, i) => {
            const d = c.dias[i];
            const eventos = c.incidencias[i];
            const seleccionado = i === diaSeleccionado;
            const celda = seleccionado ? "border-y border-slate-500 bg-slate-700/40" : "border-y border-transparent";
            const dia = <td className={`${celda} rounded-l-md border-l py-1 pl-2 text-slate-400`}>{nombre}</td>;

            // Sin checada y con vacaciones o permisos: los chips ocupan Entrada, Salida y Horas.
            if (!d && eventos.length > 0) {
              return (
                <tr key={nombre}>
                  {dia}
                  <td colSpan={3} className={`${celda} rounded-r-md border-r py-1 pr-2`}>
                    <Chips incidencias={eventos} />
                  </td>
                </tr>
              );
            }

            return (
              <Fragment key={nombre}>
                <tr>
                  {dia}
                  <td className={`${celda} py-1 tabular-nums text-slate-200`}>{d ? <Hora hora={d.entrada} real={d.entradaReal} /> : GUION}</td>
                  <td className={`${celda} py-1 tabular-nums text-slate-200`}>
                    {d?.salida ? (
                      <>
                        <Hora hora={d.salida} real={d.salidaReal} />
                        {d.salidaDiaSiguiente && (
                          <sup className="ml-0.5 text-[10px] text-sky-400" title="Salida al día siguiente">
                            +1
                          </sup>
                        )}
                      </>
                    ) : (
                      GUION
                    )}
                  </td>
                  <td className={`${celda} rounded-r-md border-r py-1 pr-2 text-right`}>
                    {d?.minutos != null ? <Insignia color={semaforoDia(d.minutos)}>{formatoHoras(d.minutos)}</Insignia> : GUION}
                  </td>
                </tr>
                {/* Con checada: los chips van en una línea debajo, sin mover las columnas. */}
                {eventos.length > 0 && (
                  <tr>
                    <td />
                    <td colSpan={3} className="pb-1 pr-2">
                      <Chips incidencias={eventos} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <div className="mt-3 flex items-center justify-between border-t border-slate-700 px-2 pt-3 text-sm">
        <span className="tracking-wide text-slate-400">SEMANA</span>
        <Insignia color={semaforoSemana(c)}>{formatoHoras(total)}</Insignia>
      </div>

      <GraficaSemana colaborador={c} />
    </article>
  );
}
