# SPEC 04 — Ocultar colaboradores sin checadas en la semana

> **Estado:** Aprobado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-12-03
> **Objetivo:** Dejar fuera del tablero, desde el servidor, a quien está en ALTA y no tiene ninguna checada en la semana consultada, y avisar en el encabezado cuántos se omitieron.

## Por qué existe este spec

SPEC 02 decidió que `TODOS` fuera ALTA ∪ quien checó, sin excluir a nadie. Por eso cada semana se dibujan unas 44 tarjetas con las 7 filas en "—" y `0h 00m` que no aportan información. Este spec revierte esa parte de SPEC 02: el universo pasa a ser solo quien checó al menos una vez en la semana. Así se evita mandar y dibujar esas tarjetas.

Datos de referencia de la semana 49 (de SPEC 02): 304 en ALTA, 260 con cruce que checaron, 9 que checaron sin cruce y 44 en ALTA sin checadas.

## Alcance

**Entra:**

- **Criterio:** se omite a quien no tiene ninguna checada válida en los 7 días de la semana consultada, es decir, a quien tendría `dias` con las 7 posiciones en `null`.
  - Quien checó algún día de la semana se sigue viendo aunque no haya checado el día seleccionado.
- **Dónde se omite:** en el servidor, en `agruparPorColaborador`. Esos colaboradores no llegan al cliente.
- **Efecto en el universo:** `TODOS`, `SIN REGISTRO` y el encabezado "`N colaboradores`" dejan de contarlos.
  - `TODOS` = quien checó en la semana (con o sin cruce en Personal).
  - `SIN REGISTRO` = quien checó otro día de la semana pero no el día seleccionado.
  - Se sigue cumpliendo `TODOS = COMPLETOS + SIN SALIDA + SIN REGISTRO`.
- **Selector de departamentos:** se arma con los colaboradores visibles, así que un departamento en el que nadie checó en la semana no aparece.
- **Búsqueda:** no encuentra a los omitidos, porque no están en los datos.
- **Semana en curso:** se aplica la misma regla. Un lunes a primera hora el tablero puede verse casi vacío, y las tarjetas aparecen conforme la gente checa (con "Actualizar" o al recargar).
- **Aviso en el encabezado:** `269 colaboradores · 44 sin checadas en la semana · actualizado 08:33 a.m.`
  - El número es la cantidad de registros en ALTA sin checadas en la semana.
  - Si es `0`, el segmento "`· N sin checadas en la semana`" no aparece.
  - En modo degradado (sin plantilla) no aparece, porque no se conoce la plantilla.
- **Estado vacío:** si nadie checó en la semana, se mantiene el mensaje de SPEC 01, "Sin checadas en esta semana".

**Fuera de alcance (para specs futuros):**

- Omitir a quien no checó en el día seleccionado (criterio por día).
- Un interruptor o filtro en la UI para volver a mostrar a los omitidos.
- Mostrar la lista o los nombres de los omitidos.
- Excepciones por semana en curso o por departamento.
- Otras reglas de exclusión (Dirección, fuente vacía, bajas).
- Otras optimizaciones de render: virtualización, paginación o memoización de tarjetas.
- Distinguir vacaciones, descansos o incapacidades entre los omitidos.

## Modelo de datos

Cambio en `DatosSemana` (`lib/checadas.ts`):

```ts
type DatosSemana = {
  semana: string;
  lunes: string;
  consultadoEn: string;
  plantillaDisponible: boolean;
  sinChecadasSemana: number; // NUEVO: registros en ALTA sin checadas en la semana (omitidos). 0 en modo degradado
  colaboradores: Colaborador[]; // CAMBIA: solo quien tiene al menos una checada en la semana
};
```

Nueva función en `lib/checadas.ts`:

```ts
/** Cuántos registros de la plantilla no tienen cruce con ningún colaborador que checó en la semana. */
export function contarSinChecadas(plantilla: FilaPersonal[] | null, colaboradores: Colaborador[]): number;
```

Convenciones:

- **Cruce para el conteo:** `fila.rfc` contra `Colaborador.id`, que ya es el RFC normalizado (SPEC 02).
- **Invariante:** para todo `c` en `colaboradores`, `c.dias.some((d) => d !== null)`.
- `Colaborador`, `Checada`, `Filtro` y `FilaPersonal` no cambian.

## Plan de implementación

1. **Quitar a los omitidos del agrupado.** En `lib/checadas.ts`:
   - Eliminar de `agruparPorColaborador` el bucle "Quien está en ALTA sin checadas en la semana".
   - Eliminar `inicialesDeNombreCompleto` si queda sin uso.
   - Actualizar el comentario de la función: el universo es solo quien checó.
   - Al terminar, `npm run build` pasa y el tablero ya no muestra tarjetas con las 7 filas en "—".
2. **Conteo de omitidos.**
   - Agregar `contarSinChecadas` en `lib/checadas.ts` y `sinChecadasSemana` en `DatosSemana`.
   - En `app/page.tsx`, calcularlo con `filas` y los colaboradores agrupados. Con `filas === null`, el valor es `0`.
3. **Aviso en el encabezado.** En `app/_components/Tablero.tsx`, agregar el segmento "`· N sin checadas en la semana`" entre el número de colaboradores y "actualizado", solo cuando `plantillaDisponible` es `true` y `sinChecadasSemana > 0`.
   - Revisar que no queden textos o comentarios que mencionen las tarjetas de SIN REGISTRO de la semana completa (ej. en `TarjetaColaborador.tsx`).

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] Ninguna tarjeta muestra las 7 filas en "—" con un total de `0h 00m`.
- [ ] Para la semana 49, `TODOS` con "Todos los departamentos" da el número de RFC que checaron en la semana (≈269 = 260 con cruce + 9 sin cruce; ± porque la plantilla cambia).
- [ ] El encabezado de la semana 49 muestra "`≈269 colaboradores · ≈44 sin checadas en la semana · actualizado …`", y `colaboradores + sin checadas` = registros en ALTA con cruce + RFC sin cruce (≈313).
- [ ] Para cualquier día seleccionado y cualquier departamento, se sigue cumpliendo `COMPLETOS + SIN SALIDA + SIN REGISTRO = TODOS`.
- [ ] Un colaborador que checó el lunes y no el martes aparece en la semana. Con el martes seleccionado, cuenta en `SIN REGISTRO` y su tarjeta se ve con el filtro `SIN REGISTRO`.
- [ ] Buscar por nombre o número de personal a alguien de la plantilla sin checadas en la semana muestra "Ningún colaborador coincide".
- [ ] El selector de departamentos no incluye departamentos sin nadie que haya checado en la semana.
- [ ] El payload RSC de la página no contiene el RFC de un colaborador omitido (se verifica buscando su RFC en el HTML/payload).
- [ ] Con `DATABASE_PASSWORD` inválido, el encabezado no muestra el segmento "sin checadas en la semana" y el tablero se ve como en el modo degradado de SPEC 02.
- [ ] En una semana sin checadas, la página muestra "Sin checadas en esta semana".

## Decisiones

- **Sí:** el criterio es la semana completa, por decisión del usuario. **No:** por día seleccionado, porque escondería a quien sí checó otros días y vaciaría el filtro `SIN REGISTRO`.
- **Sí:** quitarlos en el servidor, por decisión del usuario. Así no se mandan al cliente y el payload es más chico.
- **No:** dejarlos en los datos y solo no dibujar sus tarjetas, porque los contadores dirían más de lo que se ve.
- **No:** ocultarlos salvo con el filtro `SIN REGISTRO`, porque se seguirían mandando y dibujando en ese filtro.
- **Sí:** revertir la decisión de SPEC 02 de "no excluir a nadie de la plantilla" y su criterio de aceptación de quien está en ALTA sin checadas. `TODOS` vuelve a ser "quien checó", ahora unido con los datos de Personal.
- **Sí:** aplicar la regla también a la semana en curso, por decisión del usuario, aunque un lunes temprano el tablero se vea casi vacío.
- **Sí:** avisar en el encabezado cuántos se omitieron, por decisión del usuario. Así el número no desaparece sin explicación.
- **No:** mostrar el aviso en modo degradado, porque sin plantilla no se sabe quién falta.
- **Sí:** calcular el conteo con el RFC contra `Colaborador.id`, la misma clave de cruce de SPEC 02.
- **Sí:** mantener `SIN REGISTRO` como contador y filtro. Sigue teniendo sentido para quien faltó un día de la semana.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Alguien en ALTA cuyo RFC en CtrlIT no cruza aparece como "sin checadas" en el aviso aunque sí checó (se ve como `SIN DEPARTAMENTO`). | El número del aviso puede incluir a esas personas. Es el mismo riesgo de cruce de SPEC 02 y se corrige en el origen. |
| Al principio de la semana, el tablero parece vacío y alguien lo toma por un error. | El aviso "`N sin checadas en la semana`" explica la diferencia. |
| Se pierde la vista de quién no ha checado en toda la semana. | Queda fuera de alcance. Si se necesita, va en otro spec (lista de omitidos o interruptor). |

## Lo que **no** entra en este spec

- El criterio por día seleccionado.
- Un interruptor para mostrar a los omitidos.
- La lista de nombres de los omitidos.
- Excepciones para la semana en curso o por departamento.
- Otras reglas de exclusión.
- Virtualización, paginación o memoización de tarjetas.
- Distinguir vacaciones o descansos.

Cada uno de esos puntos, si llega, va en su propio spec.
