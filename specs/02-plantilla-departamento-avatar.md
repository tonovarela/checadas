# SPEC 02 — Plantilla, departamento y avatar desde SQL Server

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-02
> **Objetivo:** Completar el tablero de SPEC 01 con la plantilla en ALTA de `Lito.dbo.Personal` para agregar el departamento, el selector de departamentos, el contador `SIN REGISTRO`, la etiqueta de fuente y la foto real del colaborador.

## Por qué existe este spec

SPEC 01 dejó fuera el departamento, la foto y `SIN REGISTRO` porque CtrlIT no los entrega. La tabla `Lito.dbo.Personal` de SQL Server sí los tiene. Este spec fija cómo se cruzan las dos fuentes y qué pasa cuando una falla.

Hallazgos verificados contra la BD, CtrlIT y el endpoint de fotos el 2026-12-02 (semana 49):

- **Conexión:** con el paquete `mssql` y `encrypt: false`, `trustServerCertificate: true`, usando `DATABASE_IP`, `DATABASE_USER`, `DATABASE_PASSWORD` y `DATABASE_NAME` de `.env`.
- **Plantilla:** `estatus='ALTA'` devuelve 304 filas. `Personal`, `Usuario` y `Registro2` son únicos y nunca vienen vacíos.
- **`Personal` es `char`:** viene con espacios al final (`'0279      '`). Hay que aplicarle `trim`.
- **Cruce:** `Usuario` (id_buk) **no** coincide con `trab_id` (0 de 269). El RFC (`Registro2` ↔ `rut_trabajador`) coincide en 260 de 269 colaboradores que checaron.
- **Sin checadas:** hay 44 personas en ALTA sin ninguna checada en la semana.
- **Departamentos:** hay 21. Las mayúsculas no son consistentes: `Administracion` (1) y `ADMINISTRACION` (4).
- **`Fuente`:** `Aplica HE` (208), `H Flex` (76), `null` (18) y `''` (2).
- **Consulta original:** `concat(Nombre, ' ', ApellidoPaterno,'', ApellidoMaterno)` junta los apellidos sin espacio. Se corrige a `' '`.
- **Fotos:** `GET https://servicios.litoprocess.com/colaboradores/api/foto/0279` responde `200 image/jpeg`, con o sin los espacios. Con un número que no existe responde `500 text/html`. El upstream manda `Cache-Control: no-cache, private`.

## Alcance

**Entra:**

- **Plantilla:** consultar `Lito.dbo.Personal` (ALTA) en **cada carga** de la página, junto con CtrlIT.
- **Cruce por RFC:** `trim` + mayúsculas de `Registro2` contra `rut_trabajador`.
- **Universo `TODOS`:** todos los registros en ALTA más quien checó en la semana sin cruce en Personal. No se excluye a nadie.
  - El encabezado "`N colaboradores`" usa este total.
- **Nombre mostrado:** el de Personal cuando hay cruce y el de CtrlIT cuando no lo hay.
- **Subtítulo de la tarjeta:** `DEPARTAMENTO · personal` (ej. `VENTAS · 0279`), como en la maqueta.
  - Sin cruce: `SIN DEPARTAMENTO · RFC`.
  - El RFC deja de ser el subtítulo cuando hay cruce, pero se sigue pudiendo buscar.
- **Etiqueta de fuente:** un chip pequeño en la tarjeta con `Aplica HE` o `H Flex`. No aparece si la fuente es `null` o vacía.
- **Búsqueda:** por nombre, RFC o número de personal, sin distinguir mayúsculas ni acentos. El placeholder cambia a "Buscar por nombre, RFC o número de empleado".
- **Selector de departamentos:** un `<select>` con "Todos los departamentos" seguido de los departamentos del universo, ordenados alfabéticamente.
  - Incluye `SIN DEPARTAMENTO` solo si hay alguien sin cruce.
  - Filtra las tarjetas y **recalcula los cuatro contadores**.
  - Es estado del cliente y no va en la URL.
- **Contador `SIN REGISTRO`:** colaboradores del universo sin checada en el día seleccionado.
  - Aplica igual en sábado y domingo.
  - Se cumple `TODOS = COMPLETOS + SIN SALIDA + SIN REGISTRO`.
  - En un día futuro (deshabilitado) no se puede seleccionar, así que no aplica.
- **Tarjetas de SIN REGISTRO en la semana:** quien no tiene checadas en la semana aparece con sus 7 filas en "—" y un total de `0h 00m`.
- **Avatar real:** un `<img>` que apunta a la ruta propia `/api/foto/{personal}`.
  - Si no hay cruce o la imagen falla, se muestra el círculo de iniciales de SPEC 01.
  - No lleva el punto azul de estado.
- **Ruta `app/api/foto/[personal]/route.ts`:** reenvía la imagen del upstream.
  - Si sale bien, responde con el mismo `Content-Type` y `Cache-Control: private, max-age=86400`.
  - Si el upstream no responde 2xx o no manda una imagen, responde `404` con `Cache-Control: no-store`.
  - `personal` debe cumplir `^\d{1,10}$`; si no, responde `400`.
- **Degradación:** si SQL Server falla y CtrlIT responde, el tablero se ve como en SPEC 01. Es decir, sin departamento, sin selector, sin `SIN REGISTRO`, sin fuente y con iniciales. Arriba aparece el aviso "No se pudo cargar la plantilla".
  - Si falla CtrlIT, se mantiene el error de SPEC 01 (`app/error.tsx`).

**Fuera de alcance (para specs futuros):**

- El contador `VACACIONES (SEMANA)`: ni Personal ni CtrlIT informan vacaciones.
- El punto azul de estado sobre el avatar.
- Caché de la plantilla (`use cache`). Se eligió consultar en cada carga.
- La plantilla histórica: una semana pasada usa la plantilla en ALTA de hoy.
- Reglas de exclusión (Dirección, fuente vacía, quien nunca checa).
- Distinguir descansos o fines de semana en `SIN REGISTRO`.
- Usar `fuente` para calcular horas extra o flex. Por ahora solo se muestra.
- Guardar el departamento seleccionado en la URL.

## Modelo de datos

Fila de la plantilla, en un módulo nuevo que solo importa el servidor:

```ts
// lib/personal.ts
type FilaPersonal = {
  personal: string;      // "0279" (ya con trim)
  idBuk: string;         // Usuario. Se lee, pero no se usa para cruzar
  nombre: string;        // "NOMBRE PATERNO MATERNO"
  departamento: string;  // en mayúsculas y con trim: "VENTAS"
  rfc: string;           // Registro2, en mayúsculas y con trim (clave de cruce)
  fuente: string | null; // "Aplica HE" | "H Flex" | null ('' se convierte en null)
};
```

Consulta (parametrizada solo por el estatus fijo, sin entrada del usuario):

```sql
select Personal personal, Usuario id_buk,
       concat(Nombre, ' ', ApellidoPaterno, ' ', ApellidoMaterno) nombre,
       Departamento departamento, Registro2 rfc, Fuente fuente
from Lito.dbo.Personal where Estatus = 'ALTA'
```

Cambios en el modelo normalizado de `lib/checadas.ts`:

```ts
type Colaborador = {
  id: string;                 // CAMBIA: ahora es el RFC normalizado (antes trab_id), y sirve para ambas fuentes
  nombreCompleto: string;
  rfc: string;
  iniciales: string;
  personal: string | null;    // NUEVO: null si no hay cruce
  departamento: string | null; // NUEVO: null si no hay cruce o falló la BD
  fuente: string | null;      // NUEVO
  dias: (Checada | null)[];   // las 7 posiciones son null para quien no checó en la semana
};

type DatosSemana = {
  semana: string;
  lunes: string;
  consultadoEn: string;
  plantillaDisponible: boolean; // NUEVO: false cuando falló SQL Server (modo degradado)
  colaboradores: Colaborador[];
};

type Filtro = "todos" | "completos" | "sinSalida" | "sinRegistro"; // NUEVO: sinRegistro
```

Convenciones:

- **Clave de cruce:** `rfc.trim().toUpperCase()` en las dos fuentes.
- **Departamento:** `trim().toUpperCase()`. La constante `SIN_DEPARTAMENTO = "SIN DEPARTAMENTO"` es solo para mostrar y filtrar; en el modelo se guarda `null`.
- **`sinRegistro`:** `c.dias[dia] === null`.
- **Credenciales:** `DATABASE_*` se leen solo en `lib/personal.ts` y nunca llegan al cliente. No llevan el prefijo `NEXT_PUBLIC_`.
- **Pool de conexión:** uno solo por proceso, guardado en una variable de módulo (`globalThis` en desarrollo para sobrevivir al HMR).

## Plan de implementación

Antes de escribir código, leer en `node_modules/next/dist/docs/01-app/` las guías `01-getting-started/15-route-handlers.md`, `06-fetching-data.md` y `10-error-handling.md`. También revisar si hace falta declarar `mssql` en `serverExternalPackages`. Ojo: en esta versión, "proxy" (`16-proxy.md`) es el antiguo middleware y **no** es lo que se construye aquí.

1. **Dependencia y entorno.**
   - Agregar `mssql` (y `@types/mssql` como devDependency).
   - Completar en `.env.template` los comentarios de `DATABASE_*`: qué es cada uno y que solo los lee `lib/personal.ts`.
   - Si `next build` falla al empaquetar `mssql`, agregar `serverExternalPackages: ["mssql"]` en `next.config.ts`.
2. **Cliente de la plantilla.**
   - Crear `lib/personal.ts` con el pool y `obtenerPlantilla(): Promise<FilaPersonal[]>`, que ejecuta la consulta de arriba y normaliza `trim`, mayúsculas y `''` → `null`.
   - Para probarlo, loguear el número de filas desde `app/page.tsx` (debe dar ≈304).
3. **Modelo y cruce.**
   - En `lib/checadas.ts`, cambiar `Colaborador.id` a RFC y agregar `personal`, `departamento` y `fuente`.
   - Cambiar `agruparPorColaborador(registros, lunes, plantilla | null)`:
     - Agrupa por RFC.
     - Une con la plantilla.
     - Agrega a quien está en ALTA sin checadas, con `dias` en `null`.
     - Toma el nombre de Personal cuando hay cruce.
   - Con `plantilla = null` (modo degradado), el resultado es el mismo que en SPEC 01, salvo el tipo de `id`.
   - Ajustar las `key` de React que usaban `trab_id`.
4. **Página servidor.** En `ContenidoSemana`, pedir `obtenerAsistencia` y `obtenerPlantilla` en paralelo con `Promise.allSettled`.
   - Si falla CtrlIT, se relanza el error, que llega a `app/error.tsx` como hoy.
   - Si falla la plantilla, se registra el error con `console.error` y se pone `plantillaDisponible: false`.
5. **Filtro `SIN REGISTRO` y departamento en la lógica.**
   - Agregar `sinRegistro` a `cumpleFiltro` y a `contar`.
   - Agregar el parámetro `departamento: string | null` a `contar` y `filtrar`. `null` significa todos; `SIN_DEPARTAMENTO` corresponde a `departamento === null`.
   - Extender la búsqueda a `personal`.
6. **UI del tablero.** En `app/_components/Tablero.tsx`:
   - Agregar la cuarta tarjeta de filtro, `SIN REGISTRO`, con un punto gris.
   - Agregar el `<select>` de departamentos a la derecha de la búsqueda, como en la maqueta. Los contadores se conectan al departamento.
   - Cambiar el placeholder.
   - Si `plantillaDisponible` es `false`, ocultar el selector y la tarjeta `SIN REGISTRO`, y mostrar el aviso "No se pudo cargar la plantilla".
7. **Ruta de la foto.** Crear `app/api/foto/[personal]/route.ts` (GET) con la validación, el reenvío y los headers del alcance.
   - Probarlo con `curl -I localhost:3000/api/foto/0279` (200 `image/jpeg`) y con `/api/foto/999999` (404).
8. **Tarjeta.** En `app/_components/TarjetaColaborador.tsx`:
   - Mostrar el avatar con `<img src="/api/foto/{personal}">` y, en `onError`, volver a las iniciales. Sin `personal`, mostrar directamente las iniciales.
   - Mostrar el subtítulo `DEPARTAMENTO · personal`, o `SIN DEPARTAMENTO · RFC` si no hay cruce. En modo degradado, el subtítulo es solo el RFC, como en SPEC 01.
   - Mostrar el chip de `fuente` cuando no sea `null`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] Ninguna respuesta enviada al navegador (HTML, payload RSC ni JS) contiene los valores de `DATABASE_PASSWORD`, `DATABASE_USER` ni `DATABASE_IP`.
- [ ] Con BD y CtrlIT disponibles, `TODOS` = registros en ALTA + RFC que checaron en la semana sin cruce. Para la semana 49 da 304 + 9 = 313 (±, porque la plantilla cambia).
- [ ] El encabezado "`N colaboradores`" muestra el mismo número que `TODOS` con "Todos los departamentos".
- [ ] Para cualquier día seleccionado (pasado u hoy) y cualquier departamento, `COMPLETOS + SIN SALIDA + SIN REGISTRO = TODOS`.
- [ ] El colaborador con personal `0279` muestra `VENTAS · 0279` como subtítulo, su foto real y el chip `H Flex`.
- [ ] Un colaborador que checó sin cruce en Personal muestra `SIN DEPARTAMENTO · <RFC>`, iniciales y ningún chip.
- [ ] Quien está en ALTA sin checadas en la semana aparece con 7 filas en "—", un total de `0h 00m` y cuenta en `SIN REGISTRO` cada día.
- [ ] Elegir `ADMINISTRACION` en el selector muestra 5 personas en `TODOS` (las 4 de `ADMINISTRACION` y la de `Administracion` normalizada). Las tarjetas y los cuatro contadores cambian.
- [ ] Buscar `0279` o `279` encuentra al colaborador con ese número de personal. Buscar por RFC sigue funcionando.
- [ ] `curl -I /api/foto/0279` responde `200`, `image/jpeg` y `Cache-Control: private, max-age=86400`.
- [ ] `curl -I /api/foto/999999` responde `404` con `Cache-Control: no-store`.
- [ ] `curl -I /api/foto/abc` y `/api/foto/..%2Fx` responden `400`.
- [ ] Si `/api/foto/{personal}` falla, la tarjeta muestra las iniciales y no un ícono de imagen rota.
- [ ] Con `DATABASE_PASSWORD` inválido, la página carga las checadas, muestra "No se pudo cargar la plantilla" y oculta el selector y `SIN REGISTRO`. Además, los subtítulos muestran el RFC.
- [ ] Con `TOKEN` inválido, la página sigue mostrando el error con "Reintentar" de SPEC 01.
- [ ] La página no muestra el contador `VACACIONES (SEMANA)` ni el punto azul sobre el avatar.

## Decisiones

- **Sí:** cruzar por RFC. Se verificó que coincide en 260 de 269.
- **No:** cruzar por `id_buk` ↔ `trab_id`, porque no coinciden en ningún caso.
- **Sí:** `TODOS` = ALTA ∪ quien checó. Así cuadra la suma de la maqueta y nadie que checó desaparece.
- **No:** solo ALTA, porque ocultaría a 9 personas que sí checaron.
- **Sí:** `SIN REGISTRO` en este spec, por decisión del usuario. Cambia el significado de `TODOS` respecto de SPEC 01.
- **Sí:** no excluir a nadie de la plantilla. Si aparece ruido (Dirección, gente que no checa), las reglas se agregan en otro spec.
- **Sí:** `SIN REGISTRO` también en sábado y domingo. No hay datos de descansos para distinguirlos.
- **Sí:** consultar Personal en cada carga, por decisión del usuario. **No:** `use cache` por hora o por día.
- **Sí:** el nombre sale de Personal cuando hay cruce, porque es la fuente de la plantilla. Así es consistente con las tarjetas de `SIN REGISTRO`.
- **Sí:** el subtítulo es `DEPARTAMENTO · personal`, como en la maqueta.
- **No:** usar `id_buk` o el RFC como número visible cuando hay cruce.
- **Sí:** mostrar `fuente` como chip, por decisión del usuario. **No:** usarla como filtro ni para calcular horas.
- **Sí:** el selector de departamentos recalcula los cuatro contadores.
- **No:** guardar el departamento en la URL. Se mantiene la regla de SPEC 01: solo la semana va en la URL.
- **Sí:** normalizar el departamento a mayúsculas, porque `Administracion` y `ADMINISTRACION` son el mismo.
- **Sí:** la foto pasa por un route handler propio (`/api/foto/[personal]`), por decisión del usuario. **No:** `<img>` directo al upstream.
- **Sí:** `Cache-Control: private, max-age=86400` en las fotos válidas, porque son unas 300 imágenes que cambian poco. Los fallos llevan `no-store`.
- **Sí:** validar `personal` con `^\d{1,10}$`. El valor se concatena a una URL de un servicio interno.
- **No:** `next/image` para el avatar, porque pasaría por el optimizador sin beneficio en un círculo de 48px.
- **Sí:** degradar a la vista de SPEC 01 si falla SQL Server. **No:** mandar toda la página a error, porque las checadas siguen siendo útiles.
- **Sí:** usar el paquete `mssql` con `encrypt: false` y `trustServerCertificate: true`. Es la configuración que funcionó en la prueba.
- **Sí:** corregir el espacio entre los apellidos de la consulta original.
- **Sí:** `Colaborador.id` pasa a ser el RFC, porque es la única clave común a las dos fuentes.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| SQL Server lento agrega latencia a cada carga (se consulta siempre). | Va en paralelo con CtrlIT. El esqueleto de `<Suspense>` cubre la espera. Si es un problema, la caché se propone en otro spec. |
| Se agota el pool de conexiones o se abren conexiones en cada HMR. | Un solo pool por proceso, guardado en `globalThis` en desarrollo. |
| `mssql`/`tedious` no se empaqueta bien con Turbopack. | Se agrega `serverExternalPackages: ["mssql"]` (paso 1). |
| Se filtran las credenciales de la BD al cliente. | Solo `lib/personal.ts` las lee y no llevan `NEXT_PUBLIC_`. Lo verifica un criterio de aceptación. |
| En semanas pasadas se usa la plantilla de hoy: las bajas recientes salen como "sin cruce" y las altas nuevas como `SIN REGISTRO`. | Queda documentado como fuera de alcance (plantilla histórica). |
| RFC capturado distinto en Personal y en CtrlIT. | Esos colaboradores salen como `SIN DEPARTAMENTO` y siguen visibles. Corregir el dato en el origen lo resuelve. |
| El endpoint de fotos cae o responde lento con ~300 imágenes. | Caché de 1 día en el navegador. Si falla, se muestran las iniciales. |
| SSRF o path traversal a través de `/api/foto/[personal]`. | Validación `^\d{1,10}$` y host fijo en el código. |

## Lo que **no** entra en este spec

- El contador `VACACIONES (SEMANA)`.
- El punto azul de estado sobre el avatar.
- La caché de la plantilla.
- La plantilla histórica por semana.
- Reglas para excluir colaboradores o para distinguir descansos.
- Usar `fuente` en cálculos de horas.
- Guardar el departamento en la URL.

Cada uno de esos puntos, si llega, va en su propio spec.
