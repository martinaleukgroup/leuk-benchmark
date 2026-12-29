# Generador de Lista de Precios

Arma la Lista de Precios de Leuk y la exporta en PDF. Se usa desde la plataforma de marketing:
**Generadores → Lista de precios** (`#/lista-precios`).

Hasta diciembre de 2026 vivía en un archivo único que armaba la lista **o** el catálogo. Esta carpeta
es solo la lista. El catálogo va a tener su propio proyecto («Catálogo Leuk - generador»).

> **Este repo es público.** Nunca subir acá precios, estados comerciales, descuentos, condiciones de
> venta, la plantilla del equipo ni el id de la planilla de precios. Todo eso vive en Supabase.

## Qué hay en cada lugar

| Dato | Dónde vive | Quién lo actualiza |
|---|---|---|
| Datos técnicos y fotos | `datos/tecnico.json` | GitHub, solo, lun–vie 7:42 (o a mano desde el menú) |
| Familias, orden, dibujos y carpetas de Drive | `datos/catalogo.json` | A mano, por commit |
| Precios, estados y reemplazos | Supabase, bucket `datos`, `lista-precios/comercial.json` | Actualizar datos → Precios |
| Potencia y driver del Maestro | Supabase, `lista-precios/maestro.json` | Actualizar datos → desde el Maestro (n8n), o con el Excel |
| Plantilla: textos, fotos elegidas, encuadres, orden | Supabase, `lista-precios/plantilla.json` | Guardar para el equipo |
| Versiones anteriores de precios y plantilla | Supabase, `lista-precios/historial/` | Se guardan solas |

Leer pueden todos los que ven el módulo Diseño. Guardar, solo admin, líder y coordinación: es la
política que ya tiene el bucket `datos`.

## Archivos

- `js/conexion.js`: sesión, carga y guardado, precios, Maestro, corrida de GitHub. Arranca primero.
- `js/plantilla.js`: la plantilla y sus valores iniciales. `js/paginas.js`: tapa, condiciones, portadas.
- `js/indice.js`: el índice. `js/lista.js`: las hojas de productos, con las excepciones por familia y SKU.
- `js/fotos.js`: qué foto va en cada caja. `js/iconos.js`: el banco de íconos. `js/app.js`: menú y paneles.
- `js/optimizar-pdf.js`: baja el peso del PDF y hace que los links del índice anden en Google Drive.

Al cambiar un `.js` o el `.css`, subir el `?v=` en `index.html` (y el del iframe en `app.js` de la
plataforma si cambia `index.html`).

## Actualización automática

Imita a la de las fichas técnicas. Workflow **«Lista de precios · actualización diaria»**
(`.github/workflows/lista-precios-diaria.yml`) → `automatizacion/ci/actualizar_lista_ci.sh` →
`automatizacion/ci/lista_precios.py`. Lee el Hub y la carpeta de fotos sin contraseña, rehace
`datos/tecnico.json` y publica solo si algo cambió.

**No publica si:** no puede leer el Hub o el Drive; desaparece más de 5% de los SKU, de los datos o de
las fotos; o no hay cambios. Si una carpeta del Drive no se pudo leer, ese día no se quita ninguna foto.
Si la foto de producto de un SKU se borró, se sigue usando la anterior y aparece en «Pendientes de armado».

- **Correrla a mano:** Actualizar datos → HUB y fotos, o GitHub → Actions → Run workflow.
- **Pausarla:** variable del repo `LISTA_MODO` = `prueba`.
- **Caída a propósito:** Run workflow con `permitir_caida`.

El botón usa la función `fichas-github` de Supabase (versión 3 o más). Al cambiar
`plataforma/supabase/functions/fichas-github/index.ts` hay que volver a desplegarla a mano.

## n8n

Flujo **«Hub de marketing · Lista de precios → Drive y Maestro»**, en el proyecto HUB de Marketing. Lo
llama el generador y hace dos cosas:

- **Maestro:** devuelve potencia, marca de driver y material por SKU. El generador muestra qué cambia
  antes de guardarlo.
- **PDF:** «Subir el PDF a Drive» optimiza el PDF exportado y reemplaza el publicado, con el mismo link.
  Queda en la hoja *Log Subida Drive* del Hub. No sube si el PDF no es de la misma lista (N18), pesa
  menos de 3 MB o más de 15,5 MB, tiene menos de 100 páginas, o alguien cambió el publicado mientras tanto.

El permiso sale de la sesión del usuario: n8n le pregunta el rol a Supabase, igual que en las fichas. No
hay claves en el código. **Cuando salga la lista N19**, cambiar el id del archivo en los nodos «Leer el
PDF publicado» y «Reemplazar el PDF».

## Primera vez

1. Desplegar la función `fichas-github` actualizada en Supabase.
2. Entrar a Lista de precios con rol coordinación, líder o admin y subir el **archivo de inicio**
   (privado, no está en el repo). Se hace una sola vez.
3. Publicar en n8n el flujo «Lista de precios → Drive y Maestro».

## Un producto nuevo

El precio entra solo con la planilla, pero su familia hay que sumarla a mano en `datos/catalogo.json`:
el programa que armaba ese archivo se perdió en noviembre de 2026. Mientras tanto figura en
«Pendientes de armado».

## Reglas que el código respeta

- Dato faltante, «N/A» o «-»: se omite. Nunca se completa.
- Las elecciones a mano (fotos, encuadres, portadas, hojas extra, orden, leyendas) no se pisan.
- Los botones llevan a carpetas públicas, en este orden: Ficha, Manual, LDT, CAD, fotos. Sin carpeta, sin botón.
- El índice usa el mismo nombre que el título del producto.
- Íconos, logos y colores salen del banco de Leuk; no se dibujan nuevos.
- «Embutido», nunca «empotrable»; «Colección», nunca «Línea».
