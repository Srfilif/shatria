/**
 * LessonEditor.jsx — Structured lesson editor: details form, step list with
 * per-type editors, validation feedback and draft/publish actions.
 */

import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { NumberInput, SelectInput, TextAreaInput, TextInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { LEVELS } from '../../academy/curriculum.js';
import StepEditor, { STEP_TYPES } from './StepEditor.jsx';

export default function LessonEditor({ working, setWorking, isNew, errors, onCancel, onSave }) {
  const { t } = useI18n();
  const patch = patchObject => setWorking(previous => ({ ...previous, ...patchObject }));

  const patchStep = (index, stepPatch) =>
    setWorking(previous => ({
      ...previous,
      steps: previous.steps.map((step, i) => (i === index ? { ...step, ...stepPatch } : step)),
    }));

  const replaceStep = (index, step) =>
    setWorking(previous => ({ ...previous, steps: previous.steps.map((item, i) => (i === index ? step : item)) }));

  const moveStep = (index, delta) =>
    setWorking(previous => {
      const target = index + delta;
      if (target < 0 || target >= previous.steps.length) return previous;
      const steps = [...previous.steps];
      const [moved] = steps.splice(index, 1);
      steps.splice(target, 0, moved);
      return { ...previous, steps };
    });

  const removeStep = index =>
    setWorking(previous => {
      if (previous.steps.length === 1) return previous;
      return { ...previous, steps: previous.steps.filter((_, i) => i !== index) };
    });

  return (
    <Stack>
      <PageHeader
        title={t(isNew ? 'editor.newTitle' : 'editor.editTitle')}
        subtitle={
          isNew ? t('editor.newSub') : t('editor.editSub', { id: working.id })
        }
        actions={
          <SecondaryButton size="sm" onClick={onCancel}>
            {t('editor.back')}
          </SecondaryButton>
        }
      />

      <Panel title={t('editor.details')}>
        <div className="grid gap-x-4 md:grid-cols-2">
          <TextInput
            label={t('editor.id')}
            value={working.id || ''}
            onChange={value => patch({ id: value.trim().toLowerCase() })}
            maxLength={61}
            placeholder={t('editor.idPlaceholder')}
            disabled={!isNew}
            hint={t('editor.idHint')}
          />
          <SelectInput
            label={t('editor.level')}
            options={LEVELS.map(level => ({ value: level.id, label: `${level.id} · ${level.title}` }))}
            value={working.levelId ?? 0}
            onChange={value => patch({ levelId: Number(value) })}
          />
          <TextInput label={t('editor.title')} value={working.title || ''} onChange={value => patch({ title: value })} maxLength={90} />
          <TextInput label={t('editor.unit')} value={working.unitTitle || ''} onChange={value => patch({ unitTitle: value })} maxLength={60} />
          <NumberInput
            label={t('editor.xp')}
            value={working.xp || 30}
            min={5}
            max={200}
            step={5}
            onChange={value => patch({ xp: Math.max(5, Math.min(200, Number(value) || 30)) })}
          />
          <TextAreaInput label={t('editor.summary')} value={working.summary || ''} onChange={value => patch({ summary: value })} rows={2} />
          <div className="md:col-span-2">
            <TextAreaInput
              label={t('editor.objectives')}
              value={(working.objectives || []).join('\n')}
              onChange={value => patch({ objectives: value.split('\n').map(line => line.trim()).filter(Boolean) })}
              rows={3}
              placeholder={t('editor.objectivesPlaceholder')}
            />
          </div>
        </div>
        {errors.length > 0 && (
          <div className="mt-3">
            <Banner tone="danger" title={t('editor.errors')}>
              <ul className="list-inside list-disc">
                {errors.map(message => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </Banner>
          </div>
        )}
      </Panel>

      <Panel
        title={t('editor.steps', { count: working.steps.length })}
        subtitle={t('editor.stepsSub')}
        actions={
          <ButtonGroup>
            {STEP_TYPES.map(type => (
              <SecondaryButton
                key={type}
                size="sm"
                onClick={() => setWorking(previous => ({ ...previous, steps: [...previous.steps, defaultStep(type)] }))}
              >
                {t('editor.addStep', { label: t(`editor.stepTypes.${type}`) })}
              </SecondaryButton>
            ))}
          </ButtonGroup>
        }
      >
        <div className="flex flex-col gap-3">
          {working.steps.map((step, index) => (
            <StepEditor
              key={`${step.type}-${index}`}
              step={step}
              index={index}
              onPatch={stepPatch => patchStep(index, stepPatch)}
              onTypeChange={type => replaceStep(index, { ...defaultStep(type), explanation: step.explanation || '' })}
              onMove={delta => moveStep(index, delta)}
              onRemove={() => removeStep(index)}
            />
          ))}
        </div>
      </Panel>

      <ButtonGroup>
        <SecondaryButton onClick={onCancel}>{t('common.cancel')}</SecondaryButton>
        <SecondaryButton onClick={() => onSave()}>{t('editor.saveDraft')}</SecondaryButton>
        <Btn onClick={() => onSave({ publish: true })}>{t('editor.savePublish')}</Btn>
      </ButtonGroup>
    </Stack>
  );
}

export function defaultStep(type) {
  const base = { type, explanation: '' };
  if (type === 'read') return { ...base, title: '', text: '', board: null };
  if (type === 'multiple-choice') return { ...base, question: '', options: ['', ''], answer: 0 };
  if (type === 'true-false') return { ...base, statement: '', answer: true };
  if (type === 'square') return { ...base, question: '', answer: '' };
  if (type === 'board-move') return { ...base, fen: '', prompt: '', solution: [], hint: '', mateIn: null };
  if (type === 'explore-piece') return { ...base, fen: '', prompt: '' };
  if (type === 'order') return { ...base, question: '', items: ['', ''] };
  return base;
}
