const bloque = "animate-pulse rounded-lg bg-slate-700/40";

export default function Esqueleto() {
  return (
    <div aria-busy="true" aria-label="Cargando checadas">
      <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className={`${bloque} h-10 w-48`} />
          <div className={`${bloque} h-5 w-64`} />
        </div>
        <div className="mb-4 grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={`${bloque} h-14`} />
          ))}
        </div>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className={`${bloque} h-12 flex-1`} />
          <div className={`${bloque} h-12 sm:w-72`} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${bloque} h-14`} />
          ))}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className={`${bloque} h-[460px] rounded-2xl`} />
        ))}
      </div>
    </div>
  );
}
