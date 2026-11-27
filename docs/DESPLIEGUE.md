# Publicar Runesmith desde GitHub e instalarlo en escritorio

GitHub almacena el código. Render ejecuta el servidor Node.js que entrega las páginas y consulta las API de Riot. La misma dirección HTTPS sirve para abrir Draft Advisor, usar TFT Explorer e instalar Runesmith como aplicación de escritorio.

## 1. Conectar el repositorio

1. En GitHub, comprueba que la rama que quieres desplegar contiene `package.json`, `server/` y `public/` en la raíz.
2. En el panel de Render, elige **New → Web Service**, conecta tu cuenta de GitHub y concede acceso al repositorio de Runesmith.
3. Selecciona el repositorio y la rama que contiene el commit **Runesmith v0.1**. Para la estructura actual de Runesmith, deja **Root Directory vacío**. Render usará la raíz del repositorio, donde está `package.json`, y desde ella podrá acceder a todas las subcarpetas, incluidas `server/` y `public/`. El comando `npm start` ejecuta `server/server.js` desde esa raíz.
4. Elige un nombre disponible y revisa el plan y su coste antes de crear el servicio.

| Campo de Render | Valor |
| --- | --- |
| Root Directory | Vacío |
| Language | Node |
| Build Command | `node --check server/server.js` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Auto-Deploy | On Commit, si quieres publicar cada cambio de la rama |

El proyecto usa módulos nativos de Node.js y entrega el frontend directamente. El comando de build comprueba la sintaxis del servidor. [Documentación de despliegue de Render](https://render.com/docs/deploy-node-express-app)

## 2. Configurar el servidor

En **Environment**, añade las variables que correspondan. Guarda las claves como secretos del servicio. El archivo `.env.example` del repositorio muestra los nombres.

| Variable | Qué introducir |
| --- | --- |
| `NODE_VERSION` | `24` |
| `RIOT_API_KEY` | Clave de la aplicación de League of Legends autorizada para el uso previsto. |
| `RIOT_API_KEY_TFT` | Clave de la aplicación de TFT autorizada para el uso previsto. |
| `DATA_DRAGON_VERSION` | `latest` para actualizar el catálogo. |
| `ALLOW_EXTERNAL_SCRAPERS` | `true` si tienes autorización para usar las fuentes externas de builds y composiciones. Con `false` esas recomendaciones pueden quedar vacías. |
| `AUTO_REFRESH_ENABLED` | `false` para empezar con consultas bajo demanda. |
| `PUBLIC_ORIGIN` | La dirección HTTPS exacta que abrirás en el navegador, sin barra final. Puedes añadirla después del primer despliegue, cuando Render te asigne la URL. |

Render proporciona `PORT` automáticamente. Pulsa **Deploy Web Service**. Cuando el servicio esté activo, copia su dirección HTTPS, configura `PUBLIC_ORIGIN` y aplica los cambios. Si más adelante usas un dominio propio, actualiza también esa variable. [Configuración de Node en Render](https://render.com/docs/node-version)

## 3. Comprobar el despliegue

1. Abre la dirección pública seguida de `/api/health`. La respuesta debe incluir `"ok": true`.
2. Abre la raíz del sitio y selecciona un rol y un campeón. Visita `/tft.html` y consulta un Riot ID conocido. Esto comprueba también las credenciales, regiones y fuentes que el indicador de salud no valida.
3. Si una consulta devuelve `origin_not_allowed`, comprueba que `PUBLIC_ORIGIN` coincide con la dirección del navegador. Si solo fallan las consultas a Riot, revisa la vigencia y los permisos de la clave del juego correspondiente en Render.

## 4. Instalar Runesmith en el ordenador

1. Abre la **URL pública HTTPS** en Chrome o Edge desde el ordenador.
2. Pulsa el icono de instalación de la barra de direcciones. También puedes abrir el menú del navegador y buscar **Instalar Runesmith** o **Instalar esta página como aplicación**.
3. Confirma **Instalar**. Cierra la pestaña y abre Runesmith desde el menú de aplicaciones del sistema. Se abrirá en su propia ventana.
4. Si la opción no aparece, abre la URL directamente en una ventana normal y comprueba que `/manifest.webmanifest`, `/sw.js` y `/assets/icons/icon-512.png` responden correctamente.

La instalación conserva la interfaz en el equipo. Los perfiles, las partidas y las recomendaciones en directo requieren conexión al servidor. Para actualizar la aplicación, sube los cambios a la rama conectada y espera al despliegue. Al modificar los archivos precargados, incrementa la versión de caché en `public/sw.js`. [Instalación de aplicaciones web progresivas](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)

## Credenciales de Riot y cuota

Para un servicio público, registra el producto en el panel de Riot y solicita acceso de producción para cada juego e integración que necesites. Una clave de desarrollo tiene límites bajos y caduca cada 24 horas. Guardarla en una variable del hosting mantiene la configuración entre despliegues, pero su validez sigue dependiendo de Riot. Si una clave se compartió en un chat, código, logs o historial de Git, rótala en Riot y actualiza el secreto del servicio. [Tipos de clave y registro de productos](https://developer.riotgames.com/docs/portal)

En **Environment** de Render configura las claves de producción. Reserva `RIOT_API_KEY_DEV` para pruebas privadas. Tras un cambio en las variables del panel, aplica los cambios y reinicia el servicio. El catálogo y las habilidades de Data Dragon pueden consultarse sin clave; los perfiles y las partidas requieren credenciales válidas. El navegador solo necesita el Riot ID del jugador.

`API_REQUESTS_PER_MINUTE` limita las peticiones a la API por dirección de conexión y por instancia (120 por defecto). Cuando se supera, el servidor devuelve HTTP 429 con `Retry-After`. Si un proxy concentra varias conexiones bajo la misma dirección, comparten el límite. Para límites individuales en varias réplicas, aplícalos también en el proxy o servicio de entrada. Configura `PUBLIC_ORIGIN` como se indica arriba. El control de origen complementa el límite de cuota; el acceso público permite consultas desde clientes que no sean navegadores.

### Claves privadas del servicio

Puedes inyectar las claves como variables del proceso o montarlas desde el gestor de secretos del alojamiento. Configura la ruta absoluta en RIOT_API_KEY_FILE para League, RIOT_API_KEY_TFT_FILE para TFT o RIOT_API_KEY_DEV_FILE para desarrollo. Cada archivo debe estar fuera del proyecto, contener únicamente la clave y ser de solo lectura para la cuenta del servidor.

El archivo configurado tiene prioridad. La siguiente consulta recoge una sustitución tras un máximo de dos segundos de caché. Si el montaje específico de un juego desaparece, sus nuevas consultas autenticadas quedan bloqueadas hasta recuperarlo. Para rotar una variable del proceso, reinicia el servicio. Configura las credenciales únicamente en el servicio que ejecuta Node. La web y la aplicación instalable llaman a las rutas del servidor.

Restringe el acceso administrativo al alojamiento. Si despliegas varias instancias, aplica también un límite de peticiones compartido en el proxy de entrada.

En producción configura NODE_ENV=production e inyecta una credencial específica para cada juego mediante el panel o un montaje privado. El servidor reserva la clave temporal compartida para desarrollo.

## Navegación SPA

Draft Advisor y TFT Explorer comparten una página y conservan sus formularios y resultados al cambiar de vista. Las rutas son /#/draft y /#/tft. Los enlaces directos y la recarga funcionan mediante el fragmento de URL. El historial del navegador permite volver a la vista anterior. La antigua entrada tft.html redirige a la vista TFT.

El servicio Node sigue siendo necesario para las consultas y para custodiar las claves. Render debe ejecutar npm start. GitHub Pages puede servir la interfaz, pero requiere un backend para las funciones de datos.
