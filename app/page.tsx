import { Suspense } from "react";
import { connection } from "next/server";
import { obtenerAsistencia } from "@/lib/ctrlit";
import { agruparPorColaborador, type DatosSemana } from "@/lib/checadas";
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

  const registros = await obtenerAsistencia(formatoApi(dias[0]), formatoApi(dias[6]));

  const datos: DatosSemana = {
    semana,
    lunes: dias[0],
    consultadoEn: new Date().toISOString(),
    colaboradores: agruparPorColaborador(registros, dias[0]),
  };

  return <Tablero key={semana} datos={datos} hoy={hoyEnMexico()} />;
}
