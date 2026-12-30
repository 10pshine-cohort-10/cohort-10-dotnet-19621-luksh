import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { Alert, Snackbar } from '@mui/material'

const NotificationContext = createContext({ notify: () => {} })

export function NotificationProvider({ children }) {
  const [state, setState] = useState({ open: false, message: '', severity: 'success' })

  const notify = useCallback((message, severity = 'success') => {
    setState({ open: true, message, severity })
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