// Cliente del endpoint `asistencia-empresa` de CtrlIT.
// Único módulo que lee process.env.TOKEN: solo debe importarse desde el servidor.

export type RegistroAsistencia = {
  trab_id: number;
  rut_trabajador: string; // RFC: se muestra y se puede buscar
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string;
  dia_entrada: string; // "02/12/2026"
  entrada_format: string; // "2026/12/02 08:39:00"
  salida_format: string; // "2026/12/02 18:09:00" o "-"
  turno_noche: boolean;
};

export type RespuestaAsistencia = {
  pagination: {
    next: string | null;
    previous: string | null;
    count: number;
    page: number;
    totalPages: number;
  };
  data: RegistroAsistencia[];
};

const PAGE_SIZE = 100;

async function pedirPagina(desde: string, hasta: string, page: number): Promise<RespuestaAsistencia> {
  const base = process.env.CTRLIT_URL;
  const token = process.env.TOKEN;
  if (!base) throw new Error("Falta CTRLIT_URL en el entorno");
  if (!token) throw new Error("Falta TOKEN en el entorno");

  const url = new URL(base);
  url.searchParams.set("desde", desde);
  url.searchParams.set("hasta", hasta);
  url.searchParams.set("page", String(page));
  url.searchParams.set("page_size", String(PAGE_SIZE));

  const res = await fetch(url, {
    headers: { token, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`El API de CtrlIT respondió ${res.status}`);
  }
  return (await res.json()) as RespuestaAsistencia;
}

/**
 * Trae todos los registros entre `desde` y `hasta` (formato dd-MM-yyyy).
 * Pide la página 1 y luego las páginas 2…totalPages en paralelo.
 */
export async function obtenerAsistencia(desde: string, hasta: string): Promise<RegistroAsistencia[]> {
  const primera = await pedirPagina(desde, hasta, 1);
  const total = primera.pagination?.totalPages ?? 1;

  const resto = await Promise.all(
    Array.from({ length: Math.max(0, total - 1) }, (_, i) => pedirPagina(desde, hasta, i + 2)),
  );

  return [primera, ...resto].flatMap((r) => r.data ?? []);
}
