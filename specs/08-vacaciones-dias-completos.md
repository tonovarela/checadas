# SPEC 08 — Excluir vacaciones de menos de 1 día

> **Estado:** Implementado
> **Depende de:** SPEC 05
> **Fecha:** 2026-12-03
> **Objetivo:** Dejar fuera del tablero las vacaciones de `Buk.dbo.Vacaciones` con `dias < 1`, para que los movimientos fraccionarios que Buk carga cada domingo no aparezcan como días de vacaciones.

## Por qué existe este spec

SPEC 05 decidió mostrar todas las vacaciones, incluidas las de domingo con `id_autorizo = 0` y las fraccionarias. También dejó previsto filtrarlas en otro spec si resultaban ruido. Resultaron ruido: en la semana 2026-W48, el departamento SISTEMAS muestra "Vacaciones" el domingo 29/11 a tres personas que no pidieron vacaciones.

Hallazgos verificados contra la BD el 2026-12-03:

- **Los casos de SISTEMAS en la semana 48:** las tres filas (personal `2247`, `3433` y `1203`) tienen las mismas características:
  - 0.2 días, del 29/11 al 29/11.
  - `id_autorizo = 0` y sin `fecha_solicitud`.
  - Autorizadas el 27/11 a las 13:28.
- **Son movimientos automáticos de Buk:**
  - Cada semana llega un lote de vacaciones de un día en domingo, autorizadas en el mismo minuto:
    - 29/11: 29 filas, del lote del 27/11.
    - 22/11: 30 filas, del lote del 23/11.
    - 15/11: 27 filas, del lote del 13/11.
  - En total son 569 vacaciones de un día en domingo con `id_autorizo = 0`.
  - La fracción no se explica por otras ausencias de esa semana: 17 de las 29 personas del 29/11 no tienen ninguna otra. Lo que representan (ajuste o devengo de saldo) le toca confirmarlo a RH/Nómina.
- **Filas con `dias < 1` en toda la tabla:** 442.
  - 411 automáticas (`id_autorizo = 0`).
  - 31 solicitadas y autorizadas por una persona, casi todas medios días (`0.5`).
- **Semana 48:**
  - Antes del filtro: 69 filas de 63 personas, 29 de ellas solo en domingo.
  - Después del filtro: 41 filas de 38 personas, 5 solo en domingo (automáticas con 1, 1.2 y 4.8 días).
  - De las 28 filas que salen, 24 son automáticas y 4 solicitadas.
- **`dias` null:** no hay ninguno hoy.

## Alcance

**Entra:**

- **Filtro en `CONSULTA_VACACIONES`** (`lib/incidencias.ts`): `and (v.dias is null or v.dias >= 1)`.
  - Se aplica en SQL, junto al filtro por semana.
  - Excluye todas las vacaciones con `dias < 1`, automáticas o solicitadas.
  - Un `dias` null se conserva, porque el filtro busca quitar fracciones, no datos incompletos.
- **Nota en SPEC 05:** en las líneas que decidían mostrar todas las vacaciones, se indica que SPEC 08 las reemplaza.

**Fuera de alcance (para specs futuros):**

- Filtrar por `id_autorizo` u origen automático.
- Ocultar las automáticas de domingo con 1 día o más (en la semana 48 quedan 5).
- Filtrar ausencias o permisos (`Buk.dbo.Ausencias`).
- Distinguir días hábiles de fines de semana dentro de un rango.

## Modelo de datos

No cambia. `FilaIncidencia`, `Incidencia` y `Colaborador` siguen igual. La consulta solo devuelve menos filas.

## Plan de implementación

1. Agregar el filtro al `where` de `CONSULTA_VACACIONES` y citar SPEC 08 en el comentario.
2. Anotar SPEC 05 (Alcance, criterio de la semana 48, Decisiones y Riesgos).
3. Verificar con una consulta de solo lectura y en el tablero.

`lib/checadas.ts` no cambia. Con menos filas, la regla de SPEC 04 se aplica sola: quien solo tenía vacaciones fraccionarias en la semana y no checó deja de aparecer.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] En la semana 48, SISTEMAS no muestra chips `Vacaciones` el domingo 29/11.
- [ ] En la semana 48, la consulta devuelve 41 vacaciones (de 69), y quedan 5 solo en domingo.
- [ ] El contador `VACACIONES (SEMANA)` deja de contar a quien solo tenía vacaciones de menos de 1 día.
- [ ] Las vacaciones de 1 día o más (por ejemplo, un rango del 30/11 al 04/12 de 5 días) se siguen viendo igual.
- [ ] Los permisos y las ausencias no cambian.

## Decisiones

- **Sí:** excluir todas las vacaciones con `dias < 1`, por decisión del usuario, incluidos los medios días solicitados (31 en total, 4 en la semana 48).
- **No:** limitar el filtro a `id_autorizo = 0`. Se consideró, y el usuario prefirió la regla por días.
- **Sí:** filtrar en SQL, igual que el filtro por semana de SPEC 05. **No:** filtrar en `lib/checadas.ts`.
- **Sí:** conservar `dias` null.
- **Sí:** un spec nuevo y una nota en SPEC 05, por decisión del usuario. **No:** reescribir SPEC 05.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Un medio día de vacaciones solicitado no se ve en el tablero, y ese día aparece como `SIN REGISTRO`. | Fue una decisión del usuario. Si estorba, otro spec puede conservar los que tengan `id_autorizo <> 0`. |
| Siguen apareciendo vacaciones automáticas de domingo con 1 día o más. | Queda documentado (5 en la semana 48). Si hace falta, se filtran por `id_autorizo = 0` en otro spec. |
| Buk cambia la forma en que registra estos movimientos (por ejemplo, días completos en vez de fracciones). | El tablero los volvería a mostrar, y se revisaría con una consulta como la de este spec. |

## Lo que **no** entra en este spec

- Filtro por `id_autorizo`.
- Filtro de ausencias o permisos.
- Días hábiles dentro de los rangos.

Cada uno de esos puntos, si llega, va en su propio spec.
