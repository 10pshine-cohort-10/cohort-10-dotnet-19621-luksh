import { Chip } from '@mui/material'
import { PRIORITY_COLORS, STATUS_COLORS, STATUS_LABELS } from '../constants'

export function StatusChip({ status }) {
  return (
    <Chip
      size="small"
      label={STATUS_LABELS[status] ?? status}
      color={STATUS_COLORS[status] ?? 'default'}
    />
  )
}

export function PriorityChip({ priority }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={priority}
      color={PRIORITY_COLORS[priority] ?? 'default'}
    />
  )
}