/**
 * LessonsPage.jsx — 16 interactive lessons, each with a short explanation and
 * a small interactive demo. Demos are honest simplifications — they visualize
 * the concept, they do not fake training results.
 *
 * Lesson content is authored in Spanish with English overrides; the chrome
 * around it follows the active locale.
 */

import { Accordion } from '@heroui/react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { localizeLesson } from '../../shared/i18n/content.js';
import { Panel } from '../../shared/ui/cards.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { LESSONS } from '../../data/lessons.js';
import { LessonDemo } from './demos.jsx';

export default function LessonsPage() {
  const { t, locale } = useI18n();

  return (
    <Stack>
      <PageHeader title={t('lessons.title')} subtitle={t('lessons.subtitle')} />
      <Panel>
        <Accordion allowsMultipleExpanded defaultExpandedKeys={[]}>
          {LESSONS.map(raw => {
            const lesson = localizeLesson(raw, locale);
            return (
              <Accordion.Item key={lesson.number} id={`lesson-${lesson.number}`}>
                <Accordion.Heading>
                  <Accordion.Trigger>
                    <span className="text-left">
                      <span className="font-bold">
                        {lesson.number}. {lesson.title}
                      </span>
                      <span className="block text-xs font-normal text-muted">{lesson.summary}</span>
                    </span>
                    <Accordion.Indicator />
                  </Accordion.Trigger>
                </Accordion.Heading>
                <Accordion.Panel>
                  <Accordion.Body>
                    <p className="text-sm whitespace-pre-line">{lesson.body}</p>
                    <LessonDemo demo={lesson.demo} />
                  </Accordion.Body>
                </Accordion.Panel>
              </Accordion.Item>
            );
          })}
        </Accordion>
      </Panel>
    </Stack>
  );
}
