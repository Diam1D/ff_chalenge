import { useEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Bell, CalendarDays, Check, ChevronRight, CircleAlert, CircleCheck,
  ClipboardList, Clock, Inbox, MapPin, Plus, Repeat2, Send, UserRound, Users, X,
} from 'lucide-react'
import {
  MAX, addMember, assignTask, complete, createDraft, createFamily, demoState, emptyState,
  inputIssues, markRead, memberName, overdue, respond, switchMember, visibleTasks,
} from './model'
import type { Issues, State, Status, Task, TaskHistory, TaskInput } from './model'
import { loadState, saveState } from './storage'

const tabs = [
  { kind: 'today', label: 'Сегодня', icon: CalendarDays },
  { kind: 'inbox', label: 'Входящие', icon: Inbox },
  { kind: 'family', label: 'Семья', icon: Users },
  { kind: 'notifications', label: 'Уведомления', icon: Bell },
] as const
type Tab = typeof tabs[number]['kind']
type View = { kind: Tab | 'new' } | { kind: 'detail' | 'assign'; id: string }

const statusInfo = {
  Draft: { label: 'Черновик', icon: ClipboardList },
  Pending: { label: 'Ожидает ответа', icon: Clock },
  Accepted: { label: 'Принято', icon: Check },
  Declined: { label: 'Отклонено', icon: X },
  Completed: { label: 'Выполнено', icon: CircleCheck },
}
const eventLabel: Record<TaskHistory['event'], string> = {
  draft: 'Черновик создан', assigned: 'Запрос отправлен', reassigned: 'Поручение переназначено',
  accepted: 'Поручение принято', declined: 'Поручение отклонено', completed: 'Поручение выполнено',
}
const dates = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dateHeading = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' })

function StatusBadge({ status }: { status: Status }) {
  const { label, icon: Icon } = statusInfo[status]
  return <span className={'status status-' + status.toLowerCase()}><Icon size={15} aria-hidden="true" />{label}</span>
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="empty panel"><Inbox size={26} aria-hidden="true" /><div>{children}</div></div>
}

function Back({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button className="text-button back" type="button" onClick={onClick}>
    <ArrowLeft size={18} aria-hidden="true" />{children}
  </button>
}

function TaskList({ tasks, state, open }: { tasks: Task[]; state: State; open: (id: string) => void }) {
  return <ul className="task-list">
    {tasks.map(task => <li key={task.id}>
      <button className="task-card panel" type="button" onClick={() => open(task.id)}>
        <span className="card-icon"><ClipboardList size={20} aria-hidden="true" /></span>
        <span className="task-info">
          <strong>{task.title}</strong>
          <span className="task-meta"><Clock size={14} aria-hidden="true" />{dates.format(new Date(task.dueAt))}</span>
          {task.assigneeId && <span className="task-meta"><UserRound size={14} aria-hidden="true" />{memberName(state, task.assigneeId)}</span>}
          <span className="badges"><StatusBadge status={task.status} />
            {overdue(task) && <span className="status status-late"><CircleAlert size={15} aria-hidden="true" />Просрочено</span>}
          </span>
        </span>
        <ChevronRight className="card-chevron" size={18} aria-hidden="true" />
      </button>
    </li>)}
  </ul>
}

function Today({ state, tasks, open, newTask }: {
  state: State; tasks: Task[]; open: (id: string) => void; newTask: () => void
}) {
  const attention = tasks.filter(task => task.status === 'Draft' || task.status === 'Declined' || overdue(task))
  const active = tasks.filter(task => (task.status === 'Accepted' || task.status === 'Pending') && !overdue(task))
  const done = tasks.filter(task => task.status === 'Completed')
  return <>
    <div className="overview">
      <div>
        <p className="date">{dateHeading.format(new Date())}</p>
        <h1 tabIndex={-1}>Сегодня</h1>
        <p className="muted">Передайте поручение — видно, кто принял и что готово.</p>
      </div>
      <button className="button primary" type="button" onClick={newTask}><Plus size={20} aria-hidden="true" />Новое поручение</button>
    </div>
    {!tasks.length && <Empty>Поручений пока нет. Создайте первое — исполнитель получит запрос.</Empty>}
    {!!attention.length && <section aria-labelledby="attention"><h2 id="attention">Требуют внимания</h2><TaskList tasks={attention} state={state} open={open} /></section>}
    {!!active.length && <section aria-labelledby="active"><h2 id="active">В работе</h2><TaskList tasks={active} state={state} open={open} /></section>}
    {!!done.length && <section aria-labelledby="done"><h2 id="done">Выполнено</h2><TaskList tasks={done} state={state} open={open} /></section>}
  </>
}

function Setup({ create, loadDemo }: { create: (group: string, owner: string) => void; loadDemo: () => void }) {
  const [group, setGroup] = useState('')
  const [owner, setOwner] = useState('')
  return <>
    <header className="page-title"><h1 tabIndex={-1}>Семейная эстафета</h1><p className="muted">Семейные поручения: видно, кто принял и что готово.</p></header>
    <form className="panel form" onSubmit={event => { event.preventDefault(); create(group, owner) }}>
      <label>Название семьи<input value={group} onChange={event => setGroup(event.target.value)} required maxLength={MAX.name} /></label>
      <label>Ваше имя для демо<input value={owner} onChange={event => setOwner(event.target.value)} required maxLength={MAX.name} /></label>
      <button className="button primary" type="submit"><Users size={18} aria-hidden="true" />Создать семью</button>
      <button className="button secondary" type="button" onClick={loadDemo}>Открыть демо с примерами</button>
    </form>
  </>
}

function FamilyView({ state, add }: { state: State; add: (name: string) => boolean }) {
  const [name, setName] = useState('')
  const member = state.members.find(item => item.id === state.activeMemberId)
  return <>
    <header className="page-title"><h1 tabIndex={-1}>Семья</h1><p className="muted">{state.family?.name}</p></header>
    <ul className="member-list panel">
      {state.members.map(item => <li key={item.id}>
        <span className="avatar" aria-hidden="true">{memberName(state, item.id).slice(0, 1)}</span>
        <div><strong>{memberName(state, item.id)}</strong>
          <p className="muted">{item.role === 'owner' ? 'Создатель семьи' : 'Участник'}</p></div>
      </li>)}
    </ul>
    {state.members.length === 1 && <Empty>Чтобы передать поручение, добавьте ещё одного участника.</Empty>}
    {member?.role === 'owner' && <form className="panel form" onSubmit={event => {
      event.preventDefault()
      if (add(name)) setName('')
    }}>
      <label>Имя участника<input required maxLength={MAX.name} value={name} onChange={event => setName(event.target.value)} /></label>
      <button className="button primary" type="submit"><Plus size={18} aria-hidden="true" />Добавить участника</button>
    </form>}
  </>
}

const blankInput: TaskInput = { title: '', due: '', place: '', notes: '' }

function NewTask({ save, back }: {
  save: (input: TaskInput, select: boolean) => void; back: () => void
}) {
  const [input, setInput] = useState(blankInput)
  const [issues, setIssues] = useState<Issues>({})
  function update(field: keyof TaskInput, value: string) {
    setInput({ ...input, [field]: value })
    setIssues({ ...issues, [field]: undefined })
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const errors = inputIssues(input)
    setIssues(errors)
    const first = Object.keys(errors)[0]
    if (first) {
      document.getElementById('field-' + first)?.focus()
      return
    }
    const source = (event.nativeEvent as SubmitEvent).submitter
    save(input, source?.getAttribute('data-action') !== 'draft')
  }
  function field(name: keyof TaskInput) {
    return { id: 'field-' + name, value: input[name], 'aria-invalid': Boolean(issues[name]),
      'aria-describedby': issues[name] ? 'issue-' + name : undefined }
  }
  function issue(name: keyof TaskInput) {
    return issues[name] && <small className="field-error" id={'issue-' + name}>{issues[name]}</small>
  }
  return <>
    <Back onClick={back}>Сегодня</Back>
    <header className="page-title"><h1 tabIndex={-1}>Новое поручение</h1><p className="muted">Укажите, что сделать, когда и где.</p></header>
    <form className="panel form" onSubmit={submit} noValidate>
      <div><label>Название<input {...field('title')} required maxLength={MAX.title} placeholder="Например, забрать материалы" onChange={event => update('title', event.target.value)} /></label>{issue('title')}</div>
      <div><label>Срок<input {...field('due')} required type="datetime-local" onChange={event => update('due', event.target.value)} /></label>{issue('due')}</div>
      <div><label>Место<input {...field('place')} required maxLength={MAX.place} placeholder="Где нужно быть" onChange={event => update('place', event.target.value)} /></label>{issue('place')}</div>
      <div><label>Комментарий <span className="muted">(необязательно)</span>
        <textarea {...field('notes')} maxLength={MAX.notes} rows={3} onChange={event => update('notes', event.target.value)} />
      </label>{issue('notes')}</div>
      <button className="button primary" type="submit">Выбрать исполнителя<ArrowRight size={18} aria-hidden="true" /></button>
      <button className="button secondary" type="submit" data-action="draft">Сохранить черновик</button>
    </form>
  </>
}

function Assign({ state, task, send, back, toFamily }: {
  state: State; task: Task; send: (id: string) => void; back: () => void; toFamily: () => void
}) {
  const [selected, setSelected] = useState('')
  const candidates = state.members.filter(member => member.familyId === task.familyId
    && member.id !== task.creatorId && member.id !== task.assigneeId)
  return <>
    <Back onClick={back}>К поручению</Back>
    <header className="page-title"><h1 tabIndex={-1}>Выбор исполнителя</h1><p className="muted">{task.title}</p></header>
    {!candidates.length ? <>
      <Empty>Нет другого участника для передачи. Добавьте участника семьи.</Empty>
      <button className="button primary" type="button" onClick={toFamily}>Перейти в семью</button>
    </> : <form className="panel form" onSubmit={event => { event.preventDefault(); send(selected) }}>
      <fieldset>
        <legend>Кому отправить запрос</legend>
        {candidates.map(member => <label className="choice" key={member.id}>
          <input name="assignee" required type="radio" value={member.id} checked={selected === member.id}
            onChange={() => setSelected(member.id)} />
          <span className="avatar" aria-hidden="true">{memberName(state, member.id).slice(0, 1)}</span>
          {memberName(state, member.id)}
        </label>)}
      </fieldset>
      <button className="button primary" type="submit"><Send size={18} aria-hidden="true" />Отправить запрос</button>
    </form>}
  </>
}

function Details({ state, task, back, pick, answer, finish }: {
  state: State; task: Task; back: () => void; pick: () => void; answer: (yes: boolean) => void; finish: () => void
}) {
  const isAssignee = task.assigneeId === state.activeMemberId
  const isCreator = task.creatorId === state.activeMemberId
  return <>
    <Back onClick={back}>К списку</Back>
    <header className="page-title"><h1 tabIndex={-1}>{task.title}</h1>
      <div className="badges">
        <StatusBadge status={task.status} />
        {overdue(task) && <span className="status status-late"><CircleAlert size={15} aria-hidden="true" />Просрочено</span>}
      </div>
    </header>
    <dl className="panel facts">
      <dt><Clock size={17} aria-hidden="true" />Срок</dt><dd>{dates.format(new Date(task.dueAt))}</dd>
      <dt><MapPin size={17} aria-hidden="true" />Место</dt><dd>{task.place}</dd>
      <dt><UserRound size={17} aria-hidden="true" />Инициатор</dt><dd>{memberName(state, task.creatorId)}</dd>
      <dt><Users size={17} aria-hidden="true" />{task.status === 'Pending' || task.status === 'Declined' ? 'Запрос для' : 'Исполнитель'}</dt>
      <dd>{task.assigneeId ? memberName(state, task.assigneeId) : 'Не назначен'}</dd>
      {task.notes && <><dt><ClipboardList size={17} aria-hidden="true" />Комментарий</dt><dd>{task.notes}</dd></>}
    </dl>
    {task.status === 'Pending' && <p className="muted">Ответственность появится, когда исполнитель примет запрос.</p>}
    {isAssignee && task.status === 'Pending' && <div className="actions">
      <button className="button primary" type="button" onClick={() => answer(true)}><Check size={18} aria-hidden="true" />Принять поручение</button>
      <button className="button secondary" type="button" onClick={() => answer(false)}>Отклонить</button>
    </div>}
    {isAssignee && task.status === 'Accepted' && <button className="button primary" type="button" onClick={finish}>
      <Check size={18} aria-hidden="true" />Отметить выполнение
    </button>}
    {isCreator && task.status !== 'Completed' && <button className={'button ' + (task.status === 'Pending' ? 'secondary' : 'primary')} type="button" onClick={pick}>
      <Repeat2 size={18} aria-hidden="true" />{task.status === 'Draft' ? 'Выбрать исполнителя' : 'Назначить замену'}
    </button>}
    <section aria-labelledby="history">
      <h2 id="history">История поручения</h2>
      <ol className="history panel">
        {state.history.filter(item => item.taskId === task.id).map(item => <li key={item.id}>
          <strong>{eventLabel[item.event]}</strong>
          <span className="muted">{memberName(state, item.memberId)} · {dates.format(new Date(item.at))}</span>
        </li>)}
      </ol>
    </section>
  </>
}

function InboxView({ state, tasks, open }: { state: State; tasks: Task[]; open: (id: string) => void }) {
  const requests = tasks.filter(task => task.status === 'Pending' && task.assigneeId === state.activeMemberId)
  return <>
    <header className="page-title"><h1 tabIndex={-1}>Входящие</h1><p className="muted">Запросы, которые ждут вашего ответа.</p></header>
    {requests.length ? <TaskList tasks={requests} state={state} open={open} /> : <Empty>Входящих запросов пока нет. Когда вам передадут поручение, оно появится здесь.</Empty>}
  </>
}

function NotificationsView({ state, tasks, open }: {
  state: State; tasks: Task[]; open: (taskId: string, notificationId: string) => void
}) {
  const notifications = state.notifications.filter(item => item.recipientId === state.activeMemberId)
  return <>
    <header className="page-title"><h1 tabIndex={-1}>Уведомления</h1><p className="muted">Запросы, ответы и изменения поручений.</p></header>
    {notifications.length ? <ul className="task-list">
      {notifications.map(item => {
        const task = tasks.find(taskItem => taskItem.id === item.taskId)
        return task && <li key={item.id}>
          <button className="task-card panel" type="button" onClick={() => open(task.id, item.id)}>
            <span className="card-icon"><Bell size={20} aria-hidden="true" /></span>
            <span className="task-info">
              <strong>{eventLabel[item.event]}</strong><span>{task.title}</span>
              <small className="muted">{dates.format(new Date(item.at))}{item.read ? '' : ' · Новое'}</small>
            </span><ChevronRight className="card-chevron" size={18} aria-hidden="true" />
          </button>
        </li>
      })}
    </ul> : <Empty>Уведомлений пока нет.</Empty>}
  </>
}

function initialState() {
  try {
    return { state: loadState(window.localStorage), unavailable: false }
  } catch {
    return { state: emptyState, unavailable: true }
  }
}

export function App() {
  const [initial] = useState(initialState)
  const [state, setState] = useState(initial.state)
  const [view, setView] = useState<View>({ kind: 'today' })
  const [returnTab, setReturnTab] = useState<Tab>('today')
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    main.current?.querySelector('h1')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [view])

  function changeView(next: View) {
    setFeedback(null)
    setView(next)
  }

  function commit(operation: () => State, message?: string): boolean {
    let next: State
    try {
      next = operation()
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Действие недоступно.' })
      return false
    }
    try {
      saveState(window.localStorage, next)
    } catch {
      setFeedback({ type: 'error', text: 'Не удалось сохранить изменения. Данные на экране прежние. Повторите попытку.' })
      return false
    }
    setState(next)
    setFeedback(message ? { type: 'success', text: message } : null)
    return true
  }

  function open(id: string, from: Tab) {
    setReturnTab(from)
    changeView({ kind: 'detail', id })
  }

  const tasks = visibleTasks(state)
  const selected = 'id' in view ? tasks.find(task => task.id === view.id) : undefined
  const unread = state.notifications.filter(item => !item.read && item.recipientId === state.activeMemberId).length
  let content: ReactNode

  if (initial.unavailable) {
    content = <section className="panel form"><h1 tabIndex={-1}>Хранилище недоступно</h1>
      <p>Проверьте доступ к данным сайта в настройках браузера и повторите загрузку.</p>
      <button className="button primary" type="button" onClick={() => window.location.reload()}>Повторить загрузку</button>
    </section>
  } else if (!state.family) {
    content = <Setup create={(group, owner) => commit(() => createFamily(state, group, owner), 'Семья создана.')}
      loadDemo={() => commit(() => demoState())} />
  } else {
    switch (view.kind) {
      case 'today':
        content = <Today state={state} tasks={tasks} open={id => open(id, 'today')} newTask={() => changeView({ kind: 'new' })} />
        break
      case 'family':
        content = <FamilyView state={state} add={name => commit(() => addMember(state, name), 'Участник добавлен.')} />
        break
      case 'inbox':
        content = <InboxView state={state} tasks={tasks} open={id => open(id, 'inbox')} />
        break
      case 'notifications':
        content = <NotificationsView state={state} tasks={tasks} open={(taskId, notificationId) => {
          if (commit(() => markRead(state, notificationId))) open(taskId, 'notifications')
        }} />
        break
      case 'new':
        content = <NewTask back={() => changeView({ kind: 'today' })} save={(input, select) => {
          let id = ''
          const saved = commit(() => {
            const next = createDraft(state, input)
            id = next.taskId
            return next.state
          }, select ? undefined : 'Черновик сохранён.')
          if (saved) {
            setReturnTab('today')
            setView({ kind: select ? 'assign' : 'detail', id })
          }
        }} />
        break
      case 'assign':
        if (selected) content = <Assign key={selected.id} task={selected} state={state}
          back={() => changeView({ kind: 'detail', id: selected.id })}
          toFamily={() => changeView({ kind: 'family' })}
          send={id => {
            if (commit(() => assignTask(state, selected.id, id), 'Запрос отправлен.')) setView({ kind: 'detail', id: selected.id })
          }} />
        break
      case 'detail':
        if (selected) content = <Details state={state} task={selected}
          back={() => changeView({ kind: returnTab })}
          pick={() => changeView({ kind: 'assign', id: selected.id })}
          answer={yes => commit(() => respond(state, selected.id, yes), yes ? 'Поручение принято.' : 'Поручение отклонено.')}
          finish={() => commit(() => complete(state, selected.id), 'Выполнение подтверждено.')} />
        break
    }
  }

  function ignoreDoubleClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.detail > 1 && (event.target as HTMLElement).closest('button')) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return <div onClickCapture={ignoreDoubleClick}>
    <a className="skip-link" href="#main">К содержимому</a>
    <header className="top">
      <div className="top-inner">
        <div className="brand"><span className="brand-icon"><Repeat2 size={23} aria-hidden="true" /></span>
          <span>Family Relay</span></div>
        {state.family && <label className="persona">
          <span className="sr-only">Участник демо</span>
          <select value={state.activeMemberId ?? ''} onChange={event => {
            if (commit(() => switchMember(state, event.target.value))) changeView({ kind: 'today' })
          }}>
            {state.members.map(member => <option key={member.id} value={member.id}>{memberName(state, member.id)}</option>)}
          </select>
        </label>}
      </div>
    </header>
    <div className="shell">
      <div className="demo-note"><span>Демо-режим</span> Данные хранятся в этом браузере.{state.family && ' Сменить участника можно вверху.'} Используйте вымышленные данные.</div>
      {!online && <p className="connection" role="status">Нет сети. Открытое демо продолжает работать локально.</p>}
      <main ref={main} id="main" tabIndex={-1}>
        {feedback && <p className={'feedback ' + feedback.type} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
        {content ?? <Empty>Поручение недоступно. Вернитесь к списку через навигацию.</Empty>}
      </main>
      {state.family && <nav className="tabs" aria-label="Разделы Family Relay">
        {tabs.map(({ kind, label, icon: Icon }) => <button className="tab" type="button" key={kind}
          aria-current={view.kind === kind ? 'page' : undefined} onClick={() => changeView({ kind })}>
          <span className="tab-icon"><Icon size={20} aria-hidden="true" />{kind === 'notifications' && unread > 0 && <span className="unread" />}</span>
          {label}{kind === 'notifications' && unread > 0 && <span className="sr-only">{' · непрочитанных: ' + unread}</span>}
        </button>)}
      </nav>}
    </div>
  </div>
}
