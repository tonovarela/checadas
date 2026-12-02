# SPEC 01 — Tablero semanal de checadas

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-12-02
> **Objetivo:** Mostrar, según la maqueta `references/Maqueta.png`, las checadas de entrada y salida de cada colaborador por semana, con los datos del endpoint `asistencia-empresa` de CtrlIT.

## Por qué existe este spec

La maqueta supone datos que el endpoint no entrega: plantilla completa, vacaciones, departamentos y fotos. Este spec fija qué partes de la maqueta se pueden construir con los datos reales y cuáles se dejan fuera.

Hallazgos verificados contra el API el 2026-12-02:

- **Autenticación:** el header que funciona es `token: <TOKEN>`. Con `Authorization: Bearer` y `Authorization: Token` el API responde 403.
- **Registros:** hay un registro por colaborador por día. Solo aparece quien checó entrada. `salida` puede venir `null`.
- **Paginado:** la respuesta viene paginada (`pagination.next`, `count`, `totalPages`). Del 30/11 al 02/12 hubo 669 registros, en 5 páginas de 100.
- **Horas:** `entrada_format` y `salida_format` traen la hora de pared, que coincide con `turno`. Los campos ISO `entrada`/`salida` (`...Z`) vienen desfasados y no se usan.
- **Turnos nocturnos:** existen (`turno_noche: true`, ej. `18:00-06:00`) y su salida cae en la fecha siguiente.

## Alcance

**Entra:**

- Página principal `/` con el tablero de checadas, en tema oscuro como la maqueta.
- Navegación libre entre semanas ISO (lunes a domingo). La semana vive en la URL como `?semana=2026-W49`.
- Botones "‹" y "›" junto a la etiqueta "Semana NN" para cambiar de semana. No se puede avanzar más allá de la semana actual.
- Una fila de 7 días (Lun…Dom) con su fecha `dd/mm`. Los días futuros se ven deshabilitados y sin fecha.
- Por defecto se selecciona hoy si se ve la semana actual, o el lunes si es otra semana.
- Búsqueda en vivo por nombre completo o por RFC (`rut_trabajador`), sin distinguir mayúsculas ni acentos.
- Tres filtros con contador, calculados sobre el **día seleccionado**:
  - `TODOS`: colaboradores con al menos una checada en la semana.
  - `COMPLETOS`: tienen entrada y salida en el día seleccionado.
  - `SIN SALIDA`: tienen entrada sin salida en el día seleccionado.
- El encabezado dice "`N colaboradores · actualizado HH:MM a.m./p.m.`". N es el total de `TODOS` y la hora es la de la última consulta al API.
- Un botón "Actualizar" que vuelve a pedir los datos al servidor.
- Una tarjeta por colaborador, ordenadas alfabéticamente por nombre completo. Cada tarjeta incluye:
  - Un círculo con las iniciales, que reserva el lugar del avatar.
  - El nombre completo en mayúsculas, truncado con "…".
  - El RFC como subtítulo.
  - 7 filas (Lun…Dom) con entrada, salida y horas trabajadas. La fila del día seleccionado va resaltada.
  - Un total semanal.
  - Una gráfica de barras L…D con una línea punteada de referencia en 9.5h.
- **Turnos nocturnos:** la salida se muestra en la fila del día de entrada, con el indicador `+1`. Las horas cuentan para ese día.
- **Semáforo de horas:**
  - Por día: ≥ 9.5h en verde y < 9.5h en ámbar.
  - Por semana: verde si el total es ≥ 9.5h × los días con checada; si no, rojo.
- **Estados de la página:**
  - Cargando: un esqueleto dentro de `<Suspense>`.
  - Error del API: un mensaje con botón "Reintentar".
  - Semana sin datos: "Sin checadas en esta semana".
  - Búsqueda o filtro sin resultados: "Ningún colaborador coincide".

**Fuera de alcance (para specs futuros):**

- Selector y datos de departamento/área: la tarjeta tampoco muestra `area`.
- La foto o avatar real del colaborador y el punto azul de estado sobre él.
- Los contadores `SIN REGISTRO` y `VACACIONES (SEMANA)`: el endpoint no trae plantilla ni vacaciones.
- Refresco automático por intervalo.
- Guardar en la URL el día, el filtro o la búsqueda.
- Una meta de horas según el turno de cada colaborador.
- Exportar, imprimir o ver el detalle de un colaborador.
- Autenticación de usuarios del tablero.

## Modelo de datos

Registro crudo del API, con solo los campos que se usan:

```ts
// lib/ctrlit.ts
type RegistroAsistencia = {
  trab_id: number;
  rut_trabajador: string;      // RFC: se muestra y se puede buscar
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string;
  dia_entrada: string;         // "02/12/2026"
  entrada_format: string;      // "2026/12/02 08:39:00"
  salida_format: string;       // "2026/12/02 18:09:00" o "-"
  turno_noche: boolean;
};

type RespuestaAsistencia = {
  pagination: { next: string | null; previous: string | null; count: number; page: number; totalPages: number };
  data: RegistroAsistencia[];
};
```

Modelo normalizado que el servidor pasa al cliente:

```ts
// lib/checadas.ts
type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = lunes

type Checada = {
  entrada: string;            // "08:39"
  salida: string | null;      // "18:09" o null si no hay salida
  salidaDiaSiguiente: boolean; // true → mostrar "+1"
  minutos: number | null;     // minutos trabajados; null si no hay salida
};

type Colaborador = {
  id: number;                 // trab_id
  nombreCompleto: string;     // "NOMBRE APELLIDO_PATERNO APELLIDO_MATERNO"
  rfc: string;
  iniciales: string;          // "CN"
  dias: (Checada | null)[];   // siempre 7 posiciones, de lunes a domingo
};

type DatosSemana = {
  semana: string;             // "2026-W49"
  lunes: string;              // "2026-11-30" (ISO)
  consultadoEn: string;       // ISO del momento de la consulta
  colaboradores: Colaborador[];
};

type Filtro = "todos" | "completos" | "sinSalida";
```

Convenciones:

- **Fechas hacia el API:** `desde` y `hasta` van como `dd-MM-yyyy`, del lunes al domingo de la semana.
- **Cálculo de horas:** los minutos son la resta de `salida_format` menos `entrada_format`, ambos interpretados como hora de pared. Los campos ISO no se usan.
- **Formatos de horas:** se muestran como `10h 03m` y el eje de la gráfica en horas decimales. Las constantes son `META_DIARIA_MIN = 570` (9.5h) y `TOPE_GRAFICA_MIN = 720` (12h, se amplía si algún día lo supera).
- **"Hoy" y la semana actual:** se calculan en la zona `America/Mexico_City`.
- **Total semanal:** es la suma de los `minutos` no nulos. "Días con checada" son los días con `Checada !== null`.
- **Token:** se lee de `process.env.TOKEN` (ya definido en `.env`) y solo en `lib/ctrlit.ts`. Nunca llega al cliente.

## Plan de implementación

Antes de escribir código, leer en `node_modules/next/dist/docs/01-app/` las guías `01-getting-started/06-fetching-data.md`, `08-caching.md` y `03-api-reference/04-functions/refresh.md`, porque el proyecto tiene `cacheComponents: true`.

1. **Utilidades de semana.** Crear `lib/semana.ts` con estas funciones: `semanaActual()`, `parseSemana("2026-W49")` (si el valor no es válido o es futuro, cae a la semana actual), `diasDeSemana(semana)` (7 fechas), `semanaAnterior/Siguiente`, `formatoApi(fecha)` (`dd-MM-yyyy`) y `hoyEnMexico()`. No toca la UI y se puede revisar con un script de prueba.
2. **Cliente del API.** Crear `lib/ctrlit.ts` con `obtenerAsistencia(desde, hasta)`. Pide la primera página con el header `token`, luego las páginas 2…`totalPages` en paralelo, y concatena `data`. Si alguna respuesta no es 2xx, lanza un `Error` con el código. Para probarlo, llamarlo desde la página temporal y loguear el total de registros.
3. **Normalización.** Crear `lib/checadas.ts`:
   - `agruparPorColaborador(registros, lunes)` devuelve `Colaborador[]` ordenado.
   - `contar(colaboradores, dia)` devuelve los conteos de los 3 filtros.
   - `filtrar(colaboradores, dia, filtro, texto)` aplica filtro y búsqueda.
   - También van los helpers de formato de horas y semáforo.
4. **Página servidor.** Reemplazar `app/page.tsx`:
   - Lee `searchParams.semana` y la resuelve con `parseSemana`.
   - Dentro de `<Suspense fallback={<Esqueleto/>}>` renderiza un componente servidor que llama `obtenerAsistencia` y arma `DatosSemana`.
   - Por ahora solo muestra el total de colaboradores.
   - Actualizar `app/layout.tsx`: `lang="es"`, título "Checadas" y fondo oscuro en `globals.css`.
5. **Encabezado del tablero.** Crear `app/_components/Tablero.tsx` (`"use client"`), que recibe `DatosSemana`:
   - Navegación de semanas con `<Link href="?semana=…">` y la semana siguiente deshabilitada en la actual.
   - El texto "N colaboradores · actualizado HH:MM".
   - La fila de 7 días con el día seleccionado por defecto y los días futuros deshabilitados.
6. **Búsqueda y filtros.** Agregar a `Tablero.tsx` el input de búsqueda y las 3 tarjetas de filtro con su contador. El filtro activo va con borde verde. Ambos se conectan a `filtrar`/`contar`.
7. **Tarjeta del colaborador.** Crear `app/_components/TarjetaColaborador.tsx` con:
   - El círculo de iniciales, el nombre truncado y el RFC.
   - 7 filas con entrada, salida (con `+1` cuando aplica) y horas con semáforo. Si no hay dato se muestra "—".
   - La fila del día seleccionado resaltada.
   - El total semanal con semáforo.
   - Grid responsivo: 1 columna en móvil y 4 en ≥ 1280px.
8. **Gráfica semanal.** Crear `app/_components/GraficaSemana.tsx` en SVG puro, sin dependencias nuevas:
   - 7 barras L…D con altura proporcional a `minutos / TOPE_GRAFICA_MIN`.
   - Barras verdes si ≥ meta y ámbar si < meta.
   - La línea punteada en 9.5h con la etiqueta "9.5h".
   - Integrarla en la tarjeta.
9. **Actualizar y errores.**
   - Crear `app/actions.ts` con la Server Action `actualizar()`, que llama a `refresh()` de `next/cache`, y conectarla al botón "Actualizar".
   - Crear `app/error.tsx` (client) con el mensaje de error y el botón "Reintentar" (`reset`).
   - Agregar los estados vacíos "Sin checadas en esta semana" y "Ningún colaborador coincide".

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] Abrir `/` muestra la semana ISO actual. Hoy está seleccionado y los días posteriores están deshabilitados.
- [ ] `/?semana=2026-W48` muestra la semana del 23/11 al 29/11/2026. La etiqueta dice "Semana 48".
- [ ] `/?semana=basura` y `/?semana=2027-W10` muestran la semana actual.
- [ ] Desde la semana actual no se puede avanzar a la siguiente. Desde cualquier otra semana sí se puede avanzar y retroceder.
- [ ] Ninguna respuesta enviada al navegador (HTML ni payload RSC) contiene el valor de `TOKEN`.
- [ ] El número de "colaboradores" del encabezado es igual al número de `trab_id` distintos que devuelve el API para la semana, sumando todas las páginas.
- [ ] Para un colaborador con entrada `08:49` y salida `18:52` el mismo día, la fila muestra `08:49`, `18:52` y `10h 03m`, en verde.
- [ ] Un registro con `salida_format = "-"` muestra la entrada, "—" en salida y "—" en horas. Además cuenta en `SIN SALIDA` cuando ese día está seleccionado.
- [ ] Un registro con entrada `2026/12/01 18:00` y salida `2026/12/02 06:00` aparece en la fila del martes 01/12 como `18:00`, `06:00 +1` y `12h 00m`.
- [ ] Al cambiar el día seleccionado se recalculan los contadores `COMPLETOS` y `SIN SALIDA`. `TODOS` no cambia.
- [ ] Buscar "nuñez" o "NUNEZ" encuentra a "CARLOS ALBERTO NUÑEZ VELAZQUEZ". Buscar parte de su RFC (`NUVC91`) también lo encuentra.
- [ ] El total semanal se pinta en rojo cuando es menor que 9.5h × los días con checada. Ej.: lunes de 10h 03m y martes sin salida dan 2 × 9.5h = 19h > 10h 03m, así que va en rojo.
- [ ] La gráfica de cada tarjeta muestra una barra por día con horas y la línea punteada etiquetada "9.5h".
- [ ] La página no muestra selector de departamento, área, foto ni los contadores `SIN REGISTRO`/`VACACIONES`.
- [ ] Al presionar "Actualizar" cambia la hora de "actualizado HH:MM" sin recargar la página completa.
- [ ] Con un `TOKEN` inválido, la página muestra el mensaje de error con el botón "Reintentar", en lugar de una pantalla en blanco.

## Decisiones

- **Sí:** header `token: <TOKEN>`. Se verificó contra el API; `Authorization` responde 403.
- **Sí:** consultar desde un Server Component con `<Suspense>`. El token se queda en el servidor y `cacheComponents` exige streaming para los datos sin caché.
- **No:** un route handler como proxy con fetch en el cliente. Agrega una capa sin beneficio para este alcance.
- **Sí:** un botón "Actualizar" con Server Action + `refresh()`. **No:** refresco automático por intervalo, porque no se pidió y genera carga en el API.
- **Sí:** recorrer todas las páginas (`page_size=100`, páginas restantes en paralelo). Una semana completa puede pasar de 1,000 registros.
- **Sí:** navegación libre de semanas con `?semana=YYYY-Www` en la URL. **No:** pestañas fijas "actual/anterior" como en la maqueta.
- **Sí:** solo la semana va en la URL; día, filtro y búsqueda son estado del cliente. **No:** todo en la URL.
- **Sí:** usar `*_format` (hora de pared). **No:** usar los ISO `...Z`, que vienen con un desfase que no corresponde a la hora del turno.
- **Sí:** RFC (`rut_trabajador`) como identificador visible y buscable, por decisión del usuario. **No:** `trab_id`, que es interno de CtrlIT.
- **Sí:** omitir también `area` en la tarjeta. La instrucción fue omitir la información de departamento y `area` es el departamento. Si se quiere mostrar el área como texto, se cambia aquí antes de aprobar.
- **Sí:** iniciales en lugar de foto, para reservar el espacio del avatar sin implementarlo.
- **No:** `SIN REGISTRO` y `VACACIONES`. El endpoint solo trae a quien checó y no informa vacaciones.
- **Sí:** filtros sobre el día seleccionado. `TODOS` = quien tiene alguna checada en la semana.
- **Sí:** meta fija de 9.5h por día. **No:** una meta según el turno (otro spec si hace falta).
- **Sí:** turnos nocturnos en la fila del día de entrada, con `+1`.
- **Sí:** zona `America/Mexico_City` para decidir "hoy" y la semana actual, porque el empleador es mexicano (RFC).
- **Sí:** la gráfica en SVG propio. **No:** una librería de gráficas por 7 barras.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Semanas con muchos registros hacen lenta la carga (≈15 páginas). | Páginas 2…N en paralelo; el esqueleto de `<Suspense>` cubre la espera. |
| El API limita la tasa de peticiones en paralelo. | Si aparece un 429, limitar la concurrencia a 3 peticiones (se ajusta en `lib/ctrlit.ts`). |
| Se filtra el `TOKEN` al cliente. | Solo `lib/ctrlit.ts` lee `process.env.TOKEN` y la variable no lleva prefijo `NEXT_PUBLIC_`. Lo verifica un criterio de aceptación. |
| La zona horaria de `*_format` no es la de México. | Las horas mostradas son las del API sin convertir. Solo "hoy" depende de la zona, y es una constante fácil de cambiar. |
| Un colaborador con dos registros el mismo día (no se vio en los datos de muestra). | Se toma la entrada más temprana y la salida más tardía, y se documenta en `agruparPorColaborador`. |

## Lo que **no** entra en este spec

- Selector o información de departamento/área.
- La foto o avatar real y el indicador de estado sobre el avatar.
- Los contadores `SIN REGISTRO` y `VACACIONES (SEMANA)`.
- Refresco automático.
- Una meta de horas por turno.
- Exportar, imprimir o ver el detalle por colaborador.

Cada uno de esos puntos, si llega, va en su propio spec.
