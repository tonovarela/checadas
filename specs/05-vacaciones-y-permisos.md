# SPEC 05 — Vacaciones y permisos en el despliegue semanal

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 02, SPEC 04
> **Fecha:** 2026-12-03
> **Objetivo:** Marcar en cada día de la tarjeta las vacaciones y los permisos registrados en Buk, y agregar el contador `VACACIONES (SEMANA)` de la maqueta.

## Por qué existe este spec

SPEC 01 y SPEC 02 dejaron fuera `VACACIONES (SEMANA)` porque ni CtrlIT ni Personal informan vacaciones. La BD `Buk` del mismo servidor sí las tiene (`dbo.Vacaciones`), junto con los permisos y las ausencias (`dbo.Ausencias`). Este spec las cruza con el tablero por RFC y ajusta la regla de SPEC 04 para que no se oculte a quien estuvo de vacaciones toda la semana.

Hallazgos verificados contra la BD y el tablero el 2026-12-03:

- **Ubicación:** las tablas viven en la BD `Buk`, no en `Lito` (`DATABASE_NAME`). Con el mismo usuario y servidor se consultan como `Buk.dbo.Vacaciones` y `Buk.dbo.Ausencias`. Las consultas tal cual (`dbo.Vacaciones`) fallan con `Invalid object name`.
- **Tipos de columna:** `fecha_inicio` y `fecha_fin` son `date` en las dos tablas. `mssql` las entrega como `Date` a medianoche UTC (`2026-12-04T00:00:00.000Z`). `dias` es `float`, y `personal` es `varchar`.
- **Cruce:** el `join` con `Lito.dbo.Personal` por `personal` no pierde filas (0 vacaciones sin cruce) y `personal` no se repite en Personal. El `join` no filtra por `Estatus`, así que también trae a gente en BAJA.
- **Vacaciones:** son 1,801 filas (de 2026-05-05 a 2027-01-04) y todas tienen `fecha_autorizacion`.
  - Hay 2 pares de solicitudes que se traslapan.
  - Hay 569 vacaciones de un solo día en domingo, muchas con días fraccionarios (`0.2`, `0.5`), sin `fecha_solicitud` y con `id_autorizo = 0`.
  - `dias` no siempre coincide con el rango de fechas (858 filas tienen menos días que el rango).
- **Ausencias:** son 1,416 filas (de 2026-03-27 a 2026-12-02) en 28 tipos.
  - Los más comunes son `permiso_por_hora_con_goce` (379), `actividad_laborallito` (264) e `inasistencia` (154).
  - Hay rangos largos: `Riesgo de trabajo` (hasta 96 días), `Enfermedad en general` (29) y `Maternidad` (84).
  - Puede haber varias ausencias el mismo día, y hay 1 caso de vacación y ausencia el mismo día.
- **Semana 48:** 63 personas con vacaciones (60 en el tablero) y 51 con ausencias (51 en el tablero).
- **Semana 49:** 26 personas con vacaciones (20 en el tablero y 6 ocultas por SPEC 04) y 11 con ausencias (11 en el tablero). Todas están en ALTA.

## Alcance

**Entra:**

- **Consultas:** las dos consultas del usuario, con las mismas columnas, en cada carga de la página.
  - Se les agrega el prefijo `Buk.dbo.` y un filtro por la semana consultada, y se quita el `order by`.
  - Corren en paralelo con CtrlIT y Personal.
- **Cruce:** RFC (`trim` + mayúsculas de `Registro2`) contra `Colaborador.id`, la misma clave de SPEC 02.
- **Días marcados:** cada evento marca todos los días de la semana entre `fecha_inicio` y `fecha_fin`, ambos incluidos y recortados a la semana. Se incluyen sábado y domingo si caen en el rango.
- **Chip en la fila del día:**
  - **Vacaciones:** el chip dice `Vacaciones`, en color ámbar.
  - **Permiso o ausencia:** el chip muestra el `tipo` legible (`_` → espacio y primera letra en mayúscula; ej. `permiso_por_hora_con_goce` → `Permiso por hora con goce`), en color violeta.
  - **Sin checada ese día:** el chip (o los chips) ocupa el lugar de las columnas Entrada, Salida y Horas, en lugar de los "—".
  - **Con checada ese día:** la fila se ve igual que hoy y los chips van en una línea pequeña debajo de esa fila, sin mover las columnas.
  - **Varios eventos el mismo día:** se muestran todos, primero vacaciones y después permisos en el orden de la consulta. Un chip largo se trunca con `…`.
  - **Tooltip (`title` + `aria-label`):** para vacaciones, `Vacaciones del 30/11 al 04/12 (5 días)`. Para permisos, `Permiso por hora con goce · 02/12`, o `del dd/MM al dd/MM` si abarca varios días.
- **Todos los tipos de `Ausencias`:** no se filtra por tipo ni por clasificación. Las omisiones y los olvidos también se ven.
- **Todas las vacaciones:** no se filtran las de domingo con `id_autorizo = 0` ni las fraccionarias. *(Reemplazado por SPEC 08: se excluyen las vacaciones con `dias < 1`.)*
- **Contador y filtro `VACACIONES (SEMANA)`:** una quinta tarjeta de filtro con punto ámbar, como en la maqueta.
  - Cuenta a los colaboradores del departamento seleccionado que tienen al menos un día de vacaciones en la semana.
  - No depende del día seleccionado.
  - Al seleccionarla, muestra solo esas tarjetas.
  - No forma parte de la invariante `TODOS = COMPLETOS + SIN SALIDA + SIN REGISTRO`, que se mantiene.
- **`SIN REGISTRO`:** un día con vacaciones o permiso y sin checada sigue contando en `SIN REGISTRO`. El chip de la tarjeta explica el motivo.
- **Cambio a la regla de SPEC 04:** el universo pasa a ser quien checó en la semana **∪** quien está en ALTA y tiene vacaciones o algún permiso en la semana.
  - Quien entra solo por un evento aparece con sus días sin checada en "—", con los chips correspondientes y un total de `0h 00m`.
  - Toma nombre, departamento, personal y fuente de Personal, como en SPEC 02.
  - El aviso "`N sin checadas en la semana`" ya no los cuenta (N = ALTA sin checadas y sin eventos).
- **Eventos sin cruce:** se ignoran los eventos de un RFC que no está en el universo, por ejemplo de alguien en BAJA sin checadas, porque no hay datos de Personal en ALTA para mostrarlo.
- **Degradación:** si falla cualquiera de las dos consultas de Buk, el tablero se ve sin chips y sin `VACACIONES (SEMANA)`, con el universo de SPEC 04 y el aviso "No se pudieron cargar vacaciones y permisos".
  - Si falla Personal pero Buk responde, los chips se cruzan con quien checó y el contador se muestra. No se agrega a nadie sin checadas, porque no hay plantilla.
  - Si falla CtrlIT, se mantiene el error de SPEC 01.

**Fuera de alcance (para specs futuros):**

- Mostrar `hora_inicio`, `hora_fin`, `clasificacion`, `justificacion` o `goce_sueldo` de las ausencias (se usa la consulta tal cual).
- Un contador o filtro de permisos.
- Excluir las vacaciones automáticas (domingo, `id_autorizo = 0`) o las fraccionarias.
- Mostrar `dias` fraccionarios como medio día o con otra marca en la fila.
- Descontar las vacaciones o los permisos de `SIN REGISTRO`, de la meta diaria, del semáforo o del total semanal.
- Traducir los tipos a etiquetas a mano (un catálogo de nombres).
- Mostrar a gente en BAJA con eventos.
- Caché de las consultas de Buk.
- Distinguir días hábiles de fines de semana dentro de un rango de vacaciones.

## Modelo de datos

Fila normalizada de Buk, en un módulo nuevo que solo importa el servidor:

```ts
// lib/incidencias.ts
export type FilaIncidencia = {
  rfc: string;                        // Registro2 con trim y mayúsculas (clave de cruce)
  clase: "vacaciones" | "permiso";    // de qué tabla viene
  tipo: string | null;                // Ausencias.tipo tal cual; null en vacaciones
  inicio: string;                     // "2026-11-30" (ISO, sin hora)
  fin: string;                        // "2026-12-04"
  dias: number | null;                // Vacaciones.dias; null en permisos (la consulta no lo trae)
};
```

Consultas (parametrizadas con `@lunes` y `@domingo` de tipo `sql.Date`, sin entrada libre del usuario):

```sql
select v.id_colaborador, v.personal, p.Registro2 rfc, v.dias, v.fecha_inicio, v.fecha_fin
from Buk.dbo.Vacaciones v
join Lito.dbo.Personal p on p.personal = v.personal
where v.fecha_inicio <= @domingo and v.fecha_fin >= @lunes

select a.id_colaborador, a.personal, a.tipo, p.Registro2 rfc, a.fecha_inicio, a.fecha_fin
from Buk.dbo.Ausencias a
join Lito.dbo.Personal p on p.personal = a.personal
where a.fecha_inicio <= @domingo and a.fecha_fin >= @lunes
```

Cambios en `lib/checadas.ts`:

```ts
export type Incidencia = {
  clase: "vacaciones" | "permiso";
  etiqueta: string;  // "Vacaciones" | "Permiso por hora con goce"
  detalle: string;   // tooltip: "Vacaciones del 30/11 al 04/12 (5 días)"
};

type Colaborador = {
  // …campos actuales sin cambios…
  incidencias: Incidencia[][]; // NUEVO: siempre 7 posiciones (lunes a domingo); [] si no hay eventos ese día
};

type DatosSemana = {
  // …campos actuales sin cambios…
  incidenciasDisponibles: boolean; // NUEVO: false cuando falló alguna consulta de Buk (modo degradado)
};

type Filtro = "todos" | "completos" | "sinSalida" | "sinRegistro" | "vacaciones"; // NUEVO: vacaciones
```

Convenciones:

- **Fechas:** `fecha.toISOString().slice(0, 10)`. El `Date` llega a medianoche UTC y así no se recorre un día por la zona horaria.
- **Etiqueta de un permiso:** `tipo.trim().replace(/_/g, " ")`, con la primera letra en mayúscula y el resto sin cambios. Con un `tipo` vacío o `null`, la etiqueta es `Permiso`.
- **`dias` en el tooltip:** con hasta un decimal y sin ceros sobrantes (`5 días`, `0.5 días`, `1 día`).
- **Invariante (reemplaza la de SPEC 04):** para todo `c` en `colaboradores`, `c.dias.some((d) => d !== null) || c.incidencias.some((i) => i.length > 0)`.
- **`vacaciones` en filtros:** `c.incidencias.some((dia) => dia.some((i) => i.clase === "vacaciones"))`.
- **Credenciales:** `lib/incidencias.ts` reutiliza el pool de `lib/personal.ts` (se exporta `obtenerPool`). `DATABASE_*` se sigue leyendo en un solo lugar.

## Plan de implementación

1. **Cliente de Buk.**
   - Exportar `obtenerPool` desde `lib/personal.ts`.
   - Crear `lib/incidencias.ts` con `obtenerIncidencias(lunes: string, domingo: string): Promise<FilaIncidencia[]>`. Ejecuta las dos consultas en paralelo y normaliza RFC, fechas y `dias`. Si cualquiera de las dos falla, la promesa se rechaza.
   - Para probarlo, loguear el total desde `app/page.tsx`: en la semana 49 debe haber filas de 26 RFC distintos en vacaciones y de 11 en permisos.
2. **Modelo y cruce.** En `lib/checadas.ts`:
   - Agregar `Incidencia`, `Colaborador.incidencias`, `DatosSemana.incidenciasDisponibles` y el filtro `vacaciones`.
   - Cambiar `agruparPorColaborador(registros, lunes, plantilla, incidencias: FilaIncidencia[] | null)`:
     - Expande cada evento a los días de la semana.
     - Construye `etiqueta` y `detalle`.
     - Agrega a quien está en ALTA con eventos y sin checadas, recuperando `inicialesDeNombreCompleto` (la versión eliminada en SPEC 04).
   - Con `incidencias = null`, el resultado es el de SPEC 04, con `incidencias` en 7 arreglos vacíos.
   - `contarSinChecadas` no cambia, porque ya cuenta la plantilla sin colaborador.
3. **Página servidor.** En `ContenidoSemana`, agregar `obtenerIncidencias(dias[0], dias[6])` al `Promise.allSettled`.
   - Si falla, se registra con `console.error` y se pone `incidenciasDisponibles: false`.
4. **Filtro y conteo.** En `lib/checadas.ts`:
   - Agregar `vacaciones` a `cumpleFiltro` y a `contar`. En `vacaciones`, el resultado no depende del día.
   - En `app/_components/Tablero.tsx`:
     - Agregar la tarjeta `VACACIONES (SEMANA)` con punto ámbar (`bg-amber-400`). Con cinco filtros, la rejilla pasa a `lg:grid-cols-5`.
     - Ocultar la tarjeta y mostrar el aviso "No se pudieron cargar vacaciones y permisos" cuando `incidenciasDisponibles` es `false`.
5. **Chips en la tarjeta.** En `app/_components/TarjetaColaborador.tsx`:
   - Agregar un componente `ChipIncidencia`: ámbar para vacaciones y violeta para permisos, `text-[10px]`, truncado, con `title` y `aria-label` iguales a `detalle`.
   - Sin checada en el día, la fila muestra los chips en lugar de los tres "—", usando `colSpan` sobre Entrada, Salida y Horas.
   - Con checada, agregar una fila secundaria debajo con los chips.
   - Verificar el ancho con 4 columnas a 1280px.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] Ninguna respuesta enviada al navegador contiene los valores de `DATABASE_*` (se mantiene el criterio de SPEC 02).
- [ ] En la semana 49, `VACACIONES (SEMANA)` con "Todos los departamentos" muestra el número de RFC distintos con vacaciones en la semana que están en el universo (≈26; ± porque los datos cambian).
- [ ] En la semana 49, las ≈6 personas en ALTA con vacaciones y sin checadas aparecen en el tablero. Sus días sin checada muestran el chip `Vacaciones`, el total es `0h 00m` y "`N colaboradores`" las incluye.
- [ ] El colaborador `0279` muestra el chip `Vacaciones` en la fila del viernes 04/12, con el tooltip `Vacaciones del 04/12 al 04/12 (1 día)`.
- [ ] El colaborador `0620` muestra, en la fila del miércoles 02/12, el chip `Permiso por hora con goce`. Como checó ese día, el chip va en una línea debajo de sus horas.
- [ ] Una vacación de varios días (ej. `1565`, del 30/11 al 04/12) muestra el chip de lunes a viernes, y el tooltip dice `(5 días)`.
- [ ] Un evento que empieza en una semana anterior marca solo los días que caen en la semana consultada.
- [ ] En la semana 48, las vacaciones fraccionarias del domingo 29/11 se ven como chips `Vacaciones` en la fila del domingo (no se filtran). *(Reemplazado por SPEC 08.)*
- [ ] Para cualquier día y departamento, se sigue cumpliendo `COMPLETOS + SIN SALIDA + SIN REGISTRO = TODOS`. Un día de vacaciones sin checada cuenta en `SIN REGISTRO`.
- [ ] Al seleccionar `VACACIONES (SEMANA)` se ven solo las tarjetas con al menos un chip `Vacaciones`, y el número no cambia al cambiar de día.
- [ ] Elegir un departamento recalcula `VACACIONES (SEMANA)`.
- [ ] El aviso "`N sin checadas en la semana`" no cuenta a quien entró al universo solo por un evento.
- [ ] Si se rompe una de las consultas de Buk (ej. cambiar temporalmente el nombre de la tabla), la página carga con las checadas y la plantilla, sin chips ni `VACACIONES (SEMANA)`, con el aviso "No se pudieron cargar vacaciones y permisos". En ese caso el universo es el de SPEC 04.
- [ ] Con `TOKEN` inválido, la página sigue mostrando el error con "Reintentar" de SPEC 01.
- [ ] Las tarjetas con chips no rompen las columnas de la tabla a 1280px con 4 columnas.

## Decisiones

- **Sí:** usar las consultas del usuario con las mismas columnas. **No:** agregar `hora_inicio`, `hora_fin` ni `clasificacion`, por decisión del usuario.
- **Sí:** agregar `Buk.dbo.` a las tablas, porque la conexión apunta a `Lito` y sin el prefijo la consulta falla.
- **Sí:** filtrar por la semana en SQL (`fecha_inicio <= domingo and fecha_fin >= lunes`) y quitar el `order by`. Las columnas no cambian, se trae menos data por carga y el orden no se usa.
- **Sí:** chip en la fila del día, por decisión del usuario. **No:** solo un punto de color ni un resumen al pie.
- **Sí:** con checada, el chip va en una línea debajo de la fila. **No:** meterlo entre las columnas, porque en tarjetas angostas (4 columnas a 1280px) partiría las horas.
- **Sí:** el contador `VACACIONES (SEMANA)` como en la maqueta, por decisión del usuario. **No:** un contador de permisos.
- **Sí:** `VACACIONES (SEMANA)` no depende del día y queda fuera de la invariante de los cuatro contadores.
- **Sí:** un día de vacaciones o permiso sin checada sigue en `SIN REGISTRO`, por decisión del usuario. Así se mantiene la invariante, como en la maqueta (80 = 1 + 70 + 9, con 7 de vacaciones aparte).
- **Sí:** mostrar a quien tiene eventos y no checó en la semana, por decisión del usuario. Ajusta la regla de SPEC 04; sin esto, el contador no incluiría a quien tomó la semana completa.
- **Sí:** mostrar todos los tipos de `Ausencias`, por decisión del usuario, incluidas las omisiones y los olvidos que justifican checadas.
- **Sí:** mostrar todas las vacaciones, incluidas las de domingo con `id_autorizo = 0` y las fraccionarias, por decisión del usuario. *(Reemplazado por SPEC 08: se excluyen las vacaciones con `dias < 1`.)*
- **Sí:** cruzar por RFC con `Colaborador.id`, la clave de SPEC 02, aunque la consulta también trae `personal`. Así también se cruza con quien checó sin estar en ALTA.
- **No:** mostrar eventos de gente en BAJA sin checadas, porque no hay nombre ni departamento en la plantilla en ALTA.
- **Sí:** degradar con aviso si falla Buk, por decisión del usuario. **No:** mandar toda la página a error.
- **Sí:** tratar las dos consultas de Buk como una sola fuente. Si una falla, no se muestra ninguna, para no dar una vista a medias (vacaciones sin permisos o al revés).
- **Sí:** reutilizar el pool de `lib/personal.ts`. **No:** abrir un segundo pool ni agregar variables de entorno para `Buk`.
- **Sí:** etiqueta del tipo generada con una regla (`_` → espacio). **No:** un catálogo de nombres por ahora.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Las vacaciones automáticas del domingo llenan de chips la fila del domingo. | Fue una decisión del usuario. Si resulta ruido, se filtra con `id_autorizo = 0` o `dias < 1` en otro spec. Resuelto en SPEC 08 (`dias < 1`). |
| Un rango largo (incapacidad de 96 días, vacaciones que cruzan un fin de semana) marca sábado y domingo. | Queda documentado. Distinguir días hábiles está fuera de alcance. |
| La fecha se recorre un día por la zona horaria al convertir `date`. | Se usa `toISOString().slice(0, 10)` sobre el `Date` UTC, y un criterio lo verifica con `0279` el 04/12. |
| Etiquetas largas o poco claras (`Actividad laborallito`, `Permiso por hora con goce canjeable`). | Truncado con `…` y texto completo en el tooltip. El catálogo queda fuera de alcance. |
| Más latencia por las dos consultas extra en cada carga. | Van en paralelo con CtrlIT y Personal, filtradas por semana (decenas de filas). El esqueleto de `<Suspense>` cubre la espera. |
| El usuario de la BD pierde permiso sobre `Buk`. | El modo degradado con aviso mantiene el tablero útil. |
| Un RFC en Personal mal capturado hace que no se crucen los eventos de un colaborador que checó (sale como `SIN DEPARTAMENTO`). | Es el mismo riesgo de cruce de SPEC 02 y se corrige en el origen. |

## Lo que **no** entra en este spec

- Horas, clasificación, justificación o goce de sueldo de las ausencias.
- Un contador o filtro de permisos.
- Filtrar las vacaciones automáticas o fraccionarias.
- Medio día u otra marca para los días fraccionarios.
- Descontar los eventos de `SIN REGISTRO`, de la meta, del semáforo o del total.
- Un catálogo de nombres de tipos.
- Gente en BAJA con eventos.
- Caché de Buk.
- Días hábiles dentro de los rangos.

Cada uno de esos puntos, si llega, va en su propio spec.
