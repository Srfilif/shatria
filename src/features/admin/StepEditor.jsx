/**
 * StepEditor.jsx — One editable lesson step: type switcher, ordering,
 * removal and the per-type field set.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { ButtonGroup, DangerButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { CheckInput, NumberInput, SelectInput, TextAreaInput, TextInput } from '../../shared/ui/fields.jsx';
import { validateLesson } from '../../platform/contentStore.js';

export const STEP_TYPES = ['read', 'multiple-choice', 'true-false', 'square', 'board-move', 'explore-piece', 'order'];

export default function StepEditor({ step, index, onPatch, onTypeChange, onMove, onRemove }) {
  const { lab } = useLab();
  const { toast } = useFeedback();
  const { t } = useI18n();

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-2.5">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-secondary text-xs font-bold">
          {index + 1}
        </span>
        <div className="min-w-44 flex-1">
          <SelectInput
            label=""
            ariaLabel={t('editor.stepType')}
            options={STEP_TYPES.map(type => ({ value: type, label: t(`editor.stepTypes.${type}`) }))}
            value={step.type}
            onChange={onTypeChange}
          />
        </div>
        <ButtonGroup>
          <SecondaryButton size="sm" onClick={() => onMove(-1)} aria-label={t('editor.moveUp')}>
            ↑
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={() => onMove(1)} aria-label={t('editor.moveDown')}>
            ↓
          </SecondaryButton>
          <DangerButton size="sm" onClick={onRemove}>
            {t('editor.remove')}
          </DangerButton>
        </ButtonGroup>
      </div>

      <div className="grid gap-x-4 p-3 md:grid-cols-2">
        <StepFields step={step} onPatch={onPatch} />
      </div>

      {step.type === 'board-move' && (
        <div className="px-3 pb-3">
          <SecondaryButton
            size="sm"
            onClick={() => {
              const check = validateLesson({ id: 'step-check', title: 'check', summary: '', levelId: lab.levels()[0]?.id ?? 0, xp: 30, steps: [step] });
              if (check.valid) toast(t('editor.stepValid'), 'success');
              else toast(check.errors.join(' · '), 'error', 6000);
            }}
          >
            {t('editor.validateStep')}
          </SecondaryButton>
        </div>
      )}
    </div>
  );
}

function StepFields({ step, onPatch }) {
  const { t } = useI18n();
  switch (step.type) {
    case 'read':
      return (
        <>
          <TextInput label={t('editor.fHeading')} value={step.title || ''} onChange={value => onPatch({ title: value })} />
          <TextAreaInput label={t('editor.fExplanation')} value={step.text || ''} onChange={value => onPatch({ text: value })} rows={5} />
          <TextInput
            label={t('editor.fFenOptional')}
            value={step.board?.fen || ''}
            onChange={value => onPatch({ board: { ...(step.board || {}), fen: value.trim() } })}
            placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
          />
          <TextInput
            label={t('editor.fCaptionOptional')}
            value={step.board?.caption || ''}
            onChange={value => onPatch({ board: { ...(step.board || {}), caption: value } })}
          />
        </>
      );
    case 'multiple-choice':
      return (
        <>
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fQuestion')} value={step.question || ''} onChange={value => onPatch({ question: value })} rows={2} />
          </div>
          <div className="md:col-span-2">
            <TextAreaInput
              label={t('editor.fOptions')}
              value={(step.options || []).join('\n')}
              onChange={value => onPatch({ options: value.split('\n').map(line => line.trim()).filter(Boolean) })}
              rows={4}
              placeholder={t('editor.fOptionsPlaceholder')}
            />
          </div>
          <NumberInput label={t('editor.fCorrectIndex')} value={step.answer ?? 0} min={0} max={99} onChange={value => onPatch({ answer: value })} />
          <TextAreaInput label={t('editor.fExplanationAfter')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
        </>
      );
    case 'true-false':
      return (
        <>
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fStatement')} value={step.statement || ''} onChange={value => onPatch({ statement: value })} rows={2} />
          </div>
          <SelectInput
            label={t('editor.fCorrectAnswer')}
            options={[
              { value: true, label: t('editor.trueOption') },
              { value: false, label: t('editor.falseOption') },
            ]}
            value={step.answer}
            onChange={value => onPatch({ answer: value === true || value === 'true' })}
          />
          <TextAreaInput label={t('editor.fExplanation')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
        </>
      );
    case 'square':
      return (
        <>
          <TextAreaInput label={t('editor.fQuestion')} value={step.question || ''} onChange={value => onPatch({ question: value })} rows={2} />
          <TextInput label={t('editor.fCorrectSquare')} value={step.answer || ''} onChange={value => onPatch({ answer: value })} placeholder="e4" />
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fExplanation')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
          </div>
        </>
      );
    case 'board-move':
      return (
        <>
          <div className="md:col-span-2">
            <TextInput
              label={t('editor.fFen')}
              value={step.fen || ''}
              onChange={value => onPatch({ fen: value.trim() })}
              placeholder="6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1"
            />
          </div>
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fPrompt')} value={step.prompt || ''} onChange={value => onPatch({ prompt: value })} rows={2} />
          </div>
          <div className="md:col-span-2">
            <TextInput
              label={t('editor.fSolution')}
              value={(step.solution || []).join(' ')}
              onChange={value => onPatch({ solution: value.trim().split(/\s+/).filter(Boolean) })}
              placeholder="d1d8"
            />
          </div>
          <CheckInput label={t('editor.fMate')} checked={step.mateIn === 1} onChange={checked => onPatch({ mateIn: checked ? 1 : null })} />
          <TextInput label={t('editor.fHintOptional')} value={step.hint || ''} onChange={value => onPatch({ hint: value })} />
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fExplanation')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
          </div>
        </>
      );
    case 'explore-piece':
      return (
        <>
          <div className="md:col-span-2">
            <TextInput
              label={t('editor.fFen')}
              value={step.fen || ''}
              onChange={value => onPatch({ fen: value.trim() })}
              placeholder="4k3/8/8/8/8/4P3/8/4K3 w - - 0 1"
            />
          </div>
          <TextAreaInput label={t('editor.fPrompt')} value={step.prompt || ''} onChange={value => onPatch({ prompt: value })} rows={2} />
          <TextAreaInput label={t('editor.fExplanation')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
        </>
      );
    case 'order':
      return (
        <>
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fQuestion')} value={step.question || ''} onChange={value => onPatch({ question: value })} rows={2} />
          </div>
          <div className="md:col-span-2">
            <TextAreaInput
              label={t('editor.fItems')}
              value={(step.items || []).join('\n')}
              onChange={value => onPatch({ items: value.split('\n').map(line => line.trim()).filter(Boolean) })}
              rows={4}
              placeholder={t('editor.fItemsPlaceholder')}
            />
          </div>
          <div className="md:col-span-2">
            <TextAreaInput label={t('editor.fExplanation')} value={step.explanation || ''} onChange={value => onPatch({ explanation: value })} rows={3} />
          </div>
        </>
      );
    default:
      return null;
  }
}
