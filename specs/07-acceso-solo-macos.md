# SPEC 07 — Acceso solo desde navegadores en macOS

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 06
> **Fecha:** 2026-12-03
> **Objetivo:** Rechazar con un `403` en texto plano toda petición a `/checadas` que no venga de un navegador en macOS, según su `User-Agent` y el Client Hint `Sec-CH-UA-Platform`.

## Por qué existe este spec

El tablero debe consultarse desde los equipos Mac de la empresa. La forma de saberlo del lado del servidor es lo que el navegador declara de sí mismo, así que este spec es un **filtro de uso normal y no un control de seguridad**: cualquiera puede cambiar su `User-Agent` (herramientas de desarrollador, `curl -A`). Si más adelante hace falta seguridad real, va en otro spec (certificados de cliente en el proxy, lista de IPs o inicio de sesión).

Hallazgos verificados el 2026-12-03:

- **Proxy de Next:** en Next 16, el antiguo *middleware* se llama **Proxy**. Es un archivo `proxy.ts` en la raíz, al mismo nivel que `app/`, y corre en el runtime de Node.js. Ver `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` y `03-api-reference/03-file-conventions/proxy.md`.
  - Se ejecuta antes de las páginas, los Route Handlers y las Server Actions.
  - Puede responder directamente sin llegar a la app.
- **Recomendación de la guía:** no confiar solo en el Proxy para autorizar, porque un cambio en el `matcher` puede dejar rutas sin cubrir. Aquí se compensa con criterios de aceptación que prueban cada tipo de ruta.
- **User-Agent:**
  - Safari, Chrome, Firefox y Edge en macOS incluyen `Macintosh` (`Macintosh; Intel Mac OS X 10_15_7`).
  - iPhone manda `iPhone` y Android manda `Android`, ninguno lleva `Macintosh`.
  - **Safari en iPad (iPadOS 13+) manda por defecto el mismo User-Agent de una Mac**, así que el servidor no puede distinguirlo.
- **Client Hint `Sec-CH-UA-Platform`:**
  - Chrome y Edge lo mandan por defecto en HTTPS y en `localhost`, entre comillas (`"macOS"`, `"Windows"`).
  - Safari y Firefox no lo mandan.
- **Rutas de la app bajo `basePath` `/checadas` (SPEC 06):**
  - La página, con sus navegaciones RSC y la Server Action "Actualizar" (`POST`).
  - `/checadas/api/foto/[personal]` (SPEC 02).
  - Los archivos estáticos `/checadas/_next/static/*` y `favicon.ico`.

## Alcance

**Entra:**

- **`proxy.ts` en la raíz** con un `matcher` que cubre todo `/checadas` salvo `_next/static` y `favicon.ico`. Es decir, la página, las peticiones RSC y de *prefetch*, la Server Action y `/api/foto`.
- **Regla "es Mac"** (función pura en `lib/acceso.ts`):
  - El `User-Agent` contiene `Macintosh`, **y**
  - si la petición trae `Sec-CH-UA-Platform`, su valor sin comillas es `macOS`, sin distinguir mayúsculas. Si no lo trae (Safari, Firefox), basta el `User-Agent`.
- **Rechazo:**
  - **Respuesta:** estado `403` con el cuerpo `Acceso permitido solo desde equipos macOS.` y los headers `Content-Type: text/plain; charset=utf-8` y `Cache-Control: no-store`.
  - **Sin datos:** no se renderiza ni se consulta nada (ni CtrlIT, ni SQL Server, ni fotos).
- **Interruptor:** la variable `VALIDAR_MACOS` se lee en tiempo de ejecución.
  - Con `VALIDAR_MACOS=false` (sin distinguir mayúsculas), la validación se apaga.
  - Sin definir o con cualquier otro valor, está encendida.
  - Se documenta en `.env.template`.
- **Log de rechazos:** una línea `console.warn` por rechazo, con la ruta y el `User-Agent` (recortado a 200 caracteres). No incluye IP, cookies ni otros headers.
- **README:**
  - En "Requisitos para el proxy", agregar que el proxy debe reenviar `User-Agent` y `Sec-CH-UA-Platform` sin modificarlos.
  - En "Docker", mencionar `VALIDAR_MACOS` y que, para probar con `curl`, hay que mandar un `User-Agent` de Mac.

**Fuera de alcance (para specs futuros):**

- Seguridad real: certificados de cliente (mTLS), lista de IPs, inicio de sesión o SSO.
- Detectar y bloquear iPads (por ejemplo con `navigator.maxTouchPoints` en el cliente).
- Una página HTML de rechazo con estilos.
- Pedir Client Hints de alta entropía (`Accept-CH`, `Sec-CH-UA-Platform-Version`) o validar la versión de macOS.
- Restringir por navegador (solo Safari, solo Chrome, etc.).
- Repetir la validación dentro de la página, de `/api/foto` o de la Server Action.
- Limitar la frecuencia de peticiones o bloquear bots.
- Headers `Vary` por `User-Agent`.

## Modelo de datos

Esta funcionalidad no introduce estructuras de datos persistentes. Agrega una función pura y una variable de entorno:

```ts
// lib/acceso.ts — sin dependencias de Next, para probarla aislada.

/** Texto de la respuesta 403. */
export const MENSAJE_SOLO_MACOS = "Acceso permitido solo desde equipos macOS.";

/**
 * true si el navegador declara macOS: el User-Agent contiene "Macintosh" y, si viene
 * Sec-CH-UA-Platform, su valor (sin comillas) es "macOS".
 */
export function esNavegadorMac(userAgent: string | null, plataforma: string | null): boolean;

/** false solo si VALIDAR_MACOS es "false" (sin distinguir mayúsculas). */
export function validacionMacActiva(valor: string | undefined): boolean;
```

```bash
# .env.template
# Valida que el acceso venga de un navegador en macOS (SPEC 07). "false" la desactiva.
VALIDAR_MACOS=true
```

## Plan de implementación

Antes de escribir código, leer en `node_modules/next/dist/docs/01-app/` las guías `01-getting-started/16-proxy.md` y `03-api-reference/03-file-conventions/proxy.md`, en particular la sección del `matcher` y cómo se combina con `basePath`.

1. **Regla pura.**
   - Crear `lib/acceso.ts` con `MENSAJE_SOLO_MACOS`, `esNavegadorMac` y `validacionMacActiva`.
   - Probarla con un script en el scratchpad contra los `User-Agent` de los criterios de aceptación: Mac Safari, Mac Chrome con y sin Client Hint, Windows, iPhone, Android, iPad en modo escritorio y `curl`.
2. **Proxy.**
   - Crear `proxy.ts` con `export function proxy(request: NextRequest)`:
     - Si la validación está activa y `esNavegadorMac` es falso, registra el rechazo y responde el `403` de texto plano.
     - Si no, `NextResponse.next()`.
   - `config.matcher` cubre todo salvo `_next/static` y `favicon.ico`. Verificar que, con `basePath`, el `matcher` aplica a `/checadas/...`.
   - Probar con `npm run dev` y `curl` cada criterio de aceptación.
3. **Interruptor y documentación.**
   - Agregar `VALIDAR_MACOS` a `.env.template`.
   - Actualizar `README.md` (requisitos del proxy y sección Docker).
   - Verificar con la imagen local (`docker buildx build --platform linux/amd64 -t checadas:local --load .`) que `VALIDAR_MACOS=false` en el `--env-file` apaga la validación sin reconstruir.

## Criterios de aceptación

User-Agents de prueba:
- **Mac Safari:** `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15`
- **Windows Chrome:** `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36`

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] `curl -i localhost:3000/checadas` (User-Agent de `curl`) responde `403`, con el cuerpo `Acceso permitido solo desde equipos macOS.`, `Content-Type: text/plain; charset=utf-8` y `Cache-Control: no-store`.
- [ ] Con el User-Agent de Mac Safari, `/checadas` responde `200` con el tablero.
- [ ] Con el User-Agent de Windows Chrome, `/checadas` responde `403`.
- [ ] Mac Safari con `Sec-CH-UA-Platform: "Windows"` responde `403`, y con `Sec-CH-UA-Platform: "macOS"` responde `200`.
- [ ] Un User-Agent de iPhone y uno de Android responden `403`.
- [ ] Un User-Agent de iPad en modo escritorio (idéntico al de Mac Safari) responde `200`. Es la limitación documentada.
- [ ] `/checadas/api/foto/0279` responde `403` con el User-Agent de Windows Chrome y `200 image/jpeg` con el de Mac Safari.
- [ ] Un `POST /checadas` (Server Action) con el User-Agent de Windows Chrome responde `403` antes de ejecutar la acción.
- [ ] `/checadas/_next/static/…` (el CSS de la página) responde `200` con el User-Agent de `curl`, porque queda fuera del `matcher`.
- [ ] Cada rechazo deja una sola línea `console.warn` en el log del servidor, con la ruta y el User-Agent, sin IP.
- [ ] En un rechazo no se consulta CtrlIT ni SQL Server: el log no muestra consultas ni errores de datos para esa petición.
- [ ] Con `VALIDAR_MACOS=false` en el `--env-file` de `docker run`, `curl` sin User-Agent de Mac responde `200`, sin reconstruir la imagen.
- [ ] Desde Safari y Chrome en una Mac real, el tablero funciona igual que antes: navegación de semanas, "Actualizar" y fotos.
- [ ] `.env.template` documenta `VALIDAR_MACOS`, y `README.md` menciona el reenvío de `User-Agent`/`Sec-CH-UA-Platform` y cómo probar con `curl`.

## Decisiones

- **Sí:** validar con el `User-Agent` como filtro de uso normal, por decisión del usuario. **No:** presentarlo como control de seguridad, porque se puede falsificar.
- **Sí:** regla `User-Agent` con `Macintosh` **más** `Sec-CH-UA-Platform` coherente cuando viene, por decisión del usuario. Así se rechaza un Chrome de Windows al que solo le cambiaron el `User-Agent`.
- **No:** exigir el Client Hint, porque Safari y Firefox no lo mandan.
- **Sí:** aceptar los iPads como limitación conocida, por decisión del usuario. **No:** detección en el cliente.
- **Sí:** `403` en texto plano, por decisión del usuario. **No:** una página HTML con estilos.
- **Sí:** proteger todo `/checadas` salvo los archivos estáticos, por decisión del usuario, incluida `/api/foto`. **No:** solo la página, porque las fotos quedarían abiertas.
- **No:** proteger `_next/static`, porque no contiene datos y bloquearlo no aporta nada.
- **Sí:** validar en `proxy.ts`, porque es el único punto que corre antes de páginas, Route Handlers y Server Actions, y no consulta ningún dato si rechaza.
- **No:** repetir la validación en cada ruta. Los criterios de aceptación prueban cada tipo de ruta para detectar si el `matcher` deja algo fuera.
- **Sí:** interruptor `VALIDAR_MACOS` en tiempo de ejecución, por decisión del usuario, encendido por defecto. Permite apagarlo en una emergencia sin volver a publicar la imagen.
- **Sí:** registrar cada rechazo con la ruta y el `User-Agent`, por decisión del usuario. **No:** registrar la IP ni otros headers.
- **Sí:** la regla en `lib/acceso.ts` como función pura, separada de `proxy.ts`, para probarla sin levantar Next.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Cualquiera falsifica el `User-Agent` y entra desde otro sistema. | Aceptado y documentado: es un filtro de uso normal. La seguridad real va en otro spec. |
| Un iPad entra como si fuera Mac. | Aceptado y documentado por decisión del usuario. |
| El proxy externo reescribe o quita el `User-Agent` o `Sec-CH-UA-Platform`, y se rechaza a todos. | Requisito agregado al README. Se diagnostica con el log de rechazos, y `VALIDAR_MACOS=false` lo apaga mientras se corrige. |
| Un cambio futuro en el `matcher` deja una ruta sin proteger. | Los criterios de aceptación prueban la página, `/api/foto`, la Server Action y los estáticos. Hay que repetirlos si cambia el `matcher`. |
| Bots o escáneres llenan el log de rechazos. | Una línea por rechazo, con el `User-Agent` recortado a 200 caracteres. Limitar la frecuencia queda fuera de alcance. |
| Un navegador en Mac con un `User-Agent` reducido o personalizado (sin `Macintosh`) queda bloqueado. | Hoy todos los navegadores principales en Mac incluyen `Macintosh`. Si aparece un caso, se ajusta la regla en `lib/acceso.ts`. |
| Las pruebas con `curl` o los monitores externos reciben `403`. | El README indica usar un `User-Agent` de Mac o `VALIDAR_MACOS=false`. |

## Lo que **no** entra en este spec

- Seguridad real (mTLS, lista de IPs, inicio de sesión).
- Detección de iPad en el cliente.
- Una página HTML de rechazo.
- Client Hints de alta entropía o la versión de macOS.
- Restricción por navegador.
- Validación duplicada en cada ruta.
- Límite de frecuencia o bloqueo de bots.
- `Vary` por `User-Agent`.

Cada uno de esos puntos, si llega, va en su propio spec.
