# Preparación GACE

Aplicación web para ordenador que ayuda a preparar el ingreso libre en el Cuerpo de Gestión de la Administración Civil del Estado. No tiene servidor ni registro: el progreso se guarda en el navegador y funciona sin conexión después de la primera visita.

La puntuación que muestra es la **puntuación directa** (aciertos menos un tercio de los errores). No es la calificación oficial.

## Ponerla en marcha

Hace falta Node 22 o posterior.

```sh
npm install
npm run dev       # desarrollo
npm test          # tests automáticos
npm run contenido # valida las preguntas y el temario
npm run build     # valida, comprueba tipos y genera dist/
npm run preview   # sirve dist/ en local
```

## Contenido

Está en `contenido/`, separado del código:

- `temario.json`: los 58 temas, con su título literal y sus lecturas oficiales.
- `preguntas/`: las preguntas oficiales de mayo y julio de 2026, con explicación y artículo.
- `examenes/`: orden de cada examen, preguntas de reserva y anuladas.
- `normas.json` y `fuentes.json`: normas enlazadas y documentos de origen.

Solo se usan fuentes oficiales: los cuadernillos y plantillas definitivas, la legislación consolidada del BOE y, para la Unión Europea, EUR-Lex. Una pregunta con `comprobada: null` conserva la respuesta de la plantilla, pero no se ha podido cotejar con una norma, y la app lo dice.

`scripts/extraer_oficiales.py` extrae las preguntas de los PDF oficiales, que se guardan en `fuentes/` y no se suben al repositorio.

## Publicarla

`dist/` es un sitio estático con rutas relativas y sirve en cualquier alojamiento. Para GitHub Pages, elige "GitHub Actions" en Settings > Pages > Source: cada cambio en `main` se comprueba y se publica solo.

El progreso va ligado al navegador y a la dirección web. Si cambias de dirección, no se traslada.
