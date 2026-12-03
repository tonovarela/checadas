This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000/checadas](http://localhost:3000/checadas) with your browser to see the result. The app always runs under the `/checadas` base path (see `lib/rutas.ts`), so `http://localhost:3000/` returns 404.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Docker

La app se publica como la imagen pública `tonovarela/checadas` (`linux/amd64`) y se sirve bajo la ruta `/checadas` detrás del proxy. La imagen **no** contiene credenciales: se pasan al ejecutar el contenedor.

### Publicar una versión (desde la Mac)

1. Inicia sesión en Docker Hub una sola vez: `docker login`.
2. Sube la versión en `package.json` (por ejemplo, `npm version patch --no-git-tag-version`). Si no lo haces, se sobrescribe la etiqueta anterior.
3. Publica:

   ```bash
   npm run docker:publicar
   ```

   Construye con `docker buildx` para `linux/amd64` y sube `tonovarela/checadas:<versión>` y `tonovarela/checadas:latest`.

Para probar la imagen en local sin publicarla:

```bash
docker buildx build --platform linux/amd64 -t checadas:local --load .
docker run --rm -p 3000:3000 --env-file .env checadas:local   # http://localhost:3000/checadas
```

### Ejecutar en el servidor

1. Copia `docker-compose.yml` al servidor.
2. En la misma carpeta, crea `.env` a partir de `.env.template` con `CTRLIT_URL`, `TOKEN` y `DATABASE_*`. Los valores van sin comillas, porque `env_file` no las quita.
3. Descarga y levanta (también para actualizar):

   ```bash
   docker compose pull && docker compose up -d
   ```

El contenedor escucha en el puerto `3000` y sirve la app en `/checadas`. `/` responde 404. Los errores de conexión a CtrlIT o SQL Server se ven con `docker compose logs -f checadas`.

### Acceso solo desde macOS

`proxy.ts` responde `403` (texto plano, "Acceso permitido solo desde equipos macOS.") a toda petición a `/checadas` que no venga de un navegador en macOS. Para decidirlo usa el `User-Agent` con `Macintosh` y, si el navegador lo manda, el Client Hint `Sec-CH-UA-Platform` con `"macOS"`. Los estáticos (`_next/static`, `favicon.ico`) quedan fuera.

- **Es un filtro de uso normal, no un control de seguridad:** cualquiera puede cambiar su `User-Agent`. Además, Safari en iPad se identifica como Mac y también entra.
- **Interruptor:** `VALIDAR_MACOS=false` en el `.env` la desactiva sin reconstruir la imagen (luego `docker compose up -d`). Sin definir, está activa.
- **Rechazos:** cada uno deja una línea `[acceso] Rechazado (no macOS)` en `docker compose logs`, con la ruta y el `User-Agent`.
- **Pruebas con `curl`:** el `User-Agent` de `curl` se rechaza. Manda uno de Mac:

  ```bash
  curl -A "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" http://localhost:3000/checadas
  ```

### Requisitos para el proxy

El proxy que publica `https://<dominio>/checadas` debe:

- **Reenviar `/checadas` y `/checadas/*` al contenedor sin quitar el prefijo.** La app espera recibir `/checadas/...`, porque `basePath` está incrustado en la construcción.
- **Desactivar el *buffering* de la respuesta** (en nginx, `proxy_buffering off;`). La página llega en streaming: primero el esqueleto de carga y después los datos.
- **Aceptar respuestas en streaming (*chunked*)** sin esperar a que terminen.
- **Conservar el header `Host`, o enviar `X-Forwarded-Host` y `X-Forwarded-Proto`.** El botón "Actualizar" es una Server Action y Next rechaza la petición si el origen no coincide con el host.
- **Reenviar `User-Agent` y `Sec-CH-UA-Platform` sin modificarlos.** La app solo acepta navegadores en macOS (ver "Acceso solo desde macOS"). Si el proxy cambia o quita esos headers, rechaza a todos con `403`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
