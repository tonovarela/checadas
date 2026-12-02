# SPEC 03 — Ventana de horario para colaboradores H Flex

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-12-02
> **Objetivo:** Para colaboradores con fuente `H Flex`, contar la entrada desde las 08:00 como mínimo y la salida hasta las 19:30 como máximo, y mostrar en la tarjeta la hora real de las horas ajustadas.

## Por qué existe este spec

Los colaboradores H Flex tienen horario flexible. Si llegan antes de las 08:00 o se quedan después de las 19:30, ese tiempo no debe contar como trabajado. Este spec cambia el cálculo de horas de SPEC 01 solo para ellos, usando la `fuente` que trajo SPEC 02.

Hallazgos verificados contra CtrlIT y la plantilla el 2026-12-02 (del 23/11 al 02/12):

- **Población:** hay 76 colaboradores en ALTA con `fuente = 'H Flex'`. Tienen 564 registros de checada en esas fechas.
- **Turnos:** todos los turnos H Flex de CtrlIT duran 9.5h y empiezan entre 08:00 y 10:00. Los más comunes son `09:00-18:30` (202 registros) y `08:00-17:30` (104). El último posible, `10:00-19:30`, termina justo en el tope.
- **Casos que se ajustan:** 124 entradas son antes de las 08:00 y 92 salidas son después de las 19:30.
- **Casos borde:** no hay turnos nocturnos H Flex. Solo una entrada fue después de las 17:30 y no hubo salidas al día siguiente.

## Alcance

**Entra:**

- **Regla H Flex:** solo para colaboradores con `fuente === "H Flex"`:
  - Si la entrada es antes de las `08:00`, se toma `08:00`.
  - Si la salida es después de las `19:30`, se toma `19:30`.
  - Ambas horas se toman en la misma fecha de la entrada.
- **Qué usa las horas ajustadas:** las horas trabajadas del día, el semáforo del día, el total semanal, el semáforo semanal y la gráfica.
- **Etiqueta en la fila:** cuando una hora fue ajustada, la fila muestra la hora ajustada y, junto a ella, una etiqueta pequeña con la hora real checada. El tooltip dice "Hora real: HH:MM". Por ejemplo: `08:00` con la etiqueta `07:42`.
- **Entrada sin salida:** la entrada ajustada (`08:00`) se muestra con su etiqueta. Las horas siguen en "—" y el registro sigue contando en `SIN SALIDA`.
- **Caso borde de salida:** si la salida ajustada queda antes o igual que la entrada ajustada (ej. entra 19:45 y sale 20:10), el día cuenta `0h 00m`.
  - Las dos horas se muestran, y la salida lleva la etiqueta si se ajustó.
  - El registro cuenta como `COMPLETOS`, porque sí hay salida.
- **Turno nocturno:** si la salida cae al día siguiente (`+1`), la regla **no** se aplica a ninguna de las dos horas de ese día.
- **Meta:** se mantiene en 9.5h (`META_DIARIA_MIN = 570`) para todos, incluidos los H Flex.
- **Modo degradado:** si no hay plantilla, no se conoce la fuente. En ese caso no se ajusta a nadie y todo se ve como en SPEC 01.

**Fuera de alcance (para specs futuros):**

- Reglas o ventanas para `Aplica HE` o para la fuente vacía.
- Calcular horas extra o tiempo fuera de la ventana como dato aparte.
- Una meta distinta por fuente o por turno.
- Ventanas configurables desde la UI o desde `.env`.
- Ajustar turnos nocturnos H Flex.
- Una leyenda o explicación de la regla en la página.

## Modelo de datos

Cambios en `lib/checadas.ts`:

```ts
type Checada = {
  entrada: string;               // hora mostrada; ajustada si aplica la regla H Flex ("08:00")
  salida: string | null;         // hora mostrada; ajustada si aplica ("19:30")
  salidaDiaSiguiente: boolean;
  minutos: number | null;        // calculados con las horas ajustadas
  entradaReal: string | null;    // NUEVO: hora real ("07:42") solo si la entrada se ajustó; si no, null
  salidaReal: string | null;     // NUEVO: hora real ("20:05") solo si la salida se ajustó; si no, null
};

export const FUENTE_H_FLEX = "H Flex";
export const H_FLEX_ENTRADA_MIN = 8 * 60;        // 08:00, en minutos del día
export const H_FLEX_SALIDA_MAX = 19 * 60 + 30;   // 19:30, en minutos del día
```

Convenciones:

- **Cuándo se ajusta una hora:** `entradaReal !== null` significa que la entrada se ajustó, y `salidaReal !== null` que se ajustó la salida. Ese valor es el que muestra la etiqueta.
- **Minutos:** si hay salida, `minutos = max(0, salida ajustada − entrada ajustada)`. Así sale el `0h 00m` del caso borde.
- **Orden de cálculo:** primero se valida la salida con las horas reales, igual que en SPEC 01 (una salida real ≤ entrada real se descarta). Después se aplica la ventana.
- **Fuente:** la comparación es exacta con `"H Flex"`. La fuente ya viene con `trim` desde `lib/personal.ts`.

## Plan de implementación

1. **Constantes y tipo.** En `lib/checadas.ts`:
   - Agregar `FUENTE_H_FLEX`, `H_FLEX_ENTRADA_MIN` y `H_FLEX_SALIDA_MAX`.
   - Agregar `entradaReal` y `salidaReal` a `Checada`.
   - Hacer que `convertirDia` devuelva `null` en ambos campos.
   - Al terminar, `npm run build` pasa y la UI no cambia.
2. **Aplicar la ventana.** Cambiar `convertirDia(d, hFlex: boolean)`:
   - Si `hFlex` es verdadero y la salida no es del día siguiente, ajustar la entrada a 08:00 y la salida a 19:30 de la fecha de entrada.
   - Llenar `entradaReal`/`salidaReal` y calcular `minutos` con `max(0, …)`.
   - En `agruparPorColaborador`, pasar `fila?.fuente === FUENTE_H_FLEX`.
   - Para probarlo, correr un script en el scratchpad con registros sintéticos (ver los criterios de aceptación).
3. **Etiqueta en la tarjeta.** En `app/_components/TarjetaColaborador.tsx`:
   - Cuando `entradaReal` o `salidaReal` no sea `null`, mostrar junto a la hora una etiqueta pequeña (`text-[10px]`, fondo `sky`) con la hora real, y `title="Hora real: HH:MM"`.
   - Agregar un `aria-label` equivalente.
   - Rebalancear las columnas de la tabla (Día 16%, Entrada 26%, Salida 28%, Horas 30%).
   - La tarjeta es un `@container`. Si mide al menos `@xs` (20rem), la etiqueta va al lado de la hora; si es más angosta (ej. 4 columnas a 1280px), va debajo, para no partir las horas en dos renglones.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] **H Flex que entra temprano:** entrada `07:42` y salida `18:10` muestra `08:00` con la etiqueta `07:42` (tooltip "Hora real: 07:42"), `18:10` sin etiqueta y `10h 10m` en verde.
- [ ] **H Flex que sale tarde:** entrada `08:30` y salida `20:05` muestra `08:30`, `19:30` con la etiqueta `20:05` (tooltip "Hora real: 20:05") y `11h 00m`.
- [ ] **H Flex dentro de la ventana:** entrada `09:00` y salida `18:30` muestra `09:00`, `18:30`, `9h 30m`, sin etiquetas.
- [ ] **H Flex sin salida:** entrada `07:50` sin salida muestra `08:00` con la etiqueta `07:50`, "—" en salida y en horas, y cuenta en `SIN SALIDA`.
- [ ] **Caso borde:** H Flex con entrada `19:45` y salida `20:10` muestra `19:45`, `19:30` con la etiqueta `20:10` y `0h 00m`. Cuenta en `COMPLETOS`.
- [ ] **Turno nocturno H Flex:** entrada `2026/12/01 18:00` y salida `2026/12/02 06:00` muestra `18:00`, `06:00 +1` y `12h 00m`, sin etiquetas.
- [ ] **Otra fuente no cambia:** un colaborador `Aplica HE` con entrada `07:42` y salida `18:10` muestra `07:42`, `18:10` y `10h 28m`, sin etiquetas (igual que hoy).
- [ ] **Modo degradado:** con `DATABASE_PASSWORD` inválido, el mismo registro H Flex del primer criterio muestra `07:42` y `10h 28m`, sin etiquetas.
- [ ] El total semanal y la gráfica de un H Flex usan los minutos ajustados. Ej.: los dos primeros criterios en lunes y martes dan `21h 10m`.
- [ ] Con datos reales de las semanas 48 y 49, al menos una tarjeta H Flex muestra una entrada `08:00` con etiqueta y al menos una muestra una salida `19:30` con etiqueta.

## Decisiones

- **Sí:** ventana fija de 08:00 a 19:30, por decisión del usuario. Cubre todos los turnos H Flex vistos (inicio entre 08:00 y 10:00, duración 9.5h).
- **No:** un tope en 17:30. Se planteó primero y se corrigió a 19:30. Con 17:30, un turno `09:00-18:30` nunca llegaría a la meta.
- **No:** un tope relativo (entrada + 9.5h) o leído del campo `turno` de CtrlIT. El usuario definió horas fijas.
- **Sí:** mostrar las horas ajustadas con una etiqueta pequeña con la hora real, más el tooltip. Así el número en pantalla coincide con las horas calculadas sin esconder lo que se checó.
- **No:** un asterisco con la hora real solo en el tooltip. Era la primera versión; el usuario pidió ver la hora real sin pasar el cursor.
- **No:** mostrar solo las horas ajustadas sin marca, porque esconde la checada real.
- **No:** mostrar las horas reales con las horas trabajadas ajustadas, porque los números de la fila no cuadrarían.
- **Sí:** mantener la meta de 9.5h para todos. Coincide con la duración de los turnos H Flex.
- **Sí:** `0h 00m` cuando la salida ajustada queda antes o igual que la entrada. **No:** caer a las horas reales, porque contaría tiempo fuera de la ventana.
- **Sí:** no ajustar los turnos nocturnos. La ventana es de un mismo día y hoy no hay turnos nocturnos H Flex.
- **Sí:** aplicar la regla solo a `H Flex`. **No:** tocar `Aplica HE` ni la fuente vacía.
- **Sí:** calcular el ajuste en `agruparPorColaborador` (servidor) y enviar al cliente horas ya ajustadas. Así los filtros, conteos, semáforos y la gráfica no cambian de lógica.
- **Sí:** guardar `entradaReal`/`salidaReal` solo cuando hubo ajuste (`null` si no). Sirve como bandera y como dato del tooltip al mismo tiempo.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La fuente en Personal está mal capturada (ej. `H flex`, `HFlex`). | La comparación es exacta y esos colaboradores no se ajustan. Hoy solo existen `H Flex` y `Aplica HE`. Se corrige en el origen o con otro spec. |
| CtrlIT asigna turnos H Flex que terminan después de las 19:30. | El tope cortaría horas legítimas. Las constantes viven en `lib/checadas.ts` y se cambian en un solo lugar. |
| En semanas pasadas se usa la fuente de hoy (plantilla actual). | Se hereda el riesgo documentado en SPEC 02 (plantilla histórica fuera de alcance). |
| Alguien no entiende qué significa la etiqueta. | El tooltip dice "Hora real: HH:MM". La leyenda en la página queda fuera de alcance. |

## Lo que **no** entra en este spec

- Reglas para `Aplica HE` o para la fuente vacía.
- Horas extra o tiempo fuera de la ventana.
- Metas por fuente o por turno.
- Ventanas configurables.
- Ajuste de turnos nocturnos H Flex.
- Una leyenda de la regla en la página.

Cada uno de esos puntos, si llega, va en su propio spec.
