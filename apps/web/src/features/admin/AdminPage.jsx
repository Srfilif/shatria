/**
 * AdminPage.jsx — Local content workspace: lesson list, draft/publish
 * workflow, version history, content import/export and a learner report.
 *
 * A real local CMS for the static build; roles, server audit logs and
 * multi-user editing are deliberately deferred to the backend phase.
 */

import { useReducer, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, DangerButton, FileButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, EmptyStateCard, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { Grid2, PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow } from '../../shared/ui/lists.jsx';
import { datedFilename, downloadFile, readFileAsText } from '../../shared/lib/files.js';
import { validateLesson } from '../../platform/contentStore.js';
import LessonEditor, { defaultStep } from './LessonEditor.jsx';

export default function AdminPage() {
  const { lab } = useLab();
  const { toast, confirm } = useFeedback();
  const { t, relativeTime } = useI18n();
  const store = lab.contentStore;
  const [, forceUpdate] = useReducer(value => value + 1, 0);

  const [mode, setMode] = useState('list');
  const [working, setWorking] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [versionItemId, setVersionItemId] = useState(null);
  const [errors, setErrors] = useState([]);

  const startNew = () => {
    setWorking({ id: '', title: '', summary: '', objectives: [], xp: 30, levelId: 0, unitTitle: t('admin.defaultUnit'), steps: [defaultStep('read')] });
    setEditingId(null);
    setErrors([]);
    setMode('edit');
  };

  const startEdit = item => {
    const copy = JSON.parse(JSON.stringify(item.lesson));
    copy.levelId = item.levelId;
    copy.unitTitle = item.unitTitle;
    setWorking(copy);
    setEditingId(item.id);
    setErrors([]);
    setMode('edit');
  };

  const save = ({ publish = false } = {}) => {
    const check = validateLesson(working);
    if (!check.valid) {
      setErrors(check.errors);
      toast(t('admin.fixErrors'), 'error');
      return;
    }
    const result = store.saveDraft(working, { note: t(editingId ? 'admin.noteSaved' : 'admin.noteCreated') });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (publish) {
      const published = store.publish(working.id);
      if (!published.ok) {
        toast(published.error, 'error');
        return;
      }
      toast(t('admin.savedPublished'), 'success');
    } else {
      toast(t('admin.savedDraft'), 'success');
    }
    setEditingId(working.id);
    setMode('list');
    forceUpdate();
  };

  if (mode === 'edit' && working) {
    return (
      <LessonEditor
        working={working}
        setWorking={setWorking}
        isNew={!editingId}
        errors={errors}
        onCancel={() => setMode('list')}
        onSave={save}
      />
    );
  }

  if (mode === 'versions') {
    const item = store.get(versionItemId);
    if (!item) {
      setMode('list');
      return null;
    }
    return <VersionsView item={item} onBack={() => setMode('list')} onEdit={() => startEdit(item)} onChanged={forceUpdate} />;
  }

  const items = store.list();
  const published = items.filter(item => item.status === 'published').length;
  const summary = lab.profile.getSummary();

  return (
    <Stack>
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.subtitle')}
        actions={<Btn onClick={startNew}>{t('admin.new')}</Btn>}
      />

      <Banner tone="info">{t('admin.banner')}</Banner>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard label={t('admin.statCustom')} value={items.length} />
        <StatCard label={t('admin.statPublished')} value={published} sub={t('admin.statPublishedSub')} />
        <StatCard label={t('admin.statDrafts')} value={items.length - published} sub={t('admin.statDraftsSub')} />
        <StatCard label={t('admin.statLessons')} value={summary.lessonsCompleted} sub={t('admin.statLessonsSub')} />
        <StatCard label={t('admin.statTactics')} value={summary.tacticsSolved} sub={t('admin.statTacticsSub', { rating: summary.tacticsRating })} />
        <StatCard label={t('admin.statGames')} value={summary.gamesPlayed} sub={t('admin.statGamesSub', { wins: summary.wins })} />
      </div>

      <Panel title={t('admin.listTitle')} subtitle={t('admin.listSub')}>
        {items.length === 0 ? (
          <EmptyStateCard
            icon="📝"
            title={t('admin.emptyTitle')}
            text={t('admin.emptyText')}
            action={<Btn onClick={startNew}>{t('admin.emptyCta')}</Btn>}
          />
        ) : (
          <div className="flex flex-col gap-2">
            {items.map(item => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
                <div className="min-w-0">
                  <TagRow>
                    <Tag tone={item.status === 'published' ? 'success' : 'warn'}>
                      {t(item.status === 'published' ? 'admin.published' : 'admin.draft')}
                    </Tag>
                    <Tag tone="theme">{t('admin.levelTag', { id: item.levelId })}</Tag>
                    <Tag tone="muted">{t('admin.stepsTag', { count: item.lesson?.steps?.length || 0 })}</Tag>
                  </TagRow>
                  <p className="mt-1 truncate font-bold">{item.lesson?.title || item.id}</p>
                  <p className="text-xs text-muted">
                    {t('admin.updatedLine', {
                      id: item.id,
                      date: relativeTime(item.updatedAt),
                      count: item.versions?.length || 0,
                    })}
                  </p>
                </div>
                <ButtonGroup>
                  <SecondaryButton size="sm" onClick={() => startEdit(item)}>
                    {t('admin.edit')}
                  </SecondaryButton>
                  {item.status === 'published' ? (
                    <SecondaryButton
                      size="sm"
                      onClick={() => {
                        store.unpublish(item.id);
                        toast(t('admin.unpublished'), 'success');
                        forceUpdate();
                      }}
                    >
                      {t('admin.unpublish')}
                    </SecondaryButton>
                  ) : (
                    <Btn
                      size="sm"
                      onClick={() => {
                        const result = store.publish(item.id);
                        if (!result.ok) toast(result.error, 'error');
                        else {
                          toast(t('admin.publishedToast'), 'success');
                          forceUpdate();
                        }
                      }}
                    >
                      {t('admin.publish')}
                    </Btn>
                  )}
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setVersionItemId(item.id);
                      setMode('versions');
                    }}
                  >
                    {t('admin.versions')}
                  </SecondaryButton>
                  <DangerButton
                    size="sm"
                    onClick={async () => {
                      const ok = await confirm({
                        title: t('admin.deleteTitle'),
                        message: t('admin.deleteText', { title: item.lesson?.title || item.id }),
                        confirmLabel: t('admin.deleteConfirm'),
                        danger: true,
                      });
                      if (!ok) return;
                      store.remove(item.id);
                      toast(t('admin.deleted'), 'success');
                      forceUpdate();
                    }}
                  >
                    {t('admin.delete')}
                  </DangerButton>
                </ButtonGroup>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Grid2>
        <Panel title={t('admin.dataTitle')}>
          <p className="text-sm text-muted">{t('admin.dataText')}</p>
          <ButtonGroup className="mt-3">
            <SecondaryButton
              onClick={() => {
                downloadFile(datedFilename('chess-ai-lab-content', 'json'), store.exportJson());
                toast(t('admin.dataExported'), 'success');
              }}
            >
              {t('admin.dataExport')}
            </SecondaryButton>
            <FileButton
              label={t('admin.dataImport')}
              accept="application/json,.json"
              onFile={async file => {
                try {
                  const count = store.importJson(await readFileAsText(file));
                  toast(t('admin.dataImported', { count }), 'success');
                  forceUpdate();
                } catch (err) {
                  toast(err.message, 'error');
                }
              }}
            />
            <SecondaryButton size="sm" onClick={forceUpdate}>
              {t('admin.reload')}
            </SecondaryButton>
          </ButtonGroup>
        </Panel>

        <Panel title={t('admin.reportTitle')}>
          <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
            <ReportMetric label={t('admin.reportLevel')} value={summary.level.level} />
            <ReportMetric label={t('admin.reportXp')} value={summary.xp} />
            <ReportMetric label={t('admin.reportLessons')} value={summary.lessonsCompleted} />
            <ReportMetric label={t('admin.reportTactics')} value={summary.tacticsSolved} />
            <ReportMetric label={t('admin.reportGames')} value={summary.gamesPlayed} />
            <ReportMetric label={t('admin.reportAccuracy')} value={summary.accuracy != null ? `${summary.accuracy.toFixed(0)}%` : '—'} />
          </div>
          {summary.activity.length ? (
            <div className="mt-3">
              <HistoryList>
                {summary.activity.slice(0, 5).map((entry, index) => (
                  <HistoryRow
                    key={`${entry.at}-${index}`}
                    icon={<Tag tone="xp">+{entry.xp}</Tag>}
                    title={entry.label}
                    sub={relativeTime(entry.at)}
                  />
                ))}
              </HistoryList>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{t('admin.reportEmpty')}</p>
          )}
        </Panel>
      </Grid2>
    </Stack>
  );
}

function ReportMetric({ label, value }) {
  return (
    <div>
      <p className="font-extrabold">{String(value)}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function VersionsView({ item, onBack, onEdit, onChanged }) {
  const { lab } = useLab();
  const { toast, confirm } = useFeedback();
  const { t, formatDate } = useI18n();
  const store = lab.contentStore;
  const versions = store.versions(item.id);

  return (
    <Stack>
      <PageHeader
        title={t('admin.versionsTitle')}
        subtitle={t('admin.versionsSub', { title: item.lesson?.title || item.id, status: t(`admin.status_${item.status}`) })}
        actions={
          <SecondaryButton size="sm" onClick={onBack}>
            {t('admin.versionsBack')}
          </SecondaryButton>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
          <div>
            <TagRow>
              <Tag tone="success">{t('admin.current')}</Tag>
              <Tag tone="theme">{t('admin.levelTag', { id: item.levelId })}</Tag>
            </TagRow>
            <p className="mt-1 font-bold">{item.lesson?.title || item.id}</p>
            <p className="text-xs text-muted">
              {t('admin.currentSub', { count: item.lesson?.steps?.length || 0, date: formatDate(item.updatedAt) })}
            </p>
          </div>
          <SecondaryButton size="sm" onClick={onEdit}>
            {t('admin.editCurrent')}
          </SecondaryButton>
        </div>

        {versions.length ? (
          <div className="mt-3 flex flex-col gap-2">
            {versions.map(version => (
              <div key={version.version} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-3">
                <span className="rounded-lg bg-surface-secondary px-2 py-1 font-mono text-xs font-bold">v{version.version}</span>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-bold">{version.note || t('admin.snapshot')}</p>
                  <p className="text-xs text-muted">
                    {t('admin.versionSub', {
                      date: formatDate(version.at),
                      title: version.data?.title || t('admin.untitled'),
                      count: version.data?.steps?.length || 0,
                    })}
                  </p>
                </div>
                <SecondaryButton
                  size="sm"
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('admin.restoreTitle'),
                      message: t('admin.restoreText'),
                      confirmLabel: t('admin.restoreConfirm'),
                    });
                    if (!ok) return;
                    const result = store.restoreVersion(item.id, version.version);
                    if (!result.ok) toast(result.error, 'error');
                    else {
                      toast(t('admin.restored'), 'success');
                      onChanged();
                    }
                  }}
                >
                  {t('admin.restore')}
                </SecondaryButton>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3">
            <EmptyStateCard icon="🕘" title={t('admin.noVersionsTitle')} text={t('admin.noVersionsText')} />
          </div>
        )}
      </Panel>
    </Stack>
  );
}
