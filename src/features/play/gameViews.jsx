/**
 * gameViews.jsx — Derived read-only views of a ChessGame: move history and
 * captured material. Pure views of `game`, with no actions of their own.
 */

import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { pieceSvgMarkup } from '../../visualization/pieces.js';

export function MoveHistory({ game }) {
  const { t } = useI18n();
  if (!game.history.length) return <p className="text-sm text-muted">{t('play.noMoves')}</p>;
  const rows = [];
  game.history.forEach((entry, i) => {
    if (i % 2 === 0) rows.push([entry]);
    else rows[rows.length - 1].push(entry);
  });
  return (
    <div className="max-h-55 overflow-auto rounded-lg border border-border bg-surface p-1.5 font-mono text-xs">
      <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
        {rows.map((pair, row) => (
          <div key={row} className="contents">
            <span className="text-muted">{row + 1}.</span>
            <span>{pair.map(entry => entry.san).join('  ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CapturedPieces({ game }) {
  const { t } = useI18n();
  const counts = { w: {}, b: {} };
  for (const piece of game.state.board) {
    if (piece && piece.type !== 'k') counts[piece.color][piece.type] = (counts[piece.color][piece.type] || 0) + 1;
  }
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const order = ['q', 'r', 'b', 'n', 'p'];
  const lost = { w: [], b: [] };
  for (const color of ['w', 'b']) {
    for (const type of order) {
      const missing = start[type] - (counts[color][type] || 0);
      for (let i = 0; i < missing; i++) lost[color].push(type);
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      {['w', 'b'].map(color => (
        <div key={color} className="flex items-center gap-1.5">
          <span className="text-xs text-muted">{t(color === 'w' ? 'play.whiteLost' : 'play.blackLost')}</span>
          <span className="inline-flex items-center gap-px">
            {lost[color].map((type, index) => (
              <span
                key={index}
                className={`mini-piece ${color === 'w' ? 'white' : 'black'}`}
                title={type.toUpperCase()}
                dangerouslySetInnerHTML={{ __html: pieceSvgMarkup({ type, color }) }}
              />
            ))}
          </span>
          {lost[color].length === 0 && <span className="text-xs text-muted">—</span>}
        </div>
      ))}
    </div>
  );
}
