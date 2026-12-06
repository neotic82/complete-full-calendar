/**
 * Complete Full Calendar
 * Calendario de eventos con creación, edición, borrado, arrastre y
 * redimensionado. Los eventos se guardan en localStorage.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Configuración
  // ---------------------------------------------------------------------------

  const CONFIG = {
    locale: 'es', // idioma (hay que cargar también vendor/fullcalendar/locales/<idioma>.global.js)
    storageKey: 'complete-full-calendar.events.v1',
    themeKey: 'complete-full-calendar.theme', // 'light' | 'dark' (si no existe, se sigue al sistema)
    slotMinTime: '08:00:00', // primera hora visible en las vistas semana/día
    slotMaxTime: '21:00:00', // última hora visible en las vistas semana/día
    firstDay: 1, // 1 = lunes, 0 = domingo
    colors: ['#0f6cbd', '#00838f', '#2e7d32', '#827717', '#ef6c00', '#c62828', '#ad1457', '#6a1b9a', '#455a64'],
    colorNames: ['Azul', 'Turquesa', 'Verde', 'Oliva', 'Naranja', 'Rojo', 'Frambuesa', 'Morado', 'Gris'],
  };

  const TEXT = {
    newEvent: 'Nuevo evento',
    editEvent: 'Editar evento',
    viewEvent: 'Detalles del evento',
    confirmDelete: (title) => `¿Desea eliminar el evento «${title}»?`,
    confirmReset: '¿Restaurar los eventos de ejemplo? Se perderán los cambios realizados.',
    titleTooShort: 'El nombre debe tener al menos 3 caracteres.',
    invalidUrl: 'Introduzca una URL válida que empiece por http:// o https://',
    startRequired: 'Indique la fecha de inicio.',
    endBeforeStart: 'La fecha de fin no puede ser anterior a la de inicio.',
    start: 'Inicio',
    end: 'Fin',
    description: 'Descripción',
    reset: 'Restaurar ejemplos',
    create: 'Nuevo evento',
    darkMode: 'Modo oscuro',
    lightMode: 'Modo claro',
    storageUnavailable: 'No se pueden guardar los eventos en este navegador; los cambios se perderán al recargar.',
  };

  // ---------------------------------------------------------------------------
  // Utilidades de fechas
  // ---------------------------------------------------------------------------

  const pad = (n) => String(n).padStart(2, '0');

  /** Date -> 'YYYY-MM-DD' en hora local */
  const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  /** Date -> 'YYYY-MM-DDTHH:mm' en hora local (formato de <input type="datetime-local">) */
  const toDateTimeStr = (d) => `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

  /** 'YYYY-MM-DD' o 'YYYY-MM-DDTHH:mm' -> Date local (sin depender del parser de Date) */
  function parseLocal(str) {
    const [datePart, timePart = '00:00'] = str.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    const [hh, mm] = timePart.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm);
  }

  const addDays = (d, days) => {
    const copy = new Date(d);
    copy.setDate(copy.getDate() + days);
    return copy;
  };

  const newId = () =>
    (globalThis.crypto && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  // ---------------------------------------------------------------------------
  // Datos de ejemplo (relativos a la fecha actual para que siempre se vean)
  // ---------------------------------------------------------------------------

  function sampleEvents() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Lunes de la semana actual
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    const day = (offset) => toDateStr(addDays(monday, offset));
    const at = (offset, time) => `${day(offset)}T${time}`;

    return [
      {
        id: 'sample-1',
        title: 'Comunicación y atención al usuario',
        start: day(0),
        end: day(1),
        allDay: true,
        color: CONFIG.colors[0],
        description: 'Inscripción abierta hasta el viernes.',
      },
      {
        id: 'sample-2',
        title: 'Reunión de equipo',
        start: at(1, '09:30'),
        end: at(1, '11:00'),
        color: CONFIG.colors[2],
        description: 'Revisión semanal de objetivos.',
      },
      {
        id: 'sample-3',
        title: 'Curso de primeros auxilios',
        start: day(2),
        end: day(5),
        allDay: true,
        color: CONFIG.colors[5],
        description: 'Horas totales: 15',
      },
      {
        id: 'sample-4',
        title: 'Documentación de FullCalendar',
        start: at(3, '16:00'),
        end: at(3, '17:30'),
        color: CONFIG.colors[7],
        url: 'https://fullcalendar.io/docs',
        description: 'Evento con enlace asociado.',
      },
      {
        id: 'sample-5',
        title: 'Festivo (no editable)',
        start: day(9),
        end: day(10),
        allDay: true,
        color: CONFIG.colors[8],
        editable: false,
        description: 'Este evento es de solo lectura.',
      },
      {
        id: 'sample-6',
        title: 'Alfabetización digital',
        start: at(-5, '10:00'),
        end: at(-5, '13:00'),
        color: CONFIG.colors[4],
      },
    ];
  }

  // ---------------------------------------------------------------------------
  // Persistencia
  // ---------------------------------------------------------------------------

  const storage = {
    available: (() => {
      try {
        const k = '__cfc_test__';
        localStorage.setItem(k, k);
        localStorage.removeItem(k);
        return true;
      } catch {
        return false;
      }
    })(),

    /** Convierte el JSON guardado en un array de eventos (null si no es válido) */
    parse(raw) {
      try {
        const data = raw ? JSON.parse(raw) : null;
        return Array.isArray(data) ? data : null;
      } catch {
        return null;
      }
    },

    load() {
      return this.available ? this.parse(localStorage.getItem(CONFIG.storageKey)) : null;
    },

    save(events) {
      if (!this.available) return;
      try {
        const json = JSON.stringify(events);
        // Evita escrituras innecesarias (y bucles de sincronización entre pestañas)
        if (localStorage.getItem(CONFIG.storageKey) === json) return;
        localStorage.setItem(CONFIG.storageKey, json);
      } catch (err) {
        console.warn('No se pudieron guardar los eventos', err);
      }
    },

    clear() {
      if (this.available) localStorage.removeItem(CONFIG.storageKey);
    },

    getTheme() {
      if (!this.available) return null;
      const theme = localStorage.getItem(CONFIG.themeKey);
      return theme === 'light' || theme === 'dark' ? theme : null;
    },

    setTheme(theme) {
      if (this.available) localStorage.setItem(CONFIG.themeKey, theme);
    },
  };

  // ---------------------------------------------------------------------------
  // Modo claro / oscuro
  // ---------------------------------------------------------------------------

  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  /** Tema activo: el elegido por el usuario o, si no eligió, el del sistema */
  const currentTheme = () => storage.getTheme() || (darkQuery.matches ? 'dark' : 'light');

  function applyTheme() {
    // El atributo en <html> lo usan tanto app.css como la paleta del tema de FullCalendar
    document.documentElement.dataset.colorScheme = currentTheme();
  }

  applyTheme();

  function isEditable(event) {
    return event.startEditable !== false || event.durationEditable !== false;
  }

  function serializeEvent(event) {
    const data = {
      id: event.id,
      title: event.title,
      start: event.startStr,
      allDay: event.allDay,
    };
    if (event.endStr) data.end = event.endStr;
    if (event.url) data.url = event.url;
    if (event.color) data.color = event.color;
    if (event.extendedProps.description) data.description = event.extendedProps.description;
    if (!isEditable(event)) data.editable = false;
    return data;
  }

  // ---------------------------------------------------------------------------
  // Tooltip
  // ---------------------------------------------------------------------------

  const tooltip = document.getElementById('event-tooltip');

  function formatEventRange(event) {
    const dateOpts = { dateStyle: 'long' };
    const dateTimeOpts = { dateStyle: 'long', timeStyle: 'short' };
    const fmt = new Intl.DateTimeFormat(CONFIG.locale, event.allDay ? dateOpts : dateTimeOpts);
    const start = event.start ? fmt.format(event.start) : '';
    let end = '';
    if (event.end) {
      // En eventos de día completo el fin es exclusivo: mostramos el último día incluido
      end = fmt.format(event.allDay ? addDays(event.end, -1) : event.end);
    }
    return { start, end: end !== start ? end : '' };
  }

  function showTooltip(event, jsEvent) {
    const { start, end } = formatEventRange(event);
    const rows = [[TEXT.start, start]];
    if (end) rows.push([TEXT.end, end]);
    if (event.extendedProps.description) rows.push([TEXT.description, event.extendedProps.description]);

    const title = document.createElement('strong');
    title.textContent = event.title;
    const list = document.createElement('dl');
    for (const [label, value] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      list.append(dt, dd);
    }
    tooltip.replaceChildren(title, list);
    tooltip.hidden = false;
    moveTooltip(jsEvent);
  }

  function moveTooltip(jsEvent) {
    if (tooltip.hidden || !jsEvent) return;
    const margin = 14;
    const { innerWidth, innerHeight } = window;
    const rect = tooltip.getBoundingClientRect();
    let x = jsEvent.clientX + margin;
    let y = jsEvent.clientY + margin;
    if (x + rect.width > innerWidth - 8) x = jsEvent.clientX - rect.width - margin;
    if (y + rect.height > innerHeight - 8) y = jsEvent.clientY - rect.height - margin;
    tooltip.style.left = `${Math.max(8, x)}px`;
    tooltip.style.top = `${Math.max(8, y)}px`;
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  document.addEventListener('mousemove', moveTooltip, { passive: true });
  window.addEventListener('scroll', hideTooltip, { passive: true });

  // ---------------------------------------------------------------------------
  // Diálogo de creación / edición
  // ---------------------------------------------------------------------------

  const dialog = document.getElementById('event-dialog');
  const form = document.getElementById('event-form');
  const dialogTitle = document.getElementById('event-dialog-title');
  const fields = {
    title: form.elements.title,
    url: form.elements.url,
    description: form.elements.description,
    allDay: form.elements.allDay,
    start: form.elements.start,
    end: form.elements.end,
  };
  const swatches = form.querySelector('.swatches');
  const deleteButton = form.querySelector('[data-action="delete"]');
  const saveButton = form.querySelector('[data-action="save"]');
  const openUrlLink = form.querySelector('[data-action="open-url"]');

  /** Evento que se está editando (null si se está creando uno nuevo) */
  let currentEvent = null;
  let selectedColor = CONFIG.colors[0];

  // Paleta de colores accesible (radiogroup)
  CONFIG.colors.forEach((color, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.style.background = color;
    button.dataset.color = color;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', CONFIG.colorNames[index] || color);
    button.title = CONFIG.colorNames[index] || color;
    button.addEventListener('click', () => selectColor(color));
    swatches.append(button);
  });

  // Navegación con flechas dentro del grupo de colores (patrón "roving tabindex")
  swatches.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const buttons = [...swatches.children];
    const current = buttons.indexOf(document.activeElement);
    const next = buttons[(current + step + buttons.length) % buttons.length];
    selectColor(next.dataset.color);
    next.focus();
  });

  function selectColor(color) {
    selectedColor = color;
    for (const button of swatches.children) {
      const checked = button.dataset.color.toLowerCase() === String(color).toLowerCase();
      button.setAttribute('aria-checked', String(checked));
      button.tabIndex = checked ? 0 : -1;
    }
  }

  /** Cambia los campos de fecha entre "fecha" y "fecha y hora" conservando el valor */
  function setAllDayMode(allDay) {
    for (const input of [fields.start, fields.end]) {
      const value = input.value;
      input.type = allDay ? 'date' : 'datetime-local';
      if (value) {
        const d = parseLocal(value);
        if (!allDay && !value.includes('T')) d.setHours(input === fields.start ? 9 : 10);
        input.value = allDay ? toDateStr(d) : toDateTimeStr(d);
      }
    }
  }

  fields.allDay.addEventListener('change', () => setAllDayMode(fields.allDay.checked));

  function setDates(start, end, allDay) {
    fields.allDay.checked = allDay;
    fields.start.type = fields.end.type = allDay ? 'date' : 'datetime-local';
    const format = allDay ? toDateStr : toDateTimeStr;
    fields.start.value = start ? format(start) : '';
    // En eventos de día completo FullCalendar usa un fin exclusivo; en el formulario se muestra inclusivo
    const shownEnd = end && allDay ? addDays(end, -1) : end;
    fields.end.value = shownEnd ? format(shownEnd) : '';
  }

  function setReadOnly(readOnly) {
    for (const el of form.querySelectorAll('input, textarea, .swatch')) {
      el.disabled = readOnly;
    }
    saveButton.hidden = readOnly;
    deleteButton.hidden = readOnly || !currentEvent;
  }

  function clearErrors() {
    for (const el of form.querySelectorAll('.field-error')) el.textContent = '';
    for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  }

  function showError(name, message) {
    const target = form.querySelector(`[data-error-for="${name}"]`);
    if (target) target.textContent = message;
    const input = fields[name];
    if (input) input.setAttribute('aria-invalid', 'true');
  }

  function openDialog({ event = null, start = null, end = null, allDay = false } = {}) {
    hideTooltip();
    form.reset();
    clearErrors();
    currentEvent = event;

    if (event) {
      const editable = isEditable(event);
      dialogTitle.textContent = editable ? TEXT.editEvent : TEXT.viewEvent;
      fields.title.value = event.title;
      fields.url.value = event.url || '';
      fields.description.value = event.extendedProps.description || '';
      selectColor(event.color || CONFIG.colors[0]);
      setDates(event.start, event.end, event.allDay);
      setReadOnly(!editable);
    } else {
      dialogTitle.textContent = TEXT.newEvent;
      selectColor(CONFIG.colors[0]);
      setDates(start, end, allDay);
      setReadOnly(false);
    }

    updateOpenUrlLink();
    dialog.showModal();
    if (!fields.title.disabled) fields.title.focus();
  }

  function updateOpenUrlLink() {
    const url = fields.url.value.trim();
    const valid = isHttpUrl(url);
    openUrlLink.hidden = !valid;
    if (valid) openUrlLink.href = url;
    else openUrlLink.removeAttribute('href');
  }

  fields.url.addEventListener('input', updateOpenUrlLink);

  function isHttpUrl(value) {
    if (!value) return false;
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function closeDialog() {
    dialog.close();
  }

  dialog.addEventListener('close', () => {
    currentEvent = null;
    calendar.unselect();
  });

  form.querySelectorAll('[data-action="cancel"]').forEach((b) => b.addEventListener('click', closeDialog));

  deleteButton.addEventListener('click', () => {
    if (currentEvent && confirm(TEXT.confirmDelete(currentEvent.title))) {
      currentEvent.remove();
      closeDialog();
    }
  });

  /** Valida el formulario y devuelve los datos normalizados, o null si hay errores */
  function readForm() {
    clearErrors();
    let valid = true;

    const title = fields.title.value.trim();
    if (title.length < 3) {
      showError('title', TEXT.titleTooShort);
      valid = false;
    }

    const url = fields.url.value.trim();
    if (url && !isHttpUrl(url)) {
      showError('url', TEXT.invalidUrl);
      valid = false;
    }

    const allDay = fields.allDay.checked;
    if (!fields.start.value) {
      showError('end', TEXT.startRequired);
      fields.start.setAttribute('aria-invalid', 'true');
      valid = false;
    }

    let start = null;
    let end = null;
    if (fields.start.value) {
      start = parseLocal(fields.start.value);
      if (fields.end.value) {
        end = parseLocal(fields.end.value);
        if (end < start) {
          showError('end', TEXT.endBeforeStart);
          valid = false;
        }
        if (allDay) end = addDays(end, 1); // fin exclusivo para FullCalendar
      }
    }

    if (!valid) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return null;
    }

    return {
      title,
      url,
      description: fields.description.value.trim(),
      color: selectedColor,
      allDay,
      // Se pasan como cadenas locales para que FullCalendar no aplique conversiones de zona horaria
      start: allDay ? toDateStr(start) : toDateTimeStr(start),
      end: end ? (allDay ? toDateStr(end) : toDateTimeStr(end)) : null,
    };
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = readForm();
    if (!data) return;

    if (currentEvent) {
      const event = currentEvent;
      event.setProp('title', data.title);
      event.setProp('url', data.url);
      event.setProp('color', data.color);
      event.setExtendedProp('description', data.description);
      event.setDates(data.start, data.end, { allDay: data.allDay });
    } else {
      calendar.addEvent({ id: newId(), ...data, end: data.end || undefined });
    }
    closeDialog();
  });

  // ---------------------------------------------------------------------------
  // Calendario
  // ---------------------------------------------------------------------------

  const storedEvents = storage.load();
  if (!storage.available) console.warn(TEXT.storageUnavailable);

  const narrowQuery = window.matchMedia('(max-width: 640px)');

  /** Opciones que dependen del ancho de pantalla */
  const layoutOptions = (narrow) => ({
    headerToolbar: narrow
      ? { left: 'prev,next today', center: 'title', right: 'create' }
      : {
          left: 'prevYear,prev,next,nextYear today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek create',
        },
    footerToolbar: narrow
      ? { left: 'listWeek,dayGridMonth', right: 'theme reset' }
      : { right: 'theme reset' },
    // En pantallas estrechas se usa un título más corto
    titleFormat: narrow ? { month: 'short', day: 'numeric' } : undefined,
  });

  /** Botones personalizados de la barra (se regeneran al cambiar de tema) */
  function buildButtons() {
    const dark = currentTheme() === 'dark';
    return {
      create: {
        text: TEXT.create,
        hint: TEXT.create,
        isPrimary: true,
        click: openCreateDialog,
      },
      reset: {
        text: TEXT.reset,
        hint: TEXT.reset,
        click: () => {
          if (!confirm(TEXT.confirmReset)) return;
          storage.clear();
          calendar.removeAllEvents();
          sampleEvents().forEach((e) => calendar.addEvent(e));
        },
      },
      theme: {
        text: dark ? TEXT.lightMode : TEXT.darkMode,
        hint: dark ? TEXT.lightMode : TEXT.darkMode,
        click: () => {
          storage.setTheme(dark ? 'light' : 'dark');
          applyTheme();
          calendar.setOption('buttons', buildButtons());
        },
      },
    };
  }

  /** Abre el formulario de creación con una hora razonable (botón "Nuevo evento") */
  function openCreateDialog() {
    const now = new Date();
    const base = calendar.getDate();
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const isToday = toDateStr(start) === toDateStr(now);
    start.setHours(isToday ? Math.min(now.getHours() + 1, 23) : 9);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    openDialog({ start, end, allDay: false });
  }

  const calendar = new FullCalendar.Calendar(document.getElementById('calendar'), {
    locale: CONFIG.locale,
    firstDay: CONFIG.firstDay,
    initialView: narrowQuery.matches ? 'listWeek' : 'dayGridMonth',
    ...layoutOptions(narrowQuery.matches),
    buttons: buildButtons(),
    height: 'auto',
    // En la vista agenda los títulos pueden ocupar varias líneas en vez de cortarse
    views: {
      list: {
        listItemEventInnerClass: 'cfc-list-inner',
        listItemEventTitleClass: 'cfc-list-title',
      },
    },
    navLinks: true,
    nowIndicator: true,
    dayMaxEvents: true,
    weekends: true,
    slotMinTime: CONFIG.slotMinTime,
    slotMaxTime: CONFIG.slotMaxTime,
    scrollTime: CONFIG.slotMinTime,
    slotDuration: '00:30:00',
    editable: true,
    selectable: true,
    selectMirror: true,
    events: storedEvents || sampleEvents(),

    // Crear un evento al seleccionar un rango de días u horas
    select(info) {
      // En eventos de día completo el fin es exclusivo; setDates lo convierte a inclusivo
      openDialog({ start: info.start, end: info.end, allDay: info.allDay });
    },

    // Editar o consultar un evento
    eventClick(info) {
      info.jsEvent.preventDefault(); // no navegar a la URL; se ofrece el botón "Abrir enlace"
      openDialog({ event: info.event });
    },

    eventMouseEnter(info) {
      showTooltip(info.event, info.jsEvent);
    },
    eventMouseLeave: hideTooltip,
    eventDragStart: hideTooltip,
    eventResizeStart: hideTooltip,

    // Guardar cada vez que cambia el conjunto de eventos (crear, editar, mover, borrar)
    eventsSet(events) {
      storage.save(events.map(serializeEvent));
    },
  });

  calendar.render();

  // Adaptar la barra de herramientas y la vista al girar o redimensionar la pantalla
  narrowQuery.addEventListener('change', ({ matches }) => {
    const options = layoutOptions(matches);
    for (const [name, value] of Object.entries(options)) calendar.setOption(name, value);
    calendar.changeView(matches ? 'listWeek' : 'dayGridMonth');
  });
  // Seguir el tema del sistema mientras el usuario no haya elegido uno
  darkQuery.addEventListener('change', () => {
    if (storage.getTheme()) return;
    applyTheme();
    calendar.setOption('buttons', buildButtons());
  });

  // Sincronizar los cambios hechos en otras pestañas o ventanas
  window.addEventListener('storage', (e) => {
    if (e.key === CONFIG.themeKey) {
      applyTheme();
      calendar.setOption('buttons', buildButtons());
      return;
    }
    if (e.key !== CONFIG.storageKey && e.key !== null) return;

    // newValue null = se borraron los datos (p. ej. "Restaurar ejemplos" en otra pestaña)
    const events = storage.parse(e.newValue) || sampleEvents();
    const editingId = dialog.open && currentEvent ? currentEvent.id : null;
    hideTooltip();
    calendar.batchRendering(() => {
      calendar.removeAllEvents();
      events.forEach((ev) => calendar.addEvent(ev));
    });
    if (editingId) {
      // Si el evento que se estaba editando se borró en otra pestaña, se cierra el formulario
      currentEvent = calendar.getEventById(editingId);
      if (!currentEvent) closeDialog();
    }
  });

  window.calendar = calendar; // útil para depurar desde la consola
})();
