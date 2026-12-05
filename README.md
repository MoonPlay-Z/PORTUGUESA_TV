# PORTUGUESA TV PC — 3.1.97

PORTUGUESA TV es una aplicación de escritorio para Linux y Windows basada en Electron. Reúne televisión en vivo y catálogos de películas y series, con reproducción HLS y MPEG-TS, un reproductor integrado, búsqueda, fuentes de catálogo configurables y transmisión a dispositivos DLNA/UPnP.

> La disponibilidad de canales, catálogos y streams depende de sus proveedores y de la conexión del usuario. La aplicación no garantiza que una fuente externa esté siempre disponible.

## Usar la aplicación

### Linux (Ubuntu/Debian x64)

Instala el paquete `.deb` distribuido con la aplicación:

```bash
sudo apt install ./PORTUGUESA-TV-3.1.97-linux-amd64.deb
```

Luego abre **PORTUGUESA TV** desde el menú de aplicaciones o desde una terminal:

```bash
portuguesa-tv
```

También puedes ejecutar la versión del proyecto sin instalar:

```bash
./xupertv-linux
./xupertv-linux --check       # Comprueba Electron, FFmpeg y los puertos
./xupertv-linux --help        # Muestra todas las opciones
```

El lanzador Linux busca Electron en las dependencias locales, en el `PATH` y, finalmente, en el paquete compilado. Los datos se guardan por defecto en `~/.config/portuguesa-tv`.

### Windows

En la distribución de Windows, ejecuta `INICIAR PORTUGUESA TV 3.1.96.bat`. El lanzador inicia la aplicación empaquetada y busca FFmpeg en la instalación, en las dependencias locales o en el `PATH`.

### Navegación básica

1. Explora la pantalla principal o elige una categoría.
2. Usa la búsqueda o **Catálogo Completo** para localizar canales, películas y series.
3. En los catálogos **Consumet** y **Auto APIs**, selecciona una fuente cuando quieras consultar una en particular; también puedes dejar que el modo automático elija una fuente disponible.
4. Abre una película o serie para ver sus detalles. En series, selecciona un episodio y pulsa reproducir.
5. Durante la reproducción, usa los controles en pantalla para pausar, ajustar el volumen y la pista de audio, cambiar opciones de video o activar pantalla completa.
6. Para transmitir a un televisor compatible, abre los controles de transmisión y selecciona un dispositivo DLNA/UPnP de la misma red local.

En **Ajustes** puedes configurar las fuentes y sus claves opcionales, el proxy, las preferencias de audio/video y el perfil de GPU. Los cambios de perfil de video requieren reiniciar la aplicación.

### Pluto TV

El reproductor integrado de Pluto TV carga páginas oficiales de `pluto.tv`. Solo activa el control para saltar un anuncio cuando el propio sitio presenta un botón oficial para hacerlo; no elimina anuncios incorporados directamente en la señal.

## Cómo funciona

La aplicación tiene tres partes que se ejecutan localmente:

1. **Proceso principal de Electron** (`main.js`) asegura una sola instancia, prepara el directorio de datos y la configuración de video, y arranca el servicio local.
2. **Servicio de catálogo y reproducción** (`service/index.js`) expone una interfaz de compatibilidad webOS y una API HTTP local. La aplicación espera que responda el endpoint `/ping` antes de abrir la ventana.
3. **Interfaz** (`ui/`) se muestra en Chromium dentro de Electron. Se comunica con el proceso principal mediante funciones limitadas del preload y con el servicio local para las operaciones de catálogo y reproducción.

Al reproducir, el servicio resuelve el stream de la fuente elegida. HLS se reproduce con HLS.js; los streams MPEG-TS usan MPEG-TS.js o, cuando corresponde, el relay local de FFmpeg. El proxy y el relay ayudan a adaptar streams y mantener la reproducción. El casting DLNA/UPnP descubre dispositivos en la red local y crea un puente HTTP temporal para compartir el stream seleccionado.

### Catálogos y fuentes

- **Consumet / FlixHQ** ofrece búsqueda, tendencias, detalles, episodios y resolución de streams. El modo directo consulta el proveedor; el modo API opcional se conecta a una instancia de Consumet autoalojada.
- **Auto APIs** agrupa fuentes independientes y puede consultar una sola fuente o combinar el catálogo en modo `all`. El modo automático prioriza fuentes disponibles según su estado y latencia, y aplica backoff temporal a las que fallan.
- Algunas fuentes requieren una clave opcional, por ejemplo TMDB u OMDb. La disponibilidad, límites y condiciones de uso dependen de cada proveedor.
- **Archive.org** proporciona algunos videos de dominio público. El fallback disponible depende del catálogo integrado y de que los enlaces sigan activos.

Las fuentes Consumet y Auto APIs se configuran desde **Ajustes → Agregar API / M3U**. No hace falta configurar claves para probar las fuentes que no las requieren.

## Stack tecnológico

| Componente | Tecnología | Función |
|---|---|---|
| Aplicación de escritorio | Electron 45 | Ventanas, ciclo de vida, integración con el sistema y empaquetado |
| Lógica de escritorio y servicio | JavaScript, Node.js y módulos nativos | IPC, API local, catálogo, proxy, diagnóstico y DLNA/UPnP |
| Interfaz | HTML, CSS y JavaScript | Pantallas, navegación, ajustes y reproductor |
| Compatibilidad de catálogo | Servicio webOS adaptado | Conserva la interfaz de servicio usada por la UI |
| Video | HLS.js y MPEG-TS.js | Reproducción de HLS y MPEG-TS en el renderer |
| Adaptación de streams | FFmpeg | Relay, empaquetado de streams compatibles y modo fluido |
| Instalador Linux | electron-builder | Genera el paquete `.deb` para Linux x64 |

El código de la aplicación está en JavaScript; **Consumet no es una dependencia de npm**. La integración con FlixHQ está adaptada al servicio, mientras que el modo API requiere que el usuario ejecute por separado su propia instancia de Consumet. FFmpeg está incluido como dependencia `ffmpeg-static` en el proyecto; también se puede indicar otra instalación.

Electron ejecuta la interfaz con `nodeIntegration` desactivado, `contextIsolation` y sandbox activados. Las capacidades de escritorio pasan por `preload.js`, en lugar de exponer Node.js directamente a la interfaz.

## Fuentes Consumet / FlixHQ

La pestaña **🌐 Consumet** está dentro de **Catálogo Completo**. Permite buscar títulos, abrir fichas y episodios y reproducir streams HLS/MP4.

- **Modo directo** (predeterminado): usa los selectores del provider FlixHQ adaptados a JavaScript plano; el dominio del proveedor se puede configurar.
- **Modo API**: se conecta a una API Consumet autoalojada. Por ejemplo, si está disponible localmente en el puerto `3000`, configura `http://127.0.0.1:3000`. Si la solicitud API falla, la aplicación puede volver al modo directo.
- Configura la API y el dominio del proveedor en **Ajustes → Agregar API / M3U**, o mediante `Portug_CONSUMET_API` y `Portug_FLIXHQ_BASE`. También se admite `portug-consumet.json` en el directorio de datos.
- El proyecto de la API tiene sus propias dependencias y ciclo de vida; no se inicia automáticamente junto con PORTUGUESA TV.

## Catálogo Auto APIs

La pestaña **🔄 Auto APIs** consulta fuentes modulares:

| Fuente | Contenido | Clave |
|---|---|---|
| Consumet / FlixHQ | Películas y series | No en modo directo |
| TVMaze | Series, temporadas y episodios | No |
| IMDb Suggest | Búsqueda de títulos y pósters | No |
| IMDb API (imdbapi.dev) | Títulos, detalles y episodios | No |
| Cinemeta (Stremio) | Metadatos, catálogos y episodios | No |
| Archive.org | Videos de dominio público | No |
| AniList | Anime y tendencias | No |
| TMDB | Películas y series | Opcional |
| OMDb | Películas y series | Opcional |

El modo `auto` intenta fuentes disponibles; `all` combina resultados. La navegación del catálogo permite fijar una fuente concreta, y el panel de ajustes permite activar fuentes, guardar claves y verificar su estado. Que una fuente aparezca en la lista no garantiza que su servicio externo esté disponible.

## Configuración y datos locales

| Variable | Predeterminado | Descripción |
|---|---:|---|
| `Portug_SERVICE_PORT` | `8915` | Puerto HTTP del servicio local |
| `Portug_RELAY_PORT` | `8795` | Puerto del relay FFmpeg |
| `Portug_USERDATA_DIR` | Según el sistema | Directorio de configuración y estado local |
| `Portug_FFMPEG_PATH` | Detectado automáticamente | Ruta a FFmpeg |
| `Portug_CONSUMET_API` | Vacío | URL de la API Consumet autoalojada |
| `Portug_FLIXHQ_BASE` | Valor del adaptador | Dominio del proveedor FlixHQ |

La API principal y el relay local escuchan en `127.0.0.1`; el puente DLNA abre temporalmente un puerto accesible desde la red local para el dispositivo elegido. En Linux, el lanzador también acepta `--port`, `--relay-port`, `--user-data-dir`, `--gpu-profile`, `--ffmpeg`, `--verbose` y `--no-sandbox`. Los perfiles de GPU admitidos son `auto`, `nvidia`, `amd_intel`, `opengl` y `low_end`; en Linux suele convenir probar `opengl`.

La configuración persistente puede incluir el perfil de GPU, el tamaño de ventana, el proxy y las opciones de catálogo. Los registros de escritorio se guardan en `desktop.log` dentro del directorio de datos. No publiques ese directorio: puede contener configuración personal.

Si la aplicación no inicia, comprueba que los puertos `8915` y `8795` estén libres y revisa `desktop.log`. En Linux, `./xupertv-linux --check` informa si encuentra Electron y FFmpeg y si el puerto del servicio está ocupado.

## Desarrollo y compilación

Requiere Node.js 22.12 o posterior. Para instalar dependencias y abrir la aplicación desde el código fuente:

```bash
cd data/resources/app
npm install
npm start
```

Para generar el instalador Linux x64 `.deb`:

```bash
cd data/resources/app
npm run dist:linux
```

El resultado se escribe en `dist/linux/PORTUGUESA-TV-3.1.97-linux-amd64.deb`.

## Licencia y fuentes externas

El código fuente original de PORTUGUESA TV se distribuye bajo la licencia [MIT](LICENSE). Los gráficos, fuentes, pósters, listas de canales, enlaces a streams, marcas y demás contenido de terceros **no están cubiertos** por esa licencia; consulta [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) antes de reutilizarlos. Que una API o un stream sea accesible no implica que su contenido se pueda redistribuir.
