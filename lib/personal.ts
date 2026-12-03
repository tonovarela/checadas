// Cliente de la plantilla en SQL Server (Lito.dbo.Personal).
// Único módulo que lee DATABASE_*: solo debe importarse desde el servidor.

import sql from "mssql";

export type FilaPersonal = {
  personal: string; // "0279" (ya con trim)
  idBuk: string; // Usuario. Se lee, pero no se usa para cruzar
  nombre: string; // "NOMBRE PATERNO MATERNO"
  departamento: string; // en mayúsculas y con trim: "VENTAS"
  rfc: string; // Registro2, en mayúsculas y con trim (clave de cruce)
  fuente: string | null; // "Aplica HE" | "H Flex" | null ('' se convierte en null)
};

type FilaCruda = {
  personal: string | null;
  id_buk: string | null;
  nombre: string | null;
  departamento: string | null;
  rfc: string | null;
  fuente: string | null;
};

const CONSULTA = `
select Personal personal, Usuario id_buk,
       concat(Nombre, ' ', ApellidoPaterno, ' ', ApellidoMaterno) nombre,
       Departamento departamento, Registro2 rfc, Fuente fuente
from Lito.dbo.Personal where Estatus = 'ALTA'`;

// Un solo pool por proceso. En desarrollo se guarda en globalThis para sobrevivir al HMR.
const globalConPool = globalThis as typeof globalThis & { __poolPersonal?: Promise<sql.ConnectionPool> };

function configuracion(): sql.config {
  const { DATABASE_IP, DATABASE_USER, DATABASE_PASSWORD, DATABASE_NAME } = process.env;
  if (!DATABASE_IP || !DATABASE_USER || !DATABASE_PASSWORD || !DATABASE_NAME) {
    throw new Error("Faltan variables DATABASE_* en el entorno");
  }
  return {
    server: DATABASE_IP,
    user: DATABASE_USER,
    password: DATABASE_PASSWORD,
    database: DATABASE_NAME,
    options: { encrypt: false, trustServerCertificate: true },
    connectionTimeout: 15000,
    requestTimeout: 15000,
    pool: { max: 5, min: 0, idleTimeoutMillis: 30000 },
  };
}

/** Pool compartido con `lib/incidencias.ts`, para que `DATABASE_*` se lea solo aquí. */
export function obtenerPool(): Promise<sql.ConnectionPool> {
  if (!globalConPool.__poolPersonal) {
    const pool = new sql.ConnectionPool(configuracion());
    // Si la conexión falla, se descarta la promesa para reintentar en la siguiente carga.
    globalConPool.__poolPersonal = pool.connect().catch((error: unknown) => {
      globalConPool.__poolPersonal = undefined;
      throw error;
    });
  }
  return globalConPool.__poolPersonal;
}

function limpiar(texto: string | null | undefined): string {
  return (texto ?? "").trim().replace(/\s+/g, " ");
}

/** Plantilla en ALTA, normalizada (trim, mayúsculas en departamento y RFC, '' → null en fuente). */
export async function obtenerPlantilla(): Promise<FilaPersonal[]> {
  const pool = await obtenerPool();
  const { recordset } = await pool.request().query<FilaCruda>(CONSULTA);

  return recordset
    .map((f) => ({
      personal: limpiar(f.personal),
      idBuk: limpiar(f.id_buk),
      nombre: limpiar(f.nombre).toUpperCase(),
      departamento: limpiar(f.departamento).toUpperCase(),
      rfc: limpiar(f.rfc).toUpperCase(),
      fuente: limpiar(f.fuente) || null,
    }))
    .filter((f) => f.rfc !== "");
}
