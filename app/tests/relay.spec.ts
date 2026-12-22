import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const fixtureTask = 'Забрать ребёнка с занятий'
const testTask = 'Забрать демонстрационную коробку'
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name })
const taskCard = (page: Page, title: string) => page.getByRole('button').filter({ has: page.getByText(title, { exact: true }) })
const chooseMember = (page: Page, label: string) => page.getByLabel('Участник демо').selectOption({ label })
async function loadDemo(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Открыть демо с примерами' }).click()
  await expect(page.getByRole('heading', { name: 'Сегодня' })).toBeVisible()
}

async function fillTask(page: Page) {
  await page.getByRole('button', { name: 'Новое поручение' }).click()
  await page.getByLabel('Название', { exact: true }).fill(testTask)
  await page.getByLabel('Срок', { exact: true }).fill('2035-05-22T17:00')
  await page.getByLabel('Место', { exact: true }).fill('Учебная мастерская')
}

test('создаёт группу и участника, передаёт и завершает поручение, сохраняет результат', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Демо-режим')).toBeVisible()
  await page.getByLabel('Название семьи').fill('Пример семьи')
  await page.getByLabel('Ваше имя для демо').fill('Участник А')
  await page.getByRole('button', { name: 'Создать семью' }).click()
  await expect(page.getByText('Поручений пока нет.')).toBeVisible()
  await tab(page, 'Семья').click()
  await expect(page.getByText('добавьте ещё одного участника')).toBeVisible()
  await tab(page, 'Сегодня').click()
  await fillTask(page)
  await page.getByRole('button', { name: 'Выбрать исполнителя' }).click()
  await expect(page.getByText('Нет другого участника')).toBeVisible()
  await page.getByRole('button', { name: 'Перейти в семью' }).click()
  await page.getByLabel('Имя участника').fill('Участник Б')
  await page.getByRole('button', { name: 'Добавить участника' }).click()
  await tab(page, 'Сегодня').click()
  await taskCard(page, testTask).click()
  await expect(page.getByText('Учебная мастерская')).toBeVisible()
  await expect(page.getByText(/22 мая.*17:00/)).toBeVisible()
  await expect(page.getByText('Черновик', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Выбрать исполнителя' }).click()
  await page.getByRole('radio', { name: 'Участник Б' }).check()
  await page.getByRole('button', { name: 'Отправить запрос' }).click()
  await expect(page.getByText('Ожидает ответа')).toBeVisible()
  await chooseMember(page, 'Участник Б')
  await tab(page, 'Уведомления').click()
  await expect(page.getByText('Запрос отправлен', { exact: true })).toBeVisible()
  await tab(page, 'Входящие').click()
  await taskCard(page, testTask).click()
  await page.getByRole('button', { name: 'Принять поручение' }).click()
  await chooseMember(page, 'Участник А')
  await taskCard(page, testTask).click()
  await expect(page.getByText('Принято', { exact: true })).toBeVisible()
  await chooseMember(page, 'Участник Б')
  await taskCard(page, testTask).click()
  await page.getByRole('button', { name: 'Отметить выполнение' }).click()
  await chooseMember(page, 'Участник А')
  await page.reload()
  await taskCard(page, testTask).click()
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'История поручения' })).toBeVisible()
})

test('отказ и переназначение отправляют новый запрос', async ({ page }) => {
  await loadDemo(page)
  await chooseMember(page, 'Лев')
  await tab(page, 'Входящие').click()
  await taskCard(page, fixtureTask).click()
  await page.getByRole('button', { name: 'Отклонить', exact: true }).click()
  await chooseMember(page, 'Мира')
  await taskCard(page, fixtureTask).click()
  await expect(page.getByText('Отклонено', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Назначить замену' }).click()
  await page.getByRole('radio', { name: 'Ника' }).check()
  await page.getByRole('button', { name: 'Отправить запрос' }).click()
  await expect(page.getByText('Ожидает ответа', { exact: true })).toBeVisible()
  await chooseMember(page, 'Лев')
  await tab(page, 'Входящие').click()
  await expect(page.getByText('Входящих запросов пока нет.')).toBeVisible()
  await chooseMember(page, 'Ника')
  await tab(page, 'Входящие').click()
  await taskCard(page, fixtureTask).click()
  await expect(page.getByRole('button', { name: 'Отметить выполнение' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Принять поручение' }).click()
  await page.getByRole('button', { name: 'Отметить выполнение' }).click()
  await chooseMember(page, 'Мира')
  await taskCard(page, fixtureTask).click()
  await expect(page.getByText('Выполнено', { exact: true })).toBeVisible()
})

test('проверяет поля и не показывает успех при отказе записи', async ({ page }) => {
  await loadDemo(page)
  await page.getByRole('button', { name: 'Новое поручение' }).click()
  await page.getByRole('button', { name: 'Выбрать исполнителя' }).click()
  await expect(page.getByText('Укажите название (до 90 знаков).')).toBeVisible()
  await expect(page.getByText('Укажите дату и время.')).toBeVisible()
  await expect(page.getByText('Укажите место (до 120 знаков).')).toBeVisible()
  await expect(page.getByLabel('Название', { exact: true })).toBeFocused()
  await page.getByLabel('Название', { exact: true }).fill(testTask)
  await page.getByLabel('Срок', { exact: true }).fill('2035-05-22T17:00')
  await page.getByLabel('Место', { exact: true }).fill('Учебная мастерская')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError') }
  })
  await page.getByRole('button', { name: 'Сохранить черновик' }).click()
  await expect(page.getByRole('alert')).toContainText('Не удалось сохранить')
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue(testTask)
  await page.reload()
  await expect(taskCard(page, testTask)).toHaveCount(0)
})

test('показывает просрочку, сохраняет изменения без сети и отображает их после загрузки', async ({ page, context }) => {
  await loadDemo(page)
  await expect(page.getByText('Просрочено', { exact: true })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('Нет сети.')).toBeVisible()
  await fillTask(page)
  await page.getByRole('button', { name: 'Сохранить черновик' }).click()
  await expect(page.getByText('Черновик сохранён.')).toBeVisible()
  await context.setOffline(false)
  await page.reload()
  await expect(taskCard(page, testTask)).toBeVisible()
})

test('показывает блокирующее сообщение для повреждённого хранилища', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('family-relay:demo:v1', '{ошибка'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Хранилище недоступно' })).toBeVisible()
})

for (const width of [320, 390, 768]) {
  test('все семь экранов без горизонтальной прокрутки на ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.clock.setFixedTime(new Date('2030-05-22T12:00:00'))
    const screenshots = process.env.FR_SCREENSHOTS === '1' && width === 390
    const directory = resolve('../stage-2/reports/screenshots')
    if (screenshots) await mkdir(directory, { recursive: true })
    async function check(file: string, heading: string) {
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
      const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
      expect(dimensions[0]).toBeLessThanOrEqual(dimensions[1])
      if (screenshots) {
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: resolve(directory, file + '.png'), animations: 'disabled' })
      }
    }

    await loadDemo(page)
    await check('01-today', 'Сегодня')
    await page.getByRole('button', { name: 'Новое поручение' }).click()
    await check('02-new-task', 'Новое поручение')
    await tab(page, 'Сегодня').click()
    await taskCard(page, fixtureTask).click()
    await check('03-task-details', fixtureTask)
    await page.getByRole('button', { name: 'Назначить замену' }).click()
    await check('05-assignee', 'Выбор исполнителя')
    await chooseMember(page, 'Лев')
    await tab(page, 'Входящие').click()
    await check('04-inbox', 'Входящие')
    await tab(page, 'Семья').click()
    await check('06-family', 'Семья')
    await tab(page, 'Уведомления').click()
    await check('07-notifications', 'Уведомления')
    await expect(page.getByRole('navigation').getByRole('button', { name: 'Сегодня' })).toBeVisible()
  })
}

test('поддерживает клавиатурную навигацию и кнопку перехода к форме', async ({ page }) => {
  await loadDemo(page)
  await page.getByRole('button', { name: 'Новое поручение' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Новое поручение' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Название', { exact: true })).toBeFocused()
})
