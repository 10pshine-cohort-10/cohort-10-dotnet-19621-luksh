import { useEffect, useState } from 'react'
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { tokenStorage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { TaskVersionContext } from './TaskVersionContext'

const HUB_URL = '/hubs/tasks'

export function RealtimeProvider({ children }) {
  const { isAuthenticated, sessionVersion } = useAuth()
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined
    }

    const connection = new HubConnectionBuilder()
      .withUrl(HUB_URL, { accessTokenFactory: () => tokenStorage.get() ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build()

    const refresh = () => setVersion((current) => current + 1)

    connection.on('TaskChanged', refresh)
    // Changes made while the connection was down were missed, so refresh once it is back.
    connection.onreconnected(refresh)

    connection.start().catch(() => {
      // Live updates are optional: without a connection the pages simply do not refresh by themselves.
    })

    return () => {
      connection.stop().catch(() => {
        // The connection may already be closed.
      })
    }
  }, [isAuthenticated, sessionVersion])

  return <TaskVersionContext.Provider value={version}>{children}</TaskVersionContext.Provider>
}