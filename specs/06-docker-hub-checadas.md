# SPEC 06 — Imagen Docker en Docker Hub, publicada en /checadas

> **Estado:** Aprobado
> **Depende de:** SPEC 02
> **Fecha:** 2026-12-03
> **Objetivo:** Empaquetar el tablero como imagen Docker `linux/amd64`, publicarla en Docker Hub como `tonovarela/checadas` y servirla bajo la ruta `/checadas` detrás del proxy existente.

## Por qué existe este spec

Hoy el tablero solo corre con `npm run dev` o `next start` en una máquina con Node. Para llevarlo al servidor hace falta una imagen reproducible que no lleve credenciales y que funcione bajo una subruta de un dominio que ya atiende otro proxy.

Hallazgos verificados el 2026-12-03:

- **Versiones:** Next `16.4.6` con `cacheComponents` y `partialPrefetching`. La app usa `mssql` (`tedious`, JavaScript puro, sin binarios nativos). Node local `22.16`.
- **Standalone:** la guía de esta versión (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`) recomienda `output: "standalone"` para Docker. Genera `.next/standalone/server.js`, pero no copia `public` ni `.next/static`; hay que copiarlos a mano.
- **`basePath`** (`basePath.md`):
  - Se fija al construir y queda incrustado en el JS del cliente.
  - `next/link`, `router.push` y los metadatos lo agregan solos.
  - Un `<img src="/…">` no lo agrega. Es el caso del avatar (`/api/foto/{personal}` en `TarjetaColaborador.tsx`).
- **Proxy:** según `self-hosting.md`, el streaming (el esqueleto de `<Suspense>` y después los datos) requiere que el proxy no haga *buffering*.
- **Botón "Actualizar":** es una Server Action (`app/actions.ts`). Next compara el `Origin` de la petición con el host que recibe (`Host` o `X-Forwarded-Host`).
- **Variables de entorno:** se leen solo en el servidor y en tiempo de ejecución:
  - `CTRLIT_URL` y `TOKEN` en `lib/ctrlit.ts`.
  - `DATABASE_*` en `lib/personal.ts`, que también usa `lib/incidencias.ts`.
  - La página es dinámica (`connection()`), así que `next build` no consulta CtrlIT ni SQL Server.
- **Máquina de publicación:** tu Mac es `arm64` con Docker `29.9.1` y `buildx` (incluye `linux/amd64`). No hay sesión iniciada en Docker Hub.

## Alcance

**Entra:**

- **`basePath: "/checadas"` siempre**, también en desarrollo. La app se abre en `http://localhost:3000/checadas`, y `http://localhost:3000/` responde 404.
- **Constante `BASE_PATH`** en un módulo compartido, usada por `next.config.ts` y por el `src` del avatar (`${BASE_PATH}/api/foto/{personal}`).
- **`output: "standalone"`** en `next.config.ts`.
- **`Dockerfile` multi-etapa** sobre `node:22-alpine`:
  - **`deps`:** `npm ci` con `package-lock.json`.
  - **`build`:** `npm run build`.
  - **`runner`:** copia `.next/standalone`, `.next/static` y `public`. Corre como usuario no root (`nextjs`) con `NODE_ENV=production`, `NEXT_TELEMETRY_DISABLED=1`, `HOSTNAME=0.0.0.0` y `PORT=3000`. Expone el puerto `3000` y arranca con `node server.js`.
- **`.dockerignore`:** excluye `.env*` (salvo `.env.template`), `node_modules`, `.next`, `.git`, `.claude`, `.agents`, `specs`, `references`, `*.tsbuildinfo` y `.playwright-mcp`.
- **Credenciales:** ninguna entra a la imagen. Se pasan al ejecutar el contenedor.
- **Script `npm run docker:publicar`:** construye con `docker buildx build --platform linux/amd64`, etiqueta `tonovarela/checadas:<version de package.json>` y `tonovarela/checadas:latest`, y hace `--push`. Requiere `docker login` previo.
- **Plataforma:** solo `linux/amd64`.
- **Repositorio:** `tonovarela/checadas`, público en Docker Hub.
- **`docker-compose.yml` de ejemplo:**
  - Servicio `checadas` con `image: tonovarela/checadas:latest` y `env_file: .env`.
  - `restart: unless-stopped` y puerto `3000:3000`.
  - El `.env` con las credenciales vive solo en el servidor.
- **`README.md`:** una sección "Docker" con:
  - Cómo publicar (login, subir la versión en `package.json`, `npm run docker:publicar`).
  - Cómo ejecutar en el servidor (`.env` a partir de `.env.template`, `docker compose pull && docker compose up -d`).
  - Los **requisitos para el equipo del proxy**:
    - Reenviar `/checadas` y `/checadas/*` al contenedor **sin quitar el prefijo**.
    - Desactivar el *buffering* de la respuesta.
    - Conservar `Host` o enviar `X-Forwarded-Host` y `X-Forwarded-Proto`.
    - Aceptar respuestas en streaming (*chunked*).

**Fuera de alcance (para specs futuros):**

- Configurar el proxy (lo hace otro equipo; aquí solo van los requisitos).
- GitHub Actions o cualquier CI que publique la imagen.
- Imágenes `arm64` o multi-arquitectura.
- Un `HEALTHCHECK` o un endpoint de salud.
- Redirigir `/` a `/checadas` dentro de la app.
- HTTPS en el contenedor (lo resuelve el proxy).
- Varias réplicas, balanceo o caché compartida.
- Que `basePath` se pueda configurar por variable de entorno.
- Firmar la imagen, escanearla por vulnerabilidades o generar un SBOM.
- `experimental.serverActions.allowedOrigins` (solo si el proxy no puede conservar el host; ver riesgos).
- Despliegue automático en el servidor (pull/up programado, Watchtower, etc.).

## Modelo de datos

Esta funcionalidad no introduce estructuras de datos nuevas. Reutiliza el modelo de SPEC 01 a SPEC 05.

Nueva constante de configuración compartida:

```ts
// lib/rutas.ts — sin dependencias del servidor: lo importan next.config.ts y el cliente.
export const BASE_PATH = "/checadas";
```

Variables de entorno en tiempo de ejecución (sin cambios, documentadas en `.env.template`): `CTRLIT_URL`, `TOKEN`, `DATABASE_IP`, `DATABASE_USER`, `DATABASE_PASSWORD` y `DATABASE_NAME`. Variables fijas en la imagen: `NODE_ENV=production`, `NEXT_TELEMETRY_DISABLED=1`, `HOSTNAME=0.0.0.0` y `PORT=3000`.

## Plan de implementación

Antes de escribir código, leer en `node_modules/next/dist/docs/01-app/` las guías `02-guides/self-hosting.md`, `03-api-reference/05-config/01-next-config-js/basePath.md` y `output.md`.

1. **`basePath` y avatar.**
   - Crear `lib/rutas.ts` con `BASE_PATH`.
   - En `next.config.ts`, agregar `basePath: BASE_PATH`.
   - En `TarjetaColaborador.tsx`, cambiar el `src` del avatar a `${BASE_PATH}/api/foto/…`.
   - Verificar con `npm run dev`:
     - `localhost:3000/checadas` carga con fotos.
     - Cambiar de semana y "Actualizar" funcionan.
     - `/checadas/api/foto/0279` responde 200.
     - `localhost:3000/` responde 404.
2. **Standalone.**
   - Agregar `output: "standalone"` en `next.config.ts`.
   - Verificar que `npm run build` genera `.next/standalone/server.js`.
   - Probar en local: copiar `public` y `.next/static` y correr `node .next/standalone/server.js` con el `.env` cargado.
3. **Imagen.**
   - Crear `.dockerignore` y `Dockerfile` (multi-etapa, `node:22-alpine`, usuario `nextjs`).
   - Construir en local con `docker buildx build --platform linux/amd64 -t checadas:local --load .`
   - Probar con `docker run --rm -p 3000:3000 --env-file .env checadas:local`.
4. **Publicación.**
   - Agregar a `package.json` el script `docker:publicar`, con las etiquetas `tonovarela/checadas:$npm_package_version` y `tonovarela/checadas:latest`.
   - Ejecutarlo después de `docker login` y confirmar en Docker Hub que existen las dos etiquetas y que el repositorio es público.
5. **Ejecución y documentación.**
   - Crear `docker-compose.yml` y probar `docker compose up -d` con el `.env` local.
   - Agregar la sección "Docker" al `README.md`, con los pasos de publicación, la ejecución en el servidor y los requisitos del proxy.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] Con `npm run dev`, `http://localhost:3000/checadas` muestra el tablero con fotos, y `http://localhost:3000/` responde 404.
- [ ] Las fotos se piden a `/checadas/api/foto/{personal}`, y `curl -I localhost:3000/checadas/api/foto/0279` responde `200 image/jpeg`.
- [ ] Los botones ‹ › cambian a `/checadas?semana=…` y "Actualizar" refresca los datos sin errores en la consola.
- [ ] `docker buildx build --platform linux/amd64 …` termina **sin** un `.env` en el contexto.
- [ ] La imagen no contiene `.env` (`docker run --rm --entrypoint sh checadas:local -c 'ls -a /app'` no lo muestra).
- [ ] `docker history --no-trunc` y `docker inspect` no muestran los valores de `TOKEN` ni de `DATABASE_*`.
- [ ] El contenedor corre como el usuario `nextjs` (`docker exec <id> whoami` → `nextjs`).
- [ ] `docker compose up -d` con el `.env` local sirve el tablero en `http://localhost:3000/checadas`, con checadas, plantilla, fotos, vacaciones y permisos de la semana actual.
- [ ] La imagen ocupa menos de 300 MB (`docker image ls`).
- [ ] `npm run docker:publicar` sube `tonovarela/checadas:0.1.0` y `tonovarela/checadas:latest`, y `docker buildx imagetools inspect tonovarela/checadas:latest` muestra `linux/amd64`.
- [ ] El repositorio `tonovarela/checadas` es público en Docker Hub.
- [ ] `README.md` tiene la sección "Docker" con la publicación, la ejecución con `docker compose` y la lista de requisitos del proxy (prefijo, sin *buffering*, `Host`/`X-Forwarded-*` y respuestas *chunked*).

## Decisiones

- **Sí:** publicar bajo la subruta `/checadas` con `basePath`, por decisión del usuario. **No:** un subdominio propio.
- **Sí:** `basePath` siempre, también en desarrollo, por decisión del usuario. Así los errores de ruta (como el `src` del avatar) se ven antes de construir la imagen.
- **No:** `basePath` solo en Docker por *build-arg*, porque tendría dos configuraciones distintas.
- **Sí:** `BASE_PATH` en `lib/rutas.ts`, compartido por `next.config.ts` y el cliente. **No:** escribir `/checadas` a mano en cada lugar.
- **Sí:** `output: "standalone"` sobre `node:22-alpine`, como recomienda la guía de esta versión. La imagen queda chica y `mssql` no necesita binarios nativos.
- **Sí:** `linux/amd64`, por decisión del usuario. **No:** multi-arquitectura por ahora.
- **Sí:** repositorio público `tonovarela/checadas`, por decisión del usuario. Las credenciales nunca entran a la imagen. El código, los nombres de las tablas y las consultas sí quedan visibles.
- **Sí:** publicar con un script npm desde la Mac, por decisión del usuario. **No:** GitHub Actions por ahora.
- **Sí:** etiquetas `latest` + versión de `package.json`, por decisión del usuario. Permite volver a una versión anterior, pero hay que subir la versión antes de cada publicación.
- **Sí:** `docker-compose.yml` con `env_file: .env`, por decisión del usuario. **No:** solo `docker run` documentado.
- **Sí:** el proxy lo configura otro equipo, por decisión del usuario. El repo documenta los requisitos, pero no trae su configuración.
- **Sí:** usuario no root dentro del contenedor. Por seguridad, no cuesta nada.
- **Sí:** `HOSTNAME=0.0.0.0`, porque `server.js` de standalone escucha en `HOSTNAME`, y con el valor por defecto del contenedor no se alcanza desde fuera.
- **No:** redirigir `/` a `/checadas` dentro de la app. Fuera de `/checadas` responde el proxy.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El proxy quita el prefijo `/checadas` al reenviar y todas las rutas dan 404. | Está documentado como requisito. Se diagnostica con `curl` directo al contenedor (`/checadas` responde y `/` da 404). |
| El proxy hace *buffering* y no se ve el esqueleto de carga (la página parece congelada hasta que llegan los datos). | Requisito documentado (`proxy_buffering off` o equivalente). |
| El proxy cambia `Host` sin `X-Forwarded-Host` y "Actualizar" (Server Action) falla por origen distinto. | Requisito documentado. Si el proxy no puede conservarlo, en otro cambio se agrega `experimental.serverActions.allowedOrigins` con el dominio público. |
| Se publica una versión con la misma etiqueta y se pisa la imagen anterior. | El README indica subir la versión en `package.json` antes de publicar. |
| El repositorio se crea privado si la cuenta tiene esa opción por defecto. | Un criterio de aceptación verifica que sea público, y se cambia en Docker Hub si hace falta. |
| El contenedor no alcanza SQL Server o CtrlIT desde la red del servidor. | El tablero ya degrada (SPEC 02 y SPEC 05) o muestra el error de SPEC 01. Se diagnostica con `docker logs`. |
| Al ser pública, la imagen expone el código, los nombres de las tablas y las consultas. | Fue una decisión del usuario. Ninguna credencial ni URL interna con token va en la imagen. |
| La construcción `amd64` en una Mac `arm64` es lenta (emulación). | Es aceptable para publicar a mano. Si molesta, la opción es CI en otro spec. |

## Lo que **no** entra en este spec

- La configuración del proxy.
- CI/CD (GitHub Actions).
- Imágenes `arm64` o multi-arquitectura.
- `HEALTHCHECK` o un endpoint de salud.
- Redirigir `/` a `/checadas`.
- HTTPS en el contenedor.
- Réplicas, balanceo o caché compartida.
- `basePath` por variable de entorno.
- Firmar o escanear la imagen.
- `allowedOrigins` para Server Actions.
- Despliegue automático en el servidor.

Cada uno de esos puntos, si llega, va en su propio spec.
