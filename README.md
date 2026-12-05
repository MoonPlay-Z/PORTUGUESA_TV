# PORTUGUESA TV PC — 3.1.97

Aplicación de escritorio basada en Electron para ver canales, películas y series, con reproducción HLS/MPEG-TS, FFmpeg y DLNA.

## Linux (Ubuntu/Debian x64)

Instala el paquete `.deb` descargado:

```bash
sudo apt install ./PORTUGUESA-TV-3.1.97-linux-amd64.deb
```

Después, abre **PORTUGUESA TV** desde el menú de aplicaciones. El instalador también
registra el comando `portuguesa-tv`, así que podés iniciarlo desde terminal:

```bash
portuguesa-tv
```

### Ejecutar desde terminal (sin instalar)

```bash
cd "ruta/a/PORTUGUESA TV"
./xupertv-linux            # o ./portuguesa-tv (alias)
./xupertv-linux --help     # todas las opciones
./xupertv-linux --check    # comprueba Electron, ffmpeg, puertos y perfiles
```

Opciones útiles: `--user-data-dir DIR`, `--port 8916`, `--relay-port 8796`,
`--gpu-profile opengl|auto|nvidia|amd_intel|low_end`, `--ffmpeg RUTA`,
`--no-sandbox` (root), `-v/--verbose`, `--` para pasar argumentos a Electron.
Por defecto usa el código fuente de `data/resources/app` con el Electron local y
guarda la configuración en `~/.config/portuguesa-tv` (persistente). Si no hay
fuentes, cae al binario de `dist/linux/linux-unpacked`.

## Compilar el instalador Linux

Requiere Node.js 22.12 o posterior. Desde la raíz del proyecto:

```bash
cd data/resources/app
npm install
npm run dist:linux
```

El instalador se genera en `dist/linux/PORTUGUESA-TV-3.1.97-linux-amd64.deb`.

## Anuncios de Pluto TV

La app solo omite un anuncio cuando Pluto muestra un control oficial para saltarlo. Los anuncios integrados en la señal y sin ese control no se pueden quitar de forma fiable sin afectar la reproducción.

## Windows

Ejecuta `INICIAR PORTUGUESA TV 3.1.96.bat`.

## Fuente Consumet / FlixHQ

La app incluye un adaptador del proveedor `MOVIES.FlixHQ` de [Consumet](https://github.com/prince-ao/consumet-api), portado a JavaScript plano en `data/resources/app/service/consumet.js` (sin TypeScript ni dependencias nuevas).

- Se abre en **Catálogo Completo → pestaña 🌐 Consumet**: búsqueda, tendencias, ficha, episodios y reproducción HLS/MP4.
- **Modo directo** (por defecto): replica los selectores del provider original de Consumet y scrapea FlixHQ. Dominio configurable.
- **Modo API**: apunta a un `consumet-api` auto-hospedado (p. ej. el repo `consumet-api-main/` en `http://127.0.0.1:3000`) y usa `/movies/flixhq/{query}`, `/info` y `/watch`. Si la API falla, cae automáticamente al modo directo.
- Configuración en **Ajustes → Agregar API / M3U** (campos *Consumet API* y dominio del proveedor), con variables `Portug_CONSUMET_API` / `Portug_FLIXHQ_BASE` o el archivo `portug-consumet.json` del directorio de datos.
- Consumet ya no publica una API pública: para el modo API hay que auto-hospedar el servidor. Si FlixHQ cambia de dominio, actualizá el campo del proveedor.
- Endpoints nuevos: `consumetStatus`, `consumetConfigure`, `consumetSearch`, `consumetInfo`, `consumetWatch`. Los ids `cmt_*` se despachan automáticamente en `catalogPage`, `catalogEpisodes`, `detail`, `home`, `search` y `resolve`.

## Catálogo auto-adaptable (múltiples APIs)

Pestaña **🔄 Auto APIs** dentro de *Catálogo Completo*. Prueba y conmuta entre todas estas fuentes:

| Fuente | Qué aporta | Clave |
|---|---|---|
| Consumet / FlixHQ | Películas y series con streams HLS | no (modo directo) |
| TVMaze | Series, temporadas, episodios e imágenes | no |
| IMDb Suggest | Películas/series con pósters | no |
| IMDb API (imdbapi.dev) | IMDb: títulos, ficha y episodios | no |
| Cinemeta (Stremio) | Metadatos por IMDb ID, catálogos y episodios | no |
| Archive.org | Películas de dominio público con MP4 reproducible | no |
| AniList (GraphQL POST) | Anime, tendencias y portadas | no |
| TMDB | Películas y series | sí (opcional) |
| OMDb | Películas y series | sí (opcional) |

- Las fuentes que fallan se marcan con backoff exponencial y se dejan de usar temporalmente; las sanas se ordenan por latencia.
- Modo `auto` (primera fuente que responde) o `all` (mezcla de todas).
- Reproducción cruzada: un título que solo tiene metadatos se busca automáticamente en Consumet/FlixHQ y, si falla, en Archive.org.
- Cada API vive en su propio módulo (`data/resources/app/service/apis/*.js`); `catalog-apis.js` solo coordina salud, backoff y failover.
- Dentro del catálogo, la pestaña **🔄 Auto APIs** muestra una **barra de navegación con un botón por API**: elegí una fuente para ver solo su contenido o *Auto (failover)* para usar la primera que responda.
- En **Ajustes → Agregar API / M3U** hay un panel *APIs de películas y series*: activar/desactivar fuentes, elegir modo, cargar claves TMDB/OMDb y pulsar **Verificar APIs**.
- Endpoints: `catalogApisStatus`, `catalogApisConfigure`, `catalogApisVerify`, `catalogApisSearch`, `catalogApisHome`, `catalogApisResolve`.
