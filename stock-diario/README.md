# Stock diario

Arma el archivo de stock de Leuk (PDF y JPG). Se usa desde la plataforma de marketing:
**Generadores → Stock diario**.

Es la v60 del generador que se trabajaba en un chat de Claude, pasada a la plataforma (v61). Reemplaza
al archivo único `stock-diario.html`, que quedó solo como redirección.

> **Este repo es público.** Nunca subir acá cantidades de stock, precios, estados comerciales, la lista
> de productos sin precio ni los id de las planillas cerradas. Todo eso vive en n8n y Supabase.

## Qué hay en cada lugar

| Dato | De dónde sale | Cómo se actualiza |
|---|---|---|
| Stock | Excel del último mail «Stock Leuk Iluminación», leído por n8n | Solo, al entrar. O a mano en «Personalizar y cargar a mano» |
| Familias y orden | Excel «org familias maestro» más nuevo del Drive y Hub (hoja Base), por n8n | Solo, al entrar |
| Ventiladores | Maestro de ventiladores, por n8n | Solo, al entrar |
| Qué SKU tienen precio | Listas de precios Leuk y Laftdren, por n8n (llega el SKU, no el precio) | Solo, al entrar |
| Estado comercial («hasta agotar stock») | `lista-precios/comercial.json` de Supabase; si no está, la copia de la lista N°18 que guarda n8n | Al cargar precios en el generador de Lista de precios |
| Fotos | `assets/ficha/fotos/`, la copia diaria del Drive; las pocas que no están ahí, directo de Google | Al día siguiente de subirlas al Drive |
| Fotos elegidas, tamaños, cortes y sin precio que se muestran | Supabase, bucket `datos`, `stock-diario/ajustes.json` | Se guardan solos al cambiarlos |
| Última lectura buena de las planillas | Supabase, `stock-diario/fuentes.json` | Sola. Se usa si n8n no responde, y Revisión la marca como «COPIA» |

Guardan para el equipo admin, líder y coordinación: es la política que ya tiene el bucket `datos`. Los
demás roles pueden usar el generador, y sus cambios quedan en su navegador.

`datos/ajustes-inicio.json` son los ajustes del equipo al momento de la migración. Se usan hasta que
alguien con permiso abre el generador por primera vez. `datos/clasificacion.json` es la ubicación de
respaldo para los SKU que no están en el Excel de familias ni en el Hub.

## Archivos

- `js/conexion.js`: sesión, lectura de n8n, copia de respaldo, ajustes compartidos y fotos.
- `js/generador.js`: clasificación, orden, vista previa, Revisión y exportación.
- `js/fuentes.js`: la tipografía que va dentro del PDF. `css/stock.css`: el diseño.

Al cambiar un `.js` o el `.css`, subir el `?v=` en `stock-diario/index.html` (y el del iframe en `app.js`
de la plataforma si cambia `index.html`). Se publica al llegar a `main`.

## n8n

Flujo **«Hub de marketing · Stock diario → datos para la plataforma»**, en el proyecto HUB de Marketing.
Solo lee. Pide la sesión de la plataforma y responde a admin, líder, coordinación y diseño. Cada planilla
se lee por separado: si una falla, las otras llegan igual y Revisión dice cuál falló.

El mail de stock tiene que llegar a la casilla que lee n8n, con el Excel adjunto y «Stock Leuk
Iluminación» en el asunto. Sirve también reenviado.
