
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TaskForm from './TaskForm'

const mocks = vi.hoisted(() => ({
  isAdmin: false,
  useApi: vi.fn(),
  getCategories: vi.fn(),
  getUsers: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ isAdmin: mocks.isAdmin }),
}))

vi.mock('../api/useApi', () => ({
  useApi: mocks.useApi,
}))

vi.mock('../api/tasks', () => ({
  getCategories: mocks.getCategories,
}))

vi.mock('../api/users', () => ({
  getUsers: mocks.getUsers,
}))

const initialValues = {
  title: '',
  description: '',
  status: 'Pending',
  priority: 'Medium',
  dueDate: '',
  categoryId: '',
  assignedToUserId: '',
}

describe('TaskForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isAdmin = false
    mocks.useApi.mockImplementation((fetcher) => ({
      data: fetcher === mocks.getCategories
        ? [{ id: 1, name: 'Work' }]
        : [],
      error: '',
      loading: false,
    }))
  })

  it('renders the basic form fields', () => {
    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByRole('textbox', { name: /title/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /description/i })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /priority/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Due date')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create task' })).toBeInTheDocument()
  })

  it('shows an error when title is empty', async () => {
    const user = userEvent.setup()

    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Create task' }))

    expect(await screen.findByText('Title is required.')).toBeInTheDocument()
  })

  it('submits a valid task payload', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockResolvedValue({})

    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('textbox', { name: /title/i }))
    await user.paste('My new task')

    await user.click(screen.getByRole('textbox', { name: /description/i }))
    await user.paste('Task description')

    await user.click(screen.getByRole('button', { name: 'Create task' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        title: 'My new task',
        description: 'Task description',
        priority: 'Medium',
        dueDate: null,
        categoryId: null,
      })
    })
  })

  it('shows server error when submission fails', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn().mockRejectedValue({
      response: { status: 400, data: { message: 'Save failed' } },
    })

    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /title/i }), 'Test task')
    await user.click(screen.getByRole('button', { name: 'Create task' }))

    expect(await screen.findByText('Save failed')).toBeInTheDocument()
  })

  it('shows status field in edit mode', () => {
    render(
      <TaskForm
        initialValues={initialValues}
        isEdit
        submitLabel="Save changes"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Status')).toBeInTheDocument()
  })

  it('shows assignment field for admins', () => {
    mocks.isAdmin = true

    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Assigned to')).toBeInTheDocument()
  })

  it('calls cancel handler', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()

    render(
      <TaskForm
        initialValues={initialValues}
        submitLabel="Create task"
        onSubmit={vi.fn()}
        onCancel={onCancel}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
