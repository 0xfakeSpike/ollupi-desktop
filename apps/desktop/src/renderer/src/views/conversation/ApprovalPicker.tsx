// The approval policy on the message box, beside the model: what the next
// turns run under, which is how much the agent may do on this computer
// without asking. It says so with a shield, and the loosest policy, which
// asks nothing, is drawn in the warning colour. A thread's own policy, or
// for a new conversation the one it will start with; without one it
// inherits its workspace's, else the profile's settings, else ollupi's
// (agent/permission.Resolve, the last one set wins). The choices say what
// each one lets through; the thread's rules are one more step from here.

import type { ApprovalPolicy } from '@ollupi/protocol'
import { cn, Picker, type PickerAction } from '@ollupi/ui'
import { ChevronDown, ListChecks, RotateCcw, Shield, ShieldAlert } from 'lucide-react'
import { useT } from '../../i18n'
import { approvalPolicies } from '../settings/PermissionEditor'
import { chip } from './Composer'

export function ApprovalPicker({
  value,
  inherited,
  from,
  onChange,
  onRules,
}: {
  /** The thread's own, or the draft's choice; undefined inherits. */
  value: ApprovalPolicy | undefined
  /** What it inherits, when known. */
  inherited: ApprovalPolicy | undefined
  /** Where it inherits from: the workspace, or the agent's defaults. */
  from: string
  onChange(policy: ApprovalPolicy | undefined): void
  /** Opens the thread's own permission rules; a draft has none yet. */
  onRules?(): void
}) {
  const m = useT()
  const t = m.conversation.composer
  const policies = approvalPolicies(m)
  const label = (p: ApprovalPolicy | undefined) => policies.find((x) => x.value === p)?.label
  const effective = value ?? inherited
  const shown = label(effective)
  const loose = effective === 'never'
  const options = policies.map(({ value, label }) => ({ value, label, description: t.approvalHints[value] }))
  const actions: PickerAction[] = []
  if (value) {
    actions.push({
      label: t.approvalInherit(from, inherited === value ? undefined : label(inherited)),
      icon: <RotateCcw size={14} />,
      onSelect: () => onChange(undefined),
    })
  }
  if (onRules) actions.push({ label: t.approvalRules, icon: <ListChecks size={14} />, onSelect: onRules })
  return (
    <Picker<ApprovalPolicy>
      label={t.approvalLabel}
      value={effective}
      options={options}
      onChange={onChange}
      actions={actions}
      width={310}
      // The rules the agent works under stay readable at any width (PRODUCT.md, principle 5).
      className={cn(chip, 'max-w-none shrink-0 gap-1', loose && 'bg-warning-soft text-warning hover:bg-warning-soft hover:text-warning')}
    >
      {loose ? <ShieldAlert size={14} className="shrink-0" aria-hidden /> : <Shield size={14} className="shrink-0" aria-hidden />}
      <span className="min-w-0 truncate">{shown ? t.approval(shown) : t.approvalLabel}</span>
      <ChevronDown size={12} className="shrink-0 opacity-60" aria-hidden />
    </Picker>
  )
}
