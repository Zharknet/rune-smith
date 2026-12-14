# Revisión defensiva de Runesmith · 14 de diciembre de 2026

Base local 0a27bbe. Se presupone un servicio Node público tras un proxy TLS y una instancia. Riesgo inicial alto por exposición de la cuota compartida. Los límites de descargas y el tratamiento del contenido externo son las otras prioridades. Se revisaron código, configuración y referencias locales de Git. Quedan fuera las cuentas de alojamiento y la infraestructura de terceros.

Los activos son las credenciales, la disponibilidad, los perfiles y el navegador. Los límites de confianza son el proxy, los proveedores de datos, la instalación PWA y el proceso de publicación. Alta indica impacto alto y probabilidad al menos media. Media combina impacto medio y probabilidad media o impacto alto y probabilidad baja. Baja corresponde a impacto y exposición limitados. Las ubicaciones y evidencias describen la versión inicial.

| ID | Riesgo y ubicación | Evidencia y consecuencia | Corrección prevista | Estado |
|---|---|---|---|---|
| SEC-01 | Alta · server/server.js, handler y requestProvider | 120 entradas por IP y pausas por host. Varios usuarios pueden consumir la misma cuota al cargar historiales. | Presupuesto compartido, ventanas por coste y pausa tras 429 | Confirmado |
| SEC-02 | Alta · server/server.js, requestProvider y boardGuides, server/tft-reference.js, load | text() y json() completos. Una descarga grande puede agotar memoria. | Acotar bytes y duración | Confirmado |
| SEC-03 | Media · server/server.js, allowedByRobots y externalRows | El operador elige el destino HTTPS. Una resolución interna podría alcanzar servicios privados. | Autorizar dominios y validar la dirección usada por la conexión | Confirmado, requiere configuración |
| SEC-04 | Media · public/js/draft/app.js, renderChampions y public/js/draft/live-assets.js, renderRuneLibrary | Plantillas HTML con nombres y atributos de catálogos externos. Un catálogo alterado puede modificar la interfaz. | Escapar campos y restringir estilos | Confirmado |
| SEC-05 | Media · server/static.js, serveStatic | Lista cerrada con readFile directo. Un enlace creado en el despliegue podría servir otro archivo. | Validar ruta física | Confirmado, requiere escritura |
| SEC-06 | Media · server/server.js, cacheGet y cacheSet | Caducidad lógica sin limpieza periódica de perfiles, hasta 24 h para partidas antes del margen de revalidación. | Retención limitada y purga | Confirmado |
| SEC-07 | Media · .github/workflows/static.yml, deploy | Etiquetas móviles y publicación sin pruebas. Cambios en la cadena de suministro afectarían al sitio. | SHA, permisos por tarea, pruebas y escaneo | Confirmado |
| SEC-08 | Media · server/server.js, createServer | Límites HTTP implícitos y observabilidad escasa ante saturación. | Límites explícitos y eventos sin identificadores personales | Confirmado |
| SEC-09 | Baja · server/request-policy.js, validateQuery | Identificadores de partida sin longitud específica y etiquetas de espacios aceptadas. | Acotar y normalizar | Confirmado |
| SEC-10 | Informativa · Render y GitHub | TLS, permisos, registros del proxy, protección de rama y rotación real | Verificar en los paneles | Sin verificar |

Controles existentes comprobados en código: claves en servidor, destinos Riot restringidos, errores públicos genéricos, JSON con no-store, ausencia de CORS abierto, lista pública estática, caché de instalación limitada al manifiesto de recursos, automatización interna, conectores opcionales desactivados de serie. La PWA instala recursos web. No empaqueta Node. El historial local consultado no mostró patrones de clave RGAPI ni cabeceras de clave privada. El alcance de esa búsqueda es limitado.

## Cambios locales y comprobación

1. server/outbound.js, server/server.js, server/static.js, server/request-policy.js y server/tft-reference.js controlan la ruta física, el destino HTTPS, IPv4 pública, bytes, ventanas de cuota y tiempos. Una dirección IPv6 exclusiva, una redirección o un proveedor personalizado sin autorizar quedan bloqueados. Se admiten 512 KiB para robots, 96 MiB para el catálogo ampliado de TFT y 12 MiB para otras descargas.
2. public/js/draft/, public/js/tft/tft.js, public/css/styles-extra.css, public/index.html, public/sw.js y public/js/shared/router.js actualizan el tratamiento de texto externo, estilos, aviso y versión de caché. Los identificadores y partidas de Riot caducan en memoria en un máximo de 15 minutos. La limpieza se ejecuta cada minuto. El contenido ya mostrado persiste en la vista hasta reemplazarlo o cerrarla.
3. .github/workflows/static.yml, .github/dependabot.yml, scripts/check-secrets.js, test/, .env.example, README.md, SECURITY.md y docs/DESPLIEGUE.md recogen las comprobaciones y la operación. Las acciones directas se fijaron con las referencias de los repositorios oficiales. Las dependencias internas de cada acción siguen dependiendo de su mantenedor.

## Verificación manual

- [ ] Ejecutar node --test y node scripts/check-secrets.js. Se esperan pruebas aprobadas y salida del escáner con código cero.
- [ ] Con npm start, ejecutar curl.exe -i http://127.0.0.1:8787/api/health y comprobar estado 200, no-store, CSP y ausencia de valores de claves.
- [ ] Ejecutar curl.exe -i http://127.0.0.1:8787/api/player?region=unknown y comprobar 400.
- [ ] Abrir Draft y TFT, comprobar iconos, barras, descripciones e historial con credenciales autorizadas. Revisar la consola del navegador y la caché de instalación tras recargar.
- [ ] En producción verificar redirección HTTPS, aislamiento del puerto, atribución de IP y alertas. Revisar la primera ejecución de Actions y los permisos del repositorio.

## Alcance residual

La muestra de pruebas no cubre todas las formas de respuesta de los proveedores. Se comprueba estructura básica, sin validación exhaustiva de cada campo. No se retienen errores de proveedor en caché negativa. El presupuesto se aplica por proceso y el límite compartido puede afectar a otros usuarios. Los estilos de Google Fonts y las imágenes externas siguen requiriendo confianza en sus dominios. La política CSP del servidor Node no se aplica automáticamente en Pages. El escáner por patrones no sustituye la detección del alojamiento. Quedan pendientes las verificaciones de producción, la revisión de privacidad y los controles administrativos.
