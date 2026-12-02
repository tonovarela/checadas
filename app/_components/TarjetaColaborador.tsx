import type { ReactNode } from "react";
import {
  NOMBRES_DIAS,
  formatoHoras,
  semaforoDia,
  semaforoSemana,
  totalSemana,
  type Colaborador,
  type DiaSemana,
  type Semaforo,
} from "@/lib/checadas";
import GraficaSemana from "./GraficaSemana";

const COLOR_INSIGNIA: Record<Semaforo, string> = {
  verde: "bg-green-500/15 text-green-400",
  ambar: "bg-amber-500/15 text-amber-400",
  rojo: "bg-red-500/15 text-red-400",
};

function Insignia({ color, children }: { color: Semaforo; children: ReactNode }) {
  return (
    <span className={`rounded px-1.5 py-0.5 font-semibold tabular-nums ${COLOR_INSIGNIA[color]}`}>{children}</span>
  );
}

const GUION = <span className="text-slate-600">—</span>;

type Props = {
  colaborador: Colaborador;
  diaSeleccionado: DiaSemana;
};

export default function TarjetaColaborador({ colaborador: c, diaSeleccionado }: Props) {
  const total = totalSemana(c);

  return (
    <article className="flex flex-col rounded-2xl border border-slate-700/60 bg-slate-800/40 p-4">
      <header className="mb-4 flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-600 font-semibold text-slate-100"
        >
          {c.iniciales}
        </div>
        <div className="min-w-0">
          <h2 className="truncate font-semibold tracking-wide text-slate-100" title={c.nombreCompleto}>
            {c.nombreCompleto}
          </h2>
          <p className="truncate text-sm tracking-wide text-slate-400">{c.rfc}</p>
        </div>
      </header>

      <table className="w-full table-fixed border-separate border-spacing-y-0.5 text-sm">
        <colgroup>
          <col className="w-[18%]" />
          <col className="w-[24%]" />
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
            const seleccionado = i === diaSeleccionado;
            const celda = seleccionado ? "border-y border-slate-500 bg-slate-700/40" : "border-y border-transparent";
            return (
              <tr key={nombre}>
                <td className={`${celda} rounded-l-md border-l py-1 pl-2 text-slate-400`}>{nombre}</td>
                <td className={`${celda} py-1 tabular-nums text-slate-200`}>{d ? d.entrada : GUION}</td>
                <td className={`${celda} py-1 tabular-nums text-slate-200`}>
                  {d?.salida ? (
                    <>
                      {d.salida}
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
