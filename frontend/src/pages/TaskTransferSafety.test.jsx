// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../auth/AuthContext', () => ({ useAuth: vi.fn() }))
vi.mock('../api/tasks', () => ({
  getTasks: vi.fn(),
  getCategories: vi.fn(),
  exportTasks: vi.fn(),
  importTasks: vi.fn(),
}))

import { exportTasks, getCategories, getTasks, importTasks } from '../api/tasks'
import { useAuth } from '../auth/AuthContext'
import TaskListPage from './TaskListPage'

let anchorClick

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  localStorage.setItem('token', 'abc')
  useAuth.mockReturnValue({ isAdmin: false, sessionToken: 'abc' })
  getTasks.mockResolvedValue([])
  getCategories.mockResolvedValue([])
  window.URL.createObjectURL = vi.fn(() => 'blob:tasks')
  window.URL.revokeObjectURL = vi.fn()
  anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  anchorClick.mockRestore()
  cleanup()
})

function renderList() {
  return render(
    <MemoryRouter>
      <TaskListPage />
    </MemoryRouter>,
  )
}

function chooseFile(container, file) {
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [file] },
  })
}

const csvFile = () => new File(['Title\nA'], 'tasks.csv', { type: 'text/csv' })

describe('export', () => {
  it('downloads the file and confirms it', async () => {
    exportTasks.mockResolvedValue(new Blob(['x']))
    renderList()

    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }))

    expect(await screen.findByText('Tasks exported successfully.')).toBeTruthy()
    expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(anchorClick).toHaveBeenCalledTimes(1)
  })

  it('does not start when the session cannot be read', async () => {
    renderList()
    const button = await screen.findByRole('button', { name: 'Export CSV' })
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked')
    })

    try {
      fireEvent.click(button)
      expect(
        await screen.findByText('Your session has changed. Please refresh the page and try again.'),
      ).toBeTruthy()
    } finally {
      spy.mockRestore()
    }

    expect(exportTasks).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Export CSV' }).disabled).toBe(false)
  })

  it('does not download when the session changes during the export', async () => {
    exportTasks.mockImplementation(async () => {
      localStorage.removeItem('token')
      return new Blob(['x'])
    })
    renderList()

    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }))

    expect(
      await screen.findByText('Your session changed during export. The CSV was not downloaded.'),
    ).toBeTruthy()
    expect(window.URL.createObjectURL).not.toHaveBeenCalled()
  })
})

describe('import', () => {
  it('opens the file picker from a native button', async () => {
    const pickerClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    renderList()

    const button = await screen.findByRole('button', { name: /import csv/i })
    expect(button.tagName).toBe('BUTTON')

    fireEvent.click(button)

    expect(pickerClick).toHaveBeenCalledTimes(1)
    pickerClick.mockRestore()
  })

  it('rejects a file above 1 MB without uploading it', async () => {
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })

    chooseFile(container, new File([new Uint8Array(1_048_577)], 'big.csv', { type: 'text/csv' }))

    expect(await screen.findByText('CSV file must not exceed 1 MB.')).toBeTruthy()
    expect(importTasks).not.toHaveBeenCalled()
  })

  it('shows the result and the rejected rows', async () => {
    importTasks.mockResolvedValue({
      imported: 2,
      errors: [{ row: 3, message: 'Unknown status' }],
    })
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })

    chooseFile(container, csvFile())

    expect(await screen.findByText('2 task(s) imported successfully. 1 row(s) rejected.')).toBeTruthy()
    expect(screen.getByText('Row 3: Unknown status')).toBeTruthy()
    await waitFor(() => expect(getTasks).toHaveBeenCalledTimes(2))
  })

  it('shows the server message when the file is rejected', async () => {
    importTasks.mockRejectedValue({
      response: { status: 400, data: { message: 'Only .csv files can be imported.' } },
    })
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })

    chooseFile(container, csvFile())

    expect(await screen.findByText('Only .csv files can be imported.')).toBeTruthy()
    expect(getTasks).toHaveBeenCalledTimes(1)
  })

  it('warns that tasks may have been created when the server never answered', async () => {
    importTasks.mockRejectedValue(new Error('Network Error'))
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })

    chooseFile(container, csvFile())

    expect(await screen.findByText(/may already have been created/)).toBeTruthy()
    await waitFor(() => expect(getTasks).toHaveBeenCalledTimes(2))
  })

  it('does not start when the session cannot be read', async () => {
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked')
    })

    try {
      chooseFile(container, csvFile())
      expect(
        await screen.findByText('Your session has changed. Please refresh the page and try again.'),
      ).toBeTruthy()
    } finally {
      spy.mockRestore()
    }

    expect(importTasks).not.toHaveBeenCalled()
  })

  it('ignores the result when the session changes during the import', async () => {
    importTasks.mockImplementation(async () => {
      localStorage.removeItem('token')
      return { imported: 1, errors: [] }
    })
    const { container } = renderList()
    await screen.findByRole('button', { name: /import csv/i })

    chooseFile(container, csvFile())

    expect(
      await screen.findByText('Your session changed during import. Please refresh the page.'),
    ).toBeTruthy()
    expect(getTasks).toHaveBeenCalledTimes(1)
  })
})