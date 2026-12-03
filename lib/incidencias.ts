// Vacaciones y permisos desde la BD Buk (SPEC 05).
// Solo debe importarse desde el servidor: usa el pool de `lib/personal.ts`.

import sql from "mssql";
import { obtenerPool } from "./personal";

export type FilaIncidencia = {
  rfc: string; // Registro2 con trim y mayúsculas (clave de cruce)
  clase: "vacaciones" | "permiso"; // de qué tabla viene
  tipo: string | null; // Ausencias.tipo tal cual; null en vacaciones
  inicio: string; // "2026-11-30" (ISO, sin hora)
  fin: string; // "2026-12-04"
  dias: number | null; // Vacaciones.dias; null en permisos (la consulta no lo trae)
};

type VacacionCruda = {
  id_colaborador: number | null;
  personal: string | null;
  rfc: string | null;
  dias: number | null;
  fecha_inicio: Date | null;
  fecha_fin: Date | null;
};

type AusenciaCruda = {
  id_colaborador: number | null;
  personal: string | null;
  tipo: string | null;
  rfc: string | null;
  fecha_inicio: Date | null;
  fecha_fin: Date | null;
};

// Las consultas del usuario, con el prefijo Buk.dbo. (la conexión apunta a Lito)
// y filtradas por la semana. Sin order by: el orden no se usa.
// Vacaciones: se excluyen las de menos de 1 día (SPEC 08); un `dias` null se conserva.
const CONSULTA_VACACIONES = `
select v.id_colaborador, v.personal, p.Registro2 rfc, v.dias, v.fecha_inicio, v.fecha_fin
from Buk.dbo.Vacaciones v
join Lito.dbo.Personal p on p.personal = v.personal
where v.fecha_inicio <= @domingo and v.fecha_fin >= @lunes
  and (v.dias is null or v.dias >= 1)`;

const CONSULTA_AUSENCIAS = `
select a.id_colaborador, a.personal, a.tipo, p.Registro2 rfc, a.fecha_inicio, a.fecha_fin
from Buk.dbo.Ausencias a
join Lito.dbo.Personal p on p.personal = a.personal
where a.fecha_inicio <= @domingo and a.fecha_fin >= @lunes`;

/** `date` de SQL Server llega como Date a medianoche UTC: se toma la fecha sin convertir de zona. */
function fechaIso(fecha: Date | null): string | null {
  return fecha ? fecha.toISOString().slice(0, 10) : null;
}

/** "2026-11-30" → Date a medianoche UTC, para un parámetro `sql.Date`. */
function fechaParametro(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function claveRfc(rfc: string | null): string {
  return (rfc ?? "").trim().toUpperCase();
}

/**
 * Vacaciones y ausencias que tocan la semana de `lunes` a `domingo` ("yyyy-MM-dd").
 * Las dos consultas corren en paralelo; si cualquiera falla, la promesa se rechaza.
 */
export async function obtenerIncidencias(lunes: string, domingo: string): Promise<FilaIncidencia[]> {
  const pool = await obtenerPool();
  const consultar = <T,>(consulta: string) =>
    pool
      .request()
      .input("lunes", sql.Date, fechaParametro(lunes))
      .input("domingo", sql.Date, fechaParametro(domingo))
      .query<T>(consulta);

  const [vacaciones, ausencias] = await Promise.all([
    consultar<VacacionCruda>(CONSULTA_VACACIONES),
    consultar<AusenciaCruda>(CONSULTA_AUSENCIAS),
  ]);

  const filas: FilaIncidencia[] = [];
  for (const v of vacaciones.recordset) {
    const inicio = fechaIso(v.fecha_inicio);
    const fin = fechaIso(v.fecha_fin) ?? inicio;
    const rfc = claveRfc(v.rfc);
    if (!rfc || !inicio || !fin) continue;
    filas.push({ rfc, clase: "vacaciones", tipo: null, inicio, fin, dias: v.dias ?? null });
  }
  for (const a of ausencias.recordset) {
    const inicio = fechaIso(a.fecha_inicio);
    const fin = fechaIso(a.fecha_fin) ?? inicio;
    const rfc = claveRfc(a.rfc);
    if (!rfc || !inicio || !fin) continue;
    filas.push({ rfc, clase: "permiso", tipo: a.tipo, inicio, fin, dias: null });
  }
  return filas;
}
