# Preparación GACE

Aplicación web para ordenador y iPad que ayuda a preparar el ingreso libre en el Cuerpo de Gestión de la Administración Civil del Estado. Funciona sin conexión después de la primera visita y, con cuenta, guarda el progreso en Cloudflare para tenerlo en todos los dispositivos.

La puntuación que muestra es la **puntuación directa** (aciertos menos un tercio de los errores). No es la calificación oficial.

## Ponerla en marcha

Hace falta Node 24.

```sh
npm install
npm run dev       # desarrollo
npm test          # tests automáticos
npm run contenido # valida las preguntas y el temario
npm run build     # valida, comprueba tipos y genera dist/
npm run preview   # sirve dist/ en local, sin servidor de cuentas
npx wrangler dev  # app completa en local, con cuentas y base de datos
```

## Contenido

Está en `contenido/`, separado del código:

- `temario.json`: los 58 temas, con su título literal y sus lecturas oficiales.
- `preguntas/`: las preguntas oficiales de mayo y julio de 2026, con explicación y artículo.
- `examenes/`: orden de cada examen, preguntas de reserva y anuladas.
- `normas.json` y `fuentes.json`: normas enlazadas y documentos de origen.

Solo se usan fuentes oficiales: los cuadernillos y plantillas definitivas, la legislación consolidada del BOE y, para la Unión Europea, EUR-Lex. Una pregunta con `comprobada: null` conserva la respuesta de la plantilla, pero no se ha podido cotejar con una norma, y la app lo dice.

`scripts/extraer_oficiales.py` extrae las preguntas de los PDF oficiales, que se guardan en `fuentes/` y no se suben al repositorio.

## Publicarla en Cloudflare

El plan gratuito basta. En [dash.cloudflare.com](https://dash.cloudflare.com), en Workers & Pages:

1. Crea una aplicación importando este repositorio. Nombre: `app-opo`. Orden de compilación: `npm run build`. Orden de publicación: `npx wrangler deploy`. Desactiva las publicaciones de otras ramas.
2. En Settings > Variables and Secrets, añade un secreto llamado `USUARIOS` con las cuentas separadas por espacios, cada una como `usuario:clave:rol`. El rol es `alumna` o `admin`. Las claves no pueden llevar espacios.

La base de datos se crea sola en la primera publicación. Después, cada cambio en `main` se publica solo. Cambiar una clave en `USUARIOS` cierra los accesos abiertos con la anterior.

Para probarlo en local, crea un archivo `.dev.vars` (no se sube) con `USUARIOS="ana:prueba:alumna jefa:prueba:admin"`.

## Cómo se guardan los datos

- Todo se escribe primero en el dispositivo (IndexedDB) y después se copia al servidor. Si no hay conexión, se sube al volver.
- Si dos dispositivos cambian lo mismo sin conexión, queda lo último que se sube. Las notas distintas se conservan las dos.
- Administración ve la actividad, los test y el calendario. No recibe el texto de las notas ni de las dudas a Gemini.
- La clave de Gemini se queda en el dispositivo. No va al servidor ni a la copia de seguridad.
