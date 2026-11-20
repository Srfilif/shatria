/**
 * data.jsx — Tables, session logs and numeric strips.
 */

import { Table } from '@heroui/react';
import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/LocaleContext.jsx';

/**
 * Simple static table over HeroUI Table.
 * columns: [{ key, label }], rows: [{ id, cells: [node] }].
 */
export function DataTable({ label, columns, rows, selectedId = null, onSelect = null, emptyText = '' }) {
  const { t } = useI18n();
  if (!rows.length) {
    return <p className="py-4 text-center text-sm text-muted">{emptyText || t('common.noData')}</p>;
  }
  return (
    <Table aria-label={label}>
      <Table.ScrollContainer>
        <Table.Content
          selectionMode={onSelect ? 'single' : 'none'}
          selectedKeys={selectedId != null ? new Set([selectedId]) : new Set()}
          onSelectionChange={onSelect ? keys => onSelect([...keys][0]) : undefined}
        >
          <Table.Header>
            {columns.map((column, index) => (
              <Table.Column key={column.key} id={column.key} isRowHeader={index === 0}>
                {column.label}
              </Table.Column>
            ))}
          </Table.Header>
          <Table.Body>
            {rows.map(row => (
              <Table.Row key={row.id} id={row.id}>
                {row.cells.map((cell, index) => (
                  <Table.Cell key={columns[index]?.key || index}>{cell}</Table.Cell>
                ))}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}

const LOG_TONES = {
  info: 'text-accent',
  success: 'text-success',
  warn: 'text-warning',
  error: 'text-danger',
};

/** Scrollable mono-spaced session log (training, arena, play…). */
export function LogView({ lines, maxHeight = 160 }) {
  const { t } = useI18n();
  const boxRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = 0;
  }, [lines.length]);

  return (
    <div
      ref={boxRef}
      className="overflow-auto rounded-lg border border-border bg-surface p-2 font-mono text-xs"
      style={{ maxHeight }}
      role="log"
      aria-live="off"
    >
      {lines.length === 0 ? (
        <p className="text-muted">{t('common.noLogEntries')}</p>
      ) : (
        lines.map(line => (
          <div key={line.id} className={`py-px ${LOG_TONES[line.tone] || 'text-muted'}`}>
            [{line.time}] {line.text}
          </div>
        ))
      )}
    </div>
  );
}

/** Row of small mono numeric cells (feature vectors, weights…). */
export function VectorStrip({ values, format = value => value.toFixed(2), title = value => String(value) }) {
  return (
    <div className="my-2 flex flex-wrap gap-1">
      {values.map((value, index) => (
        <span
          key={index}
          title={title(value)}
          className={`rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] ${
            value >= 0 ? 'text-warning' : 'text-accent'
          }`}
        >
          {format(value)}
        </span>
      ))}
    </div>
  );
}

/** Label/value definition row for detail panels. */
export function KeyValue({ label, value, mono = false }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className={`text-right font-medium ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}
