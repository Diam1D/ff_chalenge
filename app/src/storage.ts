import { emptyState, type State } from './model'

export const STORAGE_KEY = 'family-relay:demo:v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

export function loadState(storage: Store): State {
  const raw = storage.getItem(STORAGE_KEY)
  if (!raw) return emptyState

  const state = JSON.parse(raw) as State | null
  if (state?.version !== 1 || !Array.isArray(state.tasks) || !Array.isArray(state.members)
    || !Array.isArray(state.users) || !Array.isArray(state.history) || !Array.isArray(state.notifications)
    || (state.family && !state.members.some(member => member.id === state.activeMemberId && member.familyId === state.family?.id))) {
    throw new Error('Сохранённые данные недоступны.')
  }
  return state
}

export function saveState(storage: Store, state: State): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state))
}
