import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { Alert, Snackbar } from '@mui/material'

const NotificationContext = createContext({ notify: () => {} })

export function NotificationProvider({ children }) {
  const [state, setState] = useState({ open: false, message: '', severity: 'success', id: 0 })

  // Every message gets a new id, which becomes the key of the Snackbar. That restarts
  // its auto-hide timer, so a new message always stays visible for its own full duration.
  const notify = useCallback((message, severity = 'success') => {
    setState((current) => ({ open: true, message, severity, id: current.id + 1 }))
  }, [])

  const value = useMemo(() => ({ notify }), [notify])

  const handleClose = (_event, reason) => {
    if (reason === 'clickaway') {
      return
    }

    setState((current) => ({ ...current, open: false }))
  }

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <Snackbar
        key={state.id}
        open={state.open}
        autoHideDuration={4000}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={state.severity} variant="filled" onClose={handleClose} sx={{ width: '100%' }}>
          {state.message}
        </Alert>
      </Snackbar>
    </NotificationContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotification() {
  return useContext(NotificationContext)
}