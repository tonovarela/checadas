import { Suspense } from "react";
import { connection } from "next/server";
import { obtenerAsistencia } from "@/lib/ctrlit";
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

  // CtrlIT y la plantilla en paralelo. Si falla CtrlIT, el error llega a app/error.tsx;
  // si falla SQL Server, el tablero se degrada a solo checadas.
  const [asistencia, plantilla] = await Promise.allSettled([
    obtenerAsistencia(formatoApi(dias[0]), formatoApi(dias[6])),
    obtenerPlantilla(),
  ]);
  if (asistencia.status === "rejected") throw asistencia.reason;
  if (plantilla.status === "rejected") {
    console.error("No se pudo cargar la plantilla de Personal:", plantilla.reason);
  }
  const filas = plantilla.status === "fulfilled" ? plantilla.value : null;
  // Solo quien checó en la semana; quien está en ALTA sin checadas se cuenta aparte.
  const colaboradores = agruparPorColaborador(asistencia.value, dias[0], filas);

  const datos: DatosSemana = {
    semana,
    lunes: dias[0],
    consultadoEn: new Date().toISOString(),
    plantillaDisponible: filas !== null,
    sinChecadasSemana: contarSinChecadas(filas, colaboradores),
    colaboradores,
  };

  return <Tablero key={semana} datos={datos} hoy={hoyEnMexico()} />;
}
