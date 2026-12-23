import { cn, Picker, type PickerOption } from '@ollupi/ui'
import { ChevronDown, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { useModels } from '../../domains/models'
import { chooseModel, useNavigation } from '../../domains/navigation'
import { useT } from '../../i18n'
import { modelName, providerOf } from '../common/modelName'
import { chip } from './Composer'

/** Past this many models the list gets a filter box. */
const FILTER_FROM = 6

/** Chooses the model for the next turn. Without a choice the turn is sent
 * without a connection and the server continues with `inherited` (the
 * conversation's next model), or its fallback for a thread with no turns. A
 * connection is the backend's provider/name, which names the model and the
 * API serving it, so the list is grouped by provider. */
export function ModelPicker({ inherited }: { inherited: string | undefined }) {
  const models = useModels((s) => s.list)
  const fallback = useModels((s) => s.fallback)
  const chosen = useNavigation((s) => s.model)
  const t = useT().conversation.modelPicker
  const shown = chosen ?? inherited ?? fallback
  // The thread's last model was removed from the catalog or renamed: the
  // server refuses to continue on it until another is chosen.
  const unavailable = !models.some((m) => m.connection === shown)
  const grouped = models.length > FILTER_FROM
  const options = useMemo(
    () =>
      models.map((m): PickerOption<string> => {
        const provider = providerOf(m.connection)
        return {
          value: m.connection,
          label: modelName(m.connection),
          group: grouped ? provider || undefined : undefined,
          search: m.connection,
          note: [grouped ? '' : provider, m.connection === fallback ? t.default : ''].filter(Boolean).join(' · '),
        }
      }),
    [models, fallback, grouped, t],
  )
  if (models.length === 0) return null
  return (
    <Picker
      label={t.label}
      value={shown}
      options={options}
      onChange={chooseModel}
      width={300}
      className={cn(chip, 'max-w-56 gap-1')}
      filter={grouped ? { placeholder: t.filter, empty: t.noMatch } : undefined}
    >
      <Sparkles size={14} className="shrink-0" aria-hidden />
      <span title={shown} className={cn('min-w-0 truncate', unavailable && 'text-warning')}>{unavailable ? t.unavailable(shown) : modelName(shown)}</span>
      <ChevronDown size={12} className="shrink-0 opacity-60" aria-hidden />
    </Picker>
  )
}
