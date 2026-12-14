
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import EditTaskPage from './EditTaskPage'
import NewTaskPage from './NewTaskPage'

const {
  mockGetTask,
  mockUpdateTask,
  mockCreateTask,
  mockUseApi,
  mockNavigate,
  mockToFormValues,
} = vi.hoisted(() => ({
  mockGetTask: vi.fn(),
  mockUpdateTask: vi.fn(),
  mockCreateTask: vi.fn(),
  mockUseApi: vi.fn(),
  mockNavigate: vi.fn(),
  mockToFormValues: vi.fn(),
}))

vi.mock('../api/tasks', () => ({
  getTask: mockGetTask,
  updateTask: mockUpdateTask,
  createTask: mockCreateTask,
}))

vi.mock('../api/useApi', () => ({
  useApi: mockUseApi,
}))

vi.mock('../utils/tasks', () => ({
  toFormValues: mockToFormValues,
}))

vi.mock('../components/TaskForm', () => ({
  default: ({ initialValues, isEdit, submitLabel, onSubmit, onCancel }) => (
    <div>
      <div data-testid="initial-values">{JSON.stringify(initialValues)}</div>
      <div data-testid="edit-mode">{String(Boolean(isEdit))}</div>
      <button onClick={() => onSubmit({ title: 'Updated task' })}>
        {submitLabel}
      </button>
      <button onClick={onCancel}>Cancel form</button>
    </div>
  ),
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

const task = {
  id: 5,
  title: 'Existing task',
  description: 'Task description',
  status: 'Pending',
  priority: 'High',
  dueDate: '2026-12-20T00:00:00Z',
  categoryId: 2,
  assignedToUserId: 3,
}

const renderEditPage = () =>
  render(
    <MemoryRouter initialEntries={['/tasks/5/edit']}>
      <Routes>
        <Route path="/tasks/:id/edit" element={<EditTaskPage />} />
      </Routes>
    </MemoryRouter>,
  )

const renderNewPage = () =>
  render(
    <MemoryRouter initialEntries={['/tasks/new']}>
      <Routes>
        <Route path="/tasks/new" element={<NewTaskPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('EditTaskPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseApi.mockReturnValue({
      data: task,
      error: '',
      loading: false,
    })

    mockToFormValues.mockReturnValue({
      title: 'Existing task',
      description: 'Task description',
    })

    mockUpdateTask.mockResolvedValue(undefined)
  })

  it('renders the page heading', () => {
    renderEditPage()

    expect(
      screen.getByRole('heading', { name: 'Edit task' }),
    ).toBeInTheDocument()
  })

  it('shows loading indicator while task is loading', () => {
    mockUseApi.mockReturnValue({
      data: null,
      error: '',
      loading: true,
    })

    renderEditPage()

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('shows an error and back button when task loading fails', () => {
    mockUseApi.mockReturnValue({
      data: null,
      error: 'Unable to load task.',
      loading: false,
    })

    renderEditPage()

    expect(screen.getByText('Unable to load task.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /back to tasks/i }))

    expect(mockNavigate).toHaveBeenCalledWith('/tasks')
  })

  it('loads task data and renders the edit form', () => {
    renderEditPage()

    expect(mockUseApi).toHaveBeenCalledWith(
      expect.any(Function),
      'edit-task:5',
    )

    expect(mockToFormValues).toHaveBeenCalledWith(task)
    expect(screen.getByTestId('edit-mode')).toHaveTextContent('true')

    expect(
      screen.getByRole('button', { name: 'Save changes' }),
    ).toBeInTheDocument()
  })

  it('updates task and navigates to task details after submission', async () => {
    renderEditPage()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockUpdateTask).toHaveBeenCalledWith('5', {
        title: 'Updated task',
      })
    })

    expect(mockNavigate).toHaveBeenCalledWith('/tasks/5', {
      replace: true,
    })
  })

  it('navigates to task details when edit form is cancelled', () => {
    renderEditPage()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel form' }))

    expect(mockNavigate).toHaveBeenCalledWith('/tasks/5')
  })
})

describe('NewTaskPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCreateTask.mockResolvedValue({ id: 12 })
  })

  it('renders the page heading and create form', () => {
    renderNewPage()

    expect(
      screen.getByRole('heading', { name: 'New task' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Create task' }),
    ).toBeInTheDocument()

    expect(screen.getByTestId('edit-mode')).toHaveTextContent('false')
  })

  it('creates a task and navigates to its details', async () => {
    renderNewPage()

    fireEvent.click(screen.getByRole('button', { name: 'Create task' }))

    await waitFor(() => {
      expect(mockCreateTask).toHaveBeenCalledWith({
        title: 'Updated task',
      })
    })

    expect(mockNavigate).toHaveBeenCalledWith('/tasks/12', {
      replace: true,
    })
  })

  it('navigates to task list when create form is cancelled', () => {
    renderNewPage()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel form' }))

    expect(mockNavigate).toHaveBeenCalledWith('/tasks')
  })

  it('passes initial form values to the create form', () => {
    renderNewPage()

    expect(screen.getByTestId('initial-values')).toHaveTextContent(
      '"title":""',
    )
  })
})
