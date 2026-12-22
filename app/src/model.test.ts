import { describe, expect, it } from 'vitest'
import {
  addMember, assignTask, complete, createDraft, createFamily, emptyState, inputIssues,
  markRead, overdue, respond, switchMember, visibleTasks,
} from './model'
import { loadState, saveState, STORAGE_KEY } from './storage'

const input = { title: 'Тестовое поручение', due: '2030-05-20T18:00', place: 'Учебный зал', notes: '' }

function household() {
  let state = createFamily(emptyState, 'Демо', 'Первый')
  state = addMember(state, 'Второй')
  state = addMember(state, 'Третий')
  const [owner, second, third] = state.members
  const draft = createDraft(state, input)
  return { state: draft.state, id: draft.taskId, owner: owner.id, second: second.id, third: third.id }
}

describe('передача ответственности', () => {
  it('создаёт семейную группу и требует уникальные имена и роль создателя', () => {
    const { state, second } = household()
    expect(state.members).toHaveLength(3)
    expect(() => addMember(state, ' второй ')).toThrow('уже есть')
    expect(() => addMember(switchMember(state, second), 'Четвёртый')).toThrow('создатель')
    expect(() => createFamily(state, 'Другая семья', 'Первый')).toThrow('уже создана')
  })

  it('валидирует обязательные поля, скрывает чужой черновик и блокирует постороннего исполнителя', () => {
    const { state, id, second } = household()
    expect(Object.keys(inputIssues({ title: ' ', due: '', place: '', notes: '' }))).toEqual(['title', 'due', 'place'])
    expect(visibleTasks(switchMember(state, second))).toHaveLength(0)
    expect(() => assignTask(state, id, 'unknown-member')).toThrow('другого участника')
    expect(() => createDraft(emptyState, input)).toThrow('участника семьи')
  })

  it('даёт принять и завершить поручение только назначенному участнику', () => {
    const { state, id, second, third } = household()
    const pending = assignTask(state, id, second)
    expect(pending.tasks[0].status).toBe('Pending')
    expect(pending.notifications[0]).toMatchObject({ recipientId: second, read: false })
    expect(() => respond(switchMember(pending, third), id, true)).toThrow('недоступен')
    expect(() => complete(switchMember(pending, second), id)).toThrow('принять')
    const accepted = respond(switchMember(pending, second), id, true)
    const completed = complete(accepted, id)
    expect(completed.tasks[0].status).toBe('Completed')
    expect(completed.history.map(event => event.event)).toEqual(['completed', 'accepted', 'assigned', 'draft'])
    expect(() => complete(completed, id)).toThrow('принять')
  })

  it('требует нового согласия после отказа и выбора замены', () => {
    const { state, id, owner, second, third } = household()
    const pending = assignTask(state, id, second)
    const declined = respond(switchMember(pending, second), id, false)
    expect(declined.tasks[0].status).toBe('Declined')
    const replacement = assignTask(switchMember(declined, owner), id, third)
    expect(replacement.tasks[0]).toMatchObject({ assigneeId: third, status: 'Pending' })
    expect(() => respond(switchMember(replacement, second), id, true)).toThrow('недоступен')
    expect(() => complete(switchMember(replacement, third), id)).toThrow('принять')
    const accepted = respond(switchMember(replacement, third), id, true)
    expect(complete(accepted, id).tasks[0].status).toBe('Completed')
  })

  it('снимает прежнее согласие при замене принятого поручения', () => {
    const { state, id, owner, second, third } = household()
    const accepted = respond(switchMember(assignTask(state, id, second), second), id, true)
    const replacement = assignTask(switchMember(accepted, owner), id, third)
    expect(replacement.tasks[0].status).toBe('Pending')
    expect(() => complete(switchMember(replacement, second), id)).toThrow()
    expect(replacement.notifications.slice(0, 2).map(item => item.recipientId)).toEqual([third, second])
  })

  it('считает просрочку отдельно от статуса и защищает отметку уведомления', () => {
    const { state, id, second } = household()
    const pending = assignTask(state, id, second)
    expect(overdue(pending.tasks[0], Date.parse('2040-01-01'))).toBe(true)
    expect(pending.tasks[0].status).toBe('Pending')
    const notice = pending.notifications[0]
    expect(markRead(pending, notice.id).notifications[0].read).toBe(false)
    expect(markRead(switchMember(pending, second), notice.id).notifications[0].read).toBe(true)
  })
})

describe('локальное хранилище', () => {
  it('сохраняет состояние целиком и загружает после перезапуска', () => {
    const { state } = household()
    const memory = new Map<string, string>()
    const storage = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value) } }
    expect(loadState(storage)).toEqual(emptyState)
    saveState(storage, state)
    expect(loadState(storage)).toEqual(state)
    expect(memory.has(STORAGE_KEY)).toBe(true)
  })

  it('сообщает об ошибке записи или повреждённых данных', () => {
    const storage = { getItem: () => '{"version":0}', setItem: () => { throw new Error('disk') } }
    expect(() => loadState(storage)).toThrow('недоступны')
    expect(() => saveState(storage, emptyState)).toThrow('disk')
  })
})
