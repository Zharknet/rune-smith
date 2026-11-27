# Publicar Runesmith desde GitHub e instalarlo en escritorio

GitHub almacena el código. Render ejecuta el servidor Node.js que entrega las páginas y consulta las API de Riot. La misma dirección HTTPS sirve para abrir Draft Advisor, usar TFT Explorer e instalar Runesmith como aplicación de escritorio.

## 1. Conectar el repositorio

1. En GitHub, comprueba que la rama que quieres desplegar contiene `package.json`, `server/` y `public/` en la raíz.
2. En el panel de Render, elige **New → Web Service**, conecta tu cuenta de GitHub y concede acceso al repositorio de Runesmith.
3. Selecciona el repositorio y la rama que contiene el commit **Runesmith v0.1**. Deja vacío **Root Directory** si los archivos están en la raíz.
4. Elige un nombre disponible y revisa el plan y su coste antes de crear el servicio.

| Campo de Render | Valor |
| --- | --- |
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
