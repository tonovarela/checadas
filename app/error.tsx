"use client";

import { useEffect } from "react";

export default function ErrorPagina({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-red-500/30 bg-slate-800/60 p-8 text-center">
        <h1 className="mb-2 text-lg font-semibold text-slate-100">No se pudieron cargar las checadas</h1>
        <p className="mb-6 text-sm text-slate-400">
          Hubo un problema al consultar el API de asistencia. Intenta de nuevo en unos momentos.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-green-500 px-5 py-2 font-medium text-slate-950 transition-colors hover:bg-green-400"
        >
          Reintentar
        </button>
      </div>
    </main>
  );
}
