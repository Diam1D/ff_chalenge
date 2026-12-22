import demo from '../../stage-2/context/demo-data.json'

export type Status = 'Draft' | 'Pending' | 'Accepted' | 'Declined' | 'Completed'
export type User = { id: string; name: string }
export type Family = { id: string; name: string }
export type FamilyMember = { id: string; familyId: string; userId: string; role: 'owner' | 'member' }
export type TaskInput = { title: string; due: string; place: string; notes: string }
export type Task = {
  id: string
  familyId: string
  creatorId: string
  assigneeId: string | null
  title: string
  dueAt: string
  place: string
  notes: string
  status: Status
}
type Event = 'draft' | 'assigned' | 'reassigned' | 'accepted' | 'declined' | 'completed'
export type TaskHistory = {
  id: string; taskId: string; memberId: string; event: Event; at: string; assigneeId: string | null
}
export type Notification = {
  id: string; taskId: string; recipientId: string; event: Exclude<Event, 'draft'>; at: string; read: boolean
}
export type State = {
  version: 1
  family: Family | null
  users: User[]
  members: FamilyMember[]
  activeMemberId: string | null
  tasks: Task[]
  history: TaskHistory[]
  notifications: Notification[]
}

export const emptyState: State = {
  version: 1, family: null, users: [], members: [], activeMemberId: null, tasks: [], history: [], notifications: [],
}

export const MAX = { name: 48, title: 90, place: 120, notes: 400 }
export type Issues = Partial<Record<keyof TaskInput, string>>

export function inputIssues(input: TaskInput): Issues {
  const issues: Issues = {}
  if (!input.title.trim() || input.title.trim().length > MAX.title) issues.title = 'Укажите название (до 90 знаков).'
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input.due) || !Number.isFinite(new Date(input.due).valueOf())) {
    issues.due = 'Укажите дату и время.'
  }
  if (!input.place.trim() || input.place.trim().length > MAX.place) issues.place = 'Укажите место (до 120 знаков).'
  if (input.notes.trim().length > MAX.notes) issues.notes = 'Сократите комментарий до 400 знаков.'
  return issues
}

export function memberName(state: State, id: string | null): string {
  const member = state.members.find(item => item.id === id)
  return state.users.find(user => user.id === member?.userId)?.name ?? 'Участник'
}

function nameOf(value: string): string {
  const result = value.trim()
  if (!result || result.length > MAX.name) throw new Error('Введите имя от 1 до 48 знаков.')
  return result
}

function newMember(familyId: string, name: string, role: FamilyMember['role']) {
  const user: User = { id: crypto.randomUUID(), name: nameOf(name) }
  const member: FamilyMember = { id: crypto.randomUUID(), familyId, userId: user.id, role }
  return { user, member }
}

export function createFamily(state: State, name: string, owner: string): State {
  if (state.family) throw new Error('Семья уже создана.')
  const family = { id: crypto.randomUUID(), name: nameOf(name) }
  const { user, member } = newMember(family.id, owner, 'owner')
  return { ...emptyState, family, users: [user], members: [member], activeMemberId: member.id }
}

function activeMember(state: State) {
  const member = state.members.find(item => item.id === state.activeMemberId && item.familyId === state.family?.id)
  if (!member) throw new Error('Выберите участника семьи.')
  return member
}

export function addMember(state: State, name: string): State {
  const actor = activeMember(state)
  if (actor.role !== 'owner') throw new Error('Добавить участника может создатель семьи.')
  const clean = nameOf(name)
  if (state.users.some(user => user.name.toLocaleLowerCase('ru') === clean.toLocaleLowerCase('ru'))) {
    throw new Error('Участник с таким именем уже есть.')
  }
  const { user, member } = newMember(actor.familyId, clean, 'member')
  return { ...state, users: [...state.users, user], members: [...state.members, member] }
}

export function switchMember(state: State, id: string): State {
  if (!state.members.some(member => member.id === id && member.familyId === state.family?.id)) {
    throw new Error('Этот участник недоступен.')
  }
  return { ...state, activeMemberId: id }
}

function findTask(state: State, id: string): Task {
  const task = state.tasks.find(item => item.id === id && item.familyId === state.family?.id)
  if (!task || (task.status === 'Draft' && task.creatorId !== state.activeMemberId)) {
    throw new Error('Поручение недоступно.')
  }
  return task
}

function withEvent(state: State, actor: FamilyMember, task: Task, event: Event, now: Date, notify: string[] = []): State {
  const at = now.toISOString()
  const history: TaskHistory = { id: crypto.randomUUID(), taskId: task.id, memberId: actor.id, event, at, assigneeId: task.assigneeId }
  const notifications: Notification[] = event === 'draft' ? [] : notify.map(recipientId => ({
    id: crypto.randomUUID(), taskId: task.id, recipientId, event, at, read: false,
  }))
  return { ...state, history: [history, ...state.history], notifications: [...notifications, ...state.notifications] }
}

export function createDraft(state: State, input: TaskInput, now = new Date()): { state: State; taskId: string } {
  const actor = activeMember(state)
  if (Object.keys(inputIssues(input)).length) throw new Error('Проверьте поля поручения.')
  const task: Task = {
    id: crypto.randomUUID(), familyId: actor.familyId, creatorId: actor.id, assigneeId: null,
    title: input.title.trim(), dueAt: new Date(input.due).toISOString(), place: input.place.trim(),
    notes: input.notes.trim(), status: 'Draft',
  }
  return { state: withEvent({ ...state, tasks: [task, ...state.tasks] }, actor, task, 'draft', now), taskId: task.id }
}

function changeTask(state: State, task: Task): State {
  return { ...state, tasks: state.tasks.map(item => item.id === task.id ? task : item) }
}

export function assignTask(state: State, id: string, assigneeId: string, now = new Date()): State {
  const actor = activeMember(state)
  const task = findTask(state, id)
  if (task.creatorId !== actor.id || task.status === 'Completed') throw new Error('Назначение недоступно.')
  if (!state.members.some(item => item.id === assigneeId && item.familyId === actor.familyId)
    || assigneeId === actor.id || assigneeId === task.assigneeId) {
    throw new Error('Выберите другого участника семьи.')
  }
  const updated: Task = { ...task, assigneeId, status: 'Pending' }
  const recipients = task.assigneeId ? [assigneeId, task.assigneeId] : [assigneeId]
  return withEvent(changeTask(state, updated), actor, updated, task.assigneeId ? 'reassigned' : 'assigned', now, recipients)
}

export function respond(state: State, id: string, accepted: boolean, now = new Date()): State {
  const actor = activeMember(state)
  const task = findTask(state, id)
  if (task.assigneeId !== actor.id || task.status !== 'Pending') throw new Error('Этот запрос уже недоступен.')
  const updated: Task = { ...task, status: accepted ? 'Accepted' : 'Declined' }
  return withEvent(changeTask(state, updated), actor, updated, accepted ? 'accepted' : 'declined', now, [task.creatorId])
}

export function complete(state: State, id: string, now = new Date()): State {
  const actor = activeMember(state)
  const task = findTask(state, id)
  if (task.assigneeId !== actor.id || task.status !== 'Accepted') throw new Error('Нужно сначала принять поручение.')
  const updated: Task = { ...task, status: 'Completed' }
  return withEvent(changeTask(state, updated), actor, updated, 'completed', now, [task.creatorId])
}

export function markRead(state: State, id: string): State {
  const recipient = activeMember(state).id
  return { ...state, notifications: state.notifications.map(item =>
    item.id === id && item.recipientId === recipient ? { ...item, read: true } : item) }
}

export function visibleTasks(state: State): Task[] {
  return state.tasks.filter(task => task.familyId === state.family?.id
    && (task.status !== 'Draft' || task.creatorId === state.activeMemberId))
}

export function overdue(task: Task, now = Date.now()): boolean {
  return task.status !== 'Completed' && task.status !== 'Draft' && new Date(task.dueAt).valueOf() < now
}

function localDateTime(date: Date): string {
  const local = new Date(date.valueOf() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function demoState(now = new Date()): State {
  const [owner, ...others] = demo.family.members
  let state = createFamily(emptyState, demo.family.name, owner)
  for (const name of others) state = addMember(state, name)
  const members = state.members
  for (const example of demo.tasks) {
    state = switchMember(state, members[example.creator].id)
    const due = localDateTime(new Date(now.valueOf() + example.dueMinutes * 60_000))
    const draft = createDraft(state, { title: example.title, place: example.place, notes: example.notes, due }, now)
    state = assignTask(draft.state, draft.taskId, members[example.assignee].id, now)
    if (example.status !== 'Pending') {
      state = switchMember(state, members[example.assignee].id)
      state = respond(state, draft.taskId, example.status !== 'Declined', now)
      if (example.status === 'Completed') state = complete(state, draft.taskId, now)
    }
  }
  return switchMember(state, members[0].id)
}
