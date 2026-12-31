import { createContext } from 'react'

// A counter that goes up every time the server reports a task change.
// Without a provider it stays at 0, so nothing refreshes.
export const TaskVersionContext = createContext(0)