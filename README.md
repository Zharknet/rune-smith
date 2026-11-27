# Runesmith

Aplicación de draft de League of Legends y exploración de perfiles de TFT. Node sirve la interfaz y la API sin un paso de compilación.

## Qué incluye

- Selector de rol y campeón rival con búsqueda rápida (`⌘ K` / `Ctrl K`).
- Motor de recomendación visual con respuesta de matchup, win rate, core build, runas y plan de línea.
- Estado de fuentes de datos para Riot Data Dragon, U.GG y OP.GG.
- Diseño responsive para desktop y móvil.

[Guía de despliegue desde GitHub e instalación en escritorio](docs/DESPLIEGUE.md)

## Estructura del proyecto

- `public/` contiene las páginas de Draft Advisor y TFT Explorer, el manifiesto y el service worker.
- `public/js/draft/`, `public/js/tft/` y `public/js/shared/` agrupan los scripts por sección y los componentes compartidos.
- `public/css/` y `public/assets/icons/` contienen los estilos y el icono instalable.
- `server/` contiene la API, la integración de datos de TFT y el servidor de archivos públicos.
- `.env` contiene la configuración local del servidor. `.env.example` documenta las variables.

## Backend seguro

El backend usa sólo APIs nativas de Node.js (versión recomendada: 24 LTS) y no necesita dependencias externas:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Edita RIOT_API_KEY en .env
npm start
```

Endpoints disponibles:

- `GET /api/health` y `GET /api/automation/status`
- `GET /api/assets` — campeones, objetos, runas y hechizos con iconos de Data Dragon.
- `GET /api/player?region=europe&gameName=Nombre&tagLine=EUW` — Account, Summoner, League, Mastery y Challenges.
- `GET /api/summoner?region=europe&name=...` — compatibilidad con nombre legacy.
- `GET /api/matches?region=europe&puuid=...&count=20` y `GET /api/matches/{matchId}`.
- `GET /api/live?region=euw1&summonerId=...` — partida en curso.
- `GET /api/mastery?region=europe&puuid=...`, `GET /api/league/entries`, `GET /api/status`, `GET /api/rotations` y `GET /api/clash/player`.
- `GET /api/recommendation?role=TOP&enemy=Gnar` — normalización de fuentes de builds. Las filas de un scraper pueden devolver `champion`, `winRate`, `games`, `startingItems`, `coreItems`/`items`, `postCoreItems`, `situationalItems`, `boots`, `runes`, `runeStyles`, `summonerSpells`, `advice` y `delta`; el frontend aplica cada grupo a su fase correspondiente.
- `GET /api/tft/profile?region=euw1&gameName=Nombre&tagLine=TAG` — perfil TFT, partidas, unidades, sinergias y tierlist.

La aplicación ya ha sido probada contra Data Dragon 16.20.1: 173 campeones, 870 objetos, 5 árboles de runas y 18 hechizos. El frontend carga automáticamente el catálogo completo, normaliza nombres de objetos/runas para resolver sus iconos y acepta un perfil Riot ID mediante los parámetros `?region=europe&gameName=Nombre&tagLine=EUW`.

Incluye caché LRU acotada, stale-while-revalidate, timeout de 8 s, reintentos con backoff, respeto de `Retry-After`, limitación por host, comprobación básica de `robots.txt`, control de origen y headers de seguridad. Las fuentes externas están desactivadas por defecto: sólo se pueden activar tras revisar sus términos y configurar un endpoint autorizado mediante variables de entorno. No se guardan claves, HTML crudo ni datos personales en la caché. Sin scraper autorizado, el fallback usa perfiles diferenciados por campeón y línea y evita recomendar el mismo campeón que el rival.

La navegación incluye un explorador TFT separado (`tft.html`). Usa Riot TFT API para historial, unidades y traits; la tierlist admite un endpoint autorizado opcional mediante `TFT_SCRAPER_ENABLED` y `TFT_SCRAPER_ENDPOINT`.

La automatización de consultas se activa con `AUTO_REFRESH_ENABLED=true`. Al arrancar y después del intervalo configurado, precarga Data Dragon y refresca los pares definidos en `AUTO_REFRESH_ROLES` y `AUTO_REFRESH_ENEMIES`. El estado se puede consultar en `GET /api/automation/status`; el planificador se desactiva si se establece `AUTO_REFRESH_ENABLED=false`.

## Abrir

Ejecuta `npm start` desde la raíz y abre [Draft Advisor](http://localhost:8787/) o [TFT Explorer](http://localhost:8787/tft.html). Para reiniciar el servidor automáticamente al editar su código, usa `npm run dev`.
