# Seguridad de Runesmith

Comunica incidencias de forma privada al mantenedor Zharknet mediante [el formulario de seguridad de GitHub](https://github.com/Zharknet/rune-smith/security/advisories/new) cuando esté habilitado. Si no está disponible, solicita un canal privado en el repositorio sin publicar detalles. Indica versión, componente, impacto y fecha. Omite claves, cookies, Riot IDs e historiales.

## Respuesta a incidentes

1. Si hay indicios de exposición, suspende el servicio afectado en el alojamiento y revoca la credencial en el portal de Riot. Identifica el periodo afectado con los eventos y los identificadores de petición.
2. Emite otra credencial y actualiza el secreto del servicio. Reinicia todas las instancias para vaciar la memoria y las consultas pendientes. Si se publicó una clave en Git, revisa las copias y el historial con los responsables del repositorio.
3. Ante una alteración de la interfaz, vuelve a una revisión conocida, cambia CACHE_NAME en public/sw.js y vuelve a publicar. En un dispositivo afectado borra los datos del sitio y reinstala la PWA.
4. Comprueba el estado, el funcionamiento de ambos juegos y los eventos 429 y 5xx antes de reabrir el acceso. Documenta el alcance y revisa las obligaciones de comunicación aplicables.

## Mantenimiento

Revisa mensualmente los parches de Node 24 y adelanta las actualizaciones de seguridad urgentes. Revisa cada cambio de SHA de Actions. Para la primera dependencia de npm exige revisión de procedencia, licencia y scripts, añade package-lock.json y ejecuta npm ci y npm audit en CI. Mantén los secretos fuera de los trabajos de pruebas.
