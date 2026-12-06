// Tests de extremo a extremo del calendario con Playwright y el runner nativo de Node.
// Ejecutar con: npm test
'use strict';

const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
// Fecha fija: domingo 6 de diciembre de 2026, 10:00 en Madrid
const NOW = new Date('2026-12-06T10:00:00+01:00');

let browser;
let context;
let page;
let errors;

async function newPage(ctx = context) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.setFixedTime(NOW);
  await p.goto(URL);
  await p.waitForFunction(() => window.calendar && window.calendar.getEvents().length > 0);
  return p;
}

const dialogOpen = (p = page) => p.evaluate(() => document.getElementById('event-dialog').open);
const eventByTitle = (title, p = page) =>
  p.evaluate((t) => {
    const e = calendar.getEvents().find((ev) => ev.title === t);
    return e && { id: e.id, start: e.startStr, end: e.endStr, allDay: e.allDay, color: e.color, url: e.url };
  }, title);

before(async () => {
  browser = await chromium.launch();
});

after(async () => {
  await browser.close();
});

beforeEach(async () => {
  errors = [];
  context = await browser.newContext({ timezoneId: 'Europe/Madrid', viewport: { width: 1280, height: 900 } });
  page = await newPage();
});

afterEach(async () => {
  await context.close();
  assert.deepEqual(errors, [], 'no debe haber errores de JavaScript');
});

test('muestra los eventos de ejemplo en el mes actual', async () => {
  const count = await page.evaluate(() => {
    const { activeStart, activeEnd } = calendar.view;
    return calendar.getEvents().filter((e) => e.start >= activeStart && e.start < activeEnd).length;
  });
  assert.ok(count >= 4, `se esperaban eventos visibles, hay ${count}`);
});

test('crea un evento con la hora exacta seleccionada', async () => {
  await page.evaluate(() => calendar.changeView('timeGridWeek'));
  await page.evaluate(() => calendar.select('2026-12-02T10:00:00', '2026-12-02T11:00:00'));
  assert.equal(await dialogOpen(), true);
  assert.equal(await page.inputValue('[name=start]'), '2026-12-02T10:00');
  assert.equal(await page.inputValue('[name=end]'), '2026-12-02T11:00');

  await page.fill('[name=title]', 'Reunión de prueba');
  await page.click('[data-action=save]');

  assert.equal(await dialogOpen(), false);
  const ev = await eventByTitle('Reunión de prueba');
  assert.equal(ev.start, '2026-12-02T10:00:00+01:00');
  assert.equal(ev.end, '2026-12-02T11:00:00+01:00');
});

test('valida nombre, URL y fechas', async () => {
  await page.evaluate(() => calendar.select('2026-12-10', '2026-12-11'));
  await page.fill('[name=title]', 'ab');
  await page.fill('[name=url]', 'javascript:alert(1)');
  await page.click('[data-action=save]');

  const messages = await page.$$eval('.field-error', (els) => els.map((e) => e.textContent).filter(Boolean));
  assert.equal(messages.length, 2);
  assert.equal(await dialogOpen(), true);

  await page.fill('[name=title]', 'Nombre válido');
  await page.fill('[name=url]', '');
  await page.fill('[name=end]', '2026-12-09');
  await page.click('[data-action=save]');
  assert.match(await page.textContent('[data-error-for=end]'), /anterior/);
});

test('el botón "Nuevo evento" abre el formulario', async () => {
  await page.getByRole('button', { name: 'Nuevo evento' }).click();
  assert.equal(await dialogOpen(), true);
  assert.equal(await page.inputValue('[name=start]'), '2026-12-06T11:00');
  assert.equal(await page.inputValue('[name=end]'), '2026-12-06T12:00');
});

test('edita un evento y lo convierte en "todo el día"', async () => {
  await page.locator('text=Reunión de equipo').first().click();
  assert.equal(await page.textContent('#event-dialog-title'), 'Editar evento');

  await page.check('[name=allDay]');
  await page.fill('[name=end]', '2026-12-03');
  await page.click('[data-action=save]');

  const ev = await eventByTitle('Reunión de equipo');
  assert.equal(ev.allDay, true);
  assert.equal(ev.start, '2026-12-01');
  assert.equal(ev.end, '2026-12-04'); // fin exclusivo
});

test('elimina un evento tras confirmar', async () => {
  await page.locator('text=Reunión de equipo').first().click();
  page.once('dialog', (d) => d.accept());
  await page.click('[data-action=delete]');
  assert.equal(await eventByTitle('Reunión de equipo'), undefined);
});

test('los eventos de solo lectura no se pueden modificar', async () => {
  await page.locator('text=Festivo (no editable)').first().click();
  assert.equal(await page.textContent('#event-dialog-title'), 'Detalles del evento');
  assert.equal(await page.isHidden('[data-action=save]'), true);
  assert.equal(await page.isHidden('[data-action=delete]'), true);
  assert.equal(await page.isDisabled('[name=title]'), true);
});

test('los eventos con URL no navegan y ofrecen "Abrir enlace"', async () => {
  await page.locator('text=Documentación de FullCalendar').first().click();
  assert.ok(page.url().endsWith('index.html'));
  assert.equal(await page.getAttribute('[data-action=open-url]', 'href'), 'https://fullcalendar.io/docs');
});

test('el tooltip muestra el texto sin interpretar HTML', async () => {
  await page.evaluate(() =>
    calendar.addEvent({ id: 'xss', title: 'XSS', start: '2026-12-08', allDay: true, description: '<img src=x onerror=alert(1)>' })
  );
  await page.locator('text=XSS').first().hover();
  assert.match(await page.textContent('#event-tooltip'), /<img src=x/);
  assert.equal(await page.locator('#event-tooltip img').count(), 0);
});

test('la paleta de colores se puede usar con el teclado', async () => {
  await page.evaluate(() => calendar.select('2026-12-10', '2026-12-11'));
  await page.focus('.swatch[aria-checked=true]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.fill('[name=title]', 'Evento teclado');
  await page.keyboard.press('Enter');
  assert.equal((await eventByTitle('Evento teclado')).color, '#2e7d32');
});

test('los cambios se conservan al recargar', async () => {
  await page.evaluate(() => calendar.addEvent({ id: 'p1', title: 'Persistente', start: '2026-12-15T09:00', end: '2026-12-15T10:00' }));
  await page.reload();
  await page.waitForFunction(() => window.calendar && window.calendar.getEvents().length > 0);
  assert.equal((await eventByTitle('Persistente')).start, '2026-12-15T09:00:00+01:00');
});

test('sincroniza los cambios entre pestañas', async () => {
  const other = await newPage();
  await page.evaluate(() => calendar.addEvent({ id: 's1', title: 'Desde otra pestaña', start: '2026-12-16', allDay: true }));
  await other.waitForFunction(() => !!calendar.getEventById('s1'));

  await other.evaluate(() => calendar.getEventById('s1').remove());
  await page.waitForFunction(() => !calendar.getEventById('s1'));
});

test('alterna el modo oscuro y lo recuerda', async () => {
  assert.equal(await page.evaluate(() => document.documentElement.dataset.colorScheme), 'light');
  await page.getByRole('button', { name: 'Modo oscuro' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.colorScheme), 'dark');
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.colorScheme), 'dark');
});

test('en móvil usa la vista agenda sin desbordar la pantalla', async () => {
  const mobile = await browser.newContext({ timezoneId: 'Europe/Madrid', viewport: { width: 390, height: 800 } });
  try {
    const p = await newPage(mobile);
    assert.equal(await p.evaluate(() => calendar.view.type), 'listWeek');
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    assert.equal(await p.getByRole('button', { name: 'Nuevo evento' }).count(), 1);
  } finally {
    await mobile.close();
  }
});
