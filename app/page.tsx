import { Suspense } from "react";
import { connection } from "next/server";
import { obtenerAsistencia } from "@/lib/ctrlit";
import { obtenerIncidencias } from "@/lib/incidencias";
import { obtenerPlantilla } from "@/lib/personal";
import { agruparPorColaborador, contarSinChecadas, type DatosSemana } from "@/lib/checadas";
import { diasDeSemana, formatoApi, hoyEnMexico, parseSemana } from "@/lib/semana";
import Tablero from "./_components/Tablero";
import Esqueleto from "./_components/Esqueleto";

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-[1800px] flex-1 p-3 sm:p-5">
      <Suspense fallback={<Esqueleto />}>
        <ContenidoSemana searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContenidoSemana({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { semana: valor } = await searchParams;
  // "Hoy" y la hora de consulta dependen del momento de la petición: no se prerenderizan.
  await connection();
  const semana = parseSemana(valor);
  const dias = diasDeSemana(semana);

  // CtrlIT, la plantilla y Buk en paralelo. Si falla CtrlIT, el error llega a app/error.tsx;
  // si falla la plantilla o Buk, el tablero se degrada sin esa parte.
  const [asistencia, plantilla, incidencias] = await Promise.allSettled([
    obtenerAsistencia(formatoApi(dias[0]), formatoApi(dias[6])),
    obtenerPlantilla(),
    obtenerIncidencias(dias[0], dias[6]),
  ]);
  if (asistencia.status === "rejected") throw asistencia.reason;
  if (plantilla.status === "rejected") {
    console.error("No se pudo cargar la plantilla de Personal:", plantilla.reason);
  }
  if (incidencias.status === "rejected") {
    console.error("No se pudieron cargar vacaciones y permisos de Buk:", incidencias.reason);
  }
  const filas = plantilla.status === "fulfilled" ? plantilla.value : null;
  const eventos = incidencias.status === "fulfilled" ? incidencias.value : null;
  // Quien checó en la semana ∪ quien está en ALTA con vacaciones o permisos;
  // el resto de la plantilla se cuenta aparte.
  const colaboradores = agruparPorColaborador(asistencia.value, dias[0], filas, eventos);

  const datos: DatosSemana = {
    semana,
    lunes: dias[0],
    consultadoEn: new Date().toISOString(),
    plantillaDisponible: filas !== null,
    incidenciasDisponibles: eventos !== null,
    sinChecadasSemana: contarSinChecadas(filas, colaboradores),
    colaboradores,
  };

  return <Tablero key={semana} datos={datos} hoy={hoyEnMexico()} />;
}
