// Indicadores de carga mientras el servidor reconstruye los datos
// (cambio de semana o "Actualizar"). La carga inicial la cubre <Esqueleto/>.

/** Barra delgada fija arriba de la página, con avance indeterminado. */
export function BarraProgreso() {
  return (
    <div aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-green-500/15">
      <div className="h-full w-1/4 animate-progreso bg-green-400 motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  );
}

/** Aviso flotante que se queda visible al hacer scroll sobre las tarjetas. */
export function AvisoCarga({ texto }: { texto: string }) {
  return (
    <div className="pointer-events-none sticky top-4 z-10 flex h-0 justify-center">
      <div
        role="status"
        className="mt-6 flex h-fit items-center gap-3 rounded-full border border-slate-600 bg-slate-800/95 px-4 py-2 text-sm text-slate-100 shadow-lg shadow-black/40"
      >
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-green-400 motion-reduce:animate-none"
        />
        {texto}
      </div>
    </div>
  );
}
