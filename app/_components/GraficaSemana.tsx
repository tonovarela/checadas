import { LETRAS_DIAS, META_DIARIA_MIN, topeGrafica, type Colaborador } from "@/lib/checadas";

// Coordenadas del viewBox
const ANCHO = 300;
const ALTO = 110;
const TOPE_Y = 8; // margen superior
const BASE_Y = 88; // línea base de las barras
const IZQ = 6;
const DER = 262; // deja espacio a la etiqueta "9.5h"
const PASO = (DER - IZQ) / 7;
const ANCHO_BARRA = 18;

export default function GraficaSemana({ colaborador }: { colaborador: Colaborador }) {
  const tope = topeGrafica(colaborador);
  const y = (minutos: number) => BASE_Y - (minutos / tope) * (BASE_Y - TOPE_Y);
  const yMeta = y(META_DIARIA_MIN);

  return (
    <svg
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className="mt-4 w-full"
      role="img"
      aria-label={`Horas por día de ${colaborador.nombreCompleto}`}
    >
      {colaborador.dias.map((d, i) => {
        const x = IZQ + PASO * i + (PASO - ANCHO_BARRA) / 2;
        const minutos = d?.minutos;
        return (
          <g key={i}>
            {minutos != null && minutos > 0 && (
              <rect
                x={x}
                y={y(minutos)}
                width={ANCHO_BARRA}
                height={BASE_Y - y(minutos)}
                rx={2}
                className={minutos >= META_DIARIA_MIN ? "fill-green-500" : "fill-amber-500"}
              >
                <title>{`${(minutos / 60).toFixed(1)}h`}</title>
              </rect>
            )}
            <text
              x={x + ANCHO_BARRA / 2}
              y={ALTO - 4}
              textAnchor="middle"
              className="fill-slate-500 text-[10px]"
            >
              {LETRAS_DIAS[i]}
            </text>
          </g>
        );
      })}

      <line x1={IZQ} x2={DER} y1={BASE_Y} y2={BASE_Y} className="stroke-slate-600" strokeWidth={1} />
      <line
        x1={IZQ}
        x2={DER}
        y1={yMeta}
        y2={yMeta}
        className="stroke-slate-400"
        strokeWidth={1}
        strokeDasharray="4 3"
      />
      <text x={DER + 4} y={yMeta + 3} className="fill-slate-400 text-[10px]">
        9.5h
      </text>
    </svg>
  );
}
