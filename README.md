# Complete Full Calendar

Calendario de eventos a tamaño completo con arrastrar y soltar, basado en
[FullCalendar 7](https://fullcalendar.io/). Es JavaScript moderno sin jQuery ni
paso de compilación: basta con abrir `index.html` en el navegador.

![Vista mensual](docs/calendar.png)

## Funcionalidades

- Vistas de mes, semana, día y agenda. En pantallas estrechas empieza en la vista agenda
  y la barra se adapta al girar o redimensionar la pantalla.
- **Crear eventos** seleccionando un día o un rango de horas, o con el botón «Nuevo evento»
  (útil en móvil y con teclado).
- **Editar y eliminar** eventos haciendo clic sobre ellos (título, URL,
  comentarios, color, todo el día, inicio y fin).
- **Arrastrar y redimensionar** eventos para cambiar sus fechas.
- **Tooltip** con la información del evento al pasar el ratón.
- Eventos de **solo lectura** (`editable: false`): se pueden consultar pero no modificar.
- Los eventos con URL muestran un botón **«Abrir enlace»** en lugar de navegar directamente.
- Los eventos se **guardan en `localStorage`**, así que se conservan al recargar la página.
  El botón «Restaurar ejemplos» vuelve a cargar los datos de demostración.
- Los cambios se **sincronizan entre pestañas** abiertas del mismo navegador.
- **Modo oscuro**: sigue al sistema por defecto y se puede cambiar con el botón
  «Modo oscuro / Modo claro» (la elección se recuerda).

## Capturas

### Vista semanal con tooltip

Al pasar el ratón por un evento se muestran sus fechas y su descripción.

![Vista semanal con tooltip](docs/week-tooltip.png)

### Crear un evento

Selecciona un rango de horas (o pulsa «Nuevo evento») y rellena el formulario.

![Formulario de nuevo evento](docs/create-event.png)

### Editar o eliminar un evento

Haz clic en un evento para modificarlo o borrarlo.

![Edición de un evento](docs/edit-event.png)

### Vista agenda

Lista de los eventos de la semana.

![Vista agenda](docs/agenda.png)

### Modo oscuro

![Modo oscuro](docs/dark-mode.png)

### Móvil

En pantallas estrechas se abre la vista agenda y la barra de herramientas se compacta.

<img src="docs/mobile.png" alt="Vista en móvil" width="320">

## Uso

```bash
git clone https://github.com/neotic82/complete-full-calendar.git
```

Abre `index.html` directamente en el navegador, o sírvelo con cualquier servidor estático:

```bash
npx serve .
```

## Tests

Tests de extremo a extremo con [Playwright](https://playwright.dev/) y el runner nativo de Node
(`node --test`). Se ejecutan también en GitHub Actions en cada push.

```bash
npm install
npx playwright install chromium
npm test
```

## Estructura

```
index.html          Página y formulario (<dialog>) de creación/edición
css/app.css         Estilos de la aplicación
js/app.js           Lógica: configuración, datos de ejemplo, diálogo, tooltip y persistencia
tests/              Tests de extremo a extremo (Playwright + node:test)
vendor/fullcalendar FullCalendar 7.1.5 (build global minificado), tema "forma" y locale "es"
```

## Configuración

Las opciones principales están en el objeto `CONFIG` al principio de `js/app.js`:

| Opción         | Descripción                                        | Por defecto       |
| -------------- | -------------------------------------------------- | ----------------- |
| `locale`       | Idioma del calendario                              | `'es'`            |
| `firstDay`     | Primer día de la semana (`0` domingo, `1` lunes)   | `1`               |
| `slotMinTime`  | Primera hora visible en las vistas semana/día      | `'08:00:00'`      |
| `slotMaxTime`  | Última hora visible en las vistas semana/día       | `'21:00:00'`      |
| `colors`       | Paleta de colores disponible para los eventos      | 9 colores         |
| `colorNames`   | Nombres accesibles de cada color de la paleta      | Azul, Verde…      |
| `storageKey`   | Clave de `localStorage` donde se guardan los eventos | `complete-full-calendar.events.v1` |
| `themeKey`     | Clave de `localStorage` del tema elegido           | `complete-full-calendar.theme` |

Para cambiar de idioma, copia el locale correspondiente del paquete
[`fullcalendar`](https://www.npmjs.com/package/fullcalendar) (`locales/<idioma>/global.js`)
a `vendor/fullcalendar/locales/`, cárgalo en `index.html` y cambia `CONFIG.locale`.

### Conectar con un servidor

Los eventos se guardan en el navegador. Para guardarlos en un backend, sustituye
el objeto `storage` de `js/app.js` por llamadas `fetch()` a tu API, o usa
`events: '/api/events'` como [fuente JSON](https://fullcalendar.io/docs/events-json-feed)
de FullCalendar.

## Licencia

FullCalendar se distribuye bajo licencia MIT (ver `vendor/fullcalendar/LICENSE.md`).
