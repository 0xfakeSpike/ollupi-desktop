import { cn, Picker, type PickerOption } from '@ollupi/ui'
import { ChevronDown, Settings2 } from 'lucide-react'
import { useMemo } from 'react'
import { useModels } from '../../domains/models'
import { chooseModel, go, useNavigation } from '../../domains/navigation'
import { useT } from '../../i18n'
import { modelName } from '../common/modelName'
import { chip } from './Composer'

/** Past this many models the list gets a filter box. */
const FILTER_FROM = 8

/** Chooses the model for the next turn. Without a choice the turn is sent
 * without a connection and the server continues with `inherited` (the
 * conversation's next model), or its fallback for a thread with no turns. A
 * connection is the backend's provider/name, which names the model and the
 * API serving it. Only long catalogs need provider headings. */
export function ModelPicker({ inherited }: { inherited: string | undefined }) {
  const models = useModels((s) => s.list)
  const fallback = useModels((s) => s.fallback)
  const chosen = useNavigation((s) => s.model)
  const t = useT().conversation.modelPicker
  const shown = chosen ?? inherited ?? fallback
  // The thread's last model was removed from the catalog or renamed: the
  // server refuses to continue on it until another is chosen.
  const unavailable = !models.some((m) => m.connection === shown)
  const options = useMemo(
    () => {
      const names = models.map((m) => modelName(m.connection))
      const grouped = models.length > FILTER_FROM
      return models.map((m): PickerOption<string> => {
        const slash = m.connection.indexOf('/')
        const name = modelName(m.connection)
        const duplicate = !grouped && names.indexOf(name) !== names.lastIndexOf(name)
        return {
          value: m.connection,
          label: duplicate ? m.connection : name,
          group: grouped && slash >= 0 ? m.connection.slice(0, slash) : undefined,
          search: m.connection,
          note: m.connection === fallback ? t.default : undefined,
        }
      })
    },
    [models, fallback, t],
  )
  if (models.length === 0) return null
  return (
    <Picker
      label={t.label}
      value={shown}
      options={options}
      onChange={chooseModel}
      width={264}
      actions={[{ label: t.manage, icon: <Settings2 size={14} />, onSelect: () => go({ kind: 'models' }) }]}
      className={cn(chip, 'max-w-[45%]')}
      filter={models.length > FILTER_FROM ? { placeholder: t.filter, empty: t.noMatch } : undefined}
    >
      <span className={cn('min-w-0 truncate', unavailable && 'text-warning')}>{unavailable ? t.unavailable(shown) : modelName(shown)}</span>
      <ChevronDown size={12} className="shrink-0 opacity-60" aria-hidden />
    </Picker>
  )
}
