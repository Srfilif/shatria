/**
 * decisionVisualizer.js — "AI Thinking Mode" pipeline.
 *
 * Shows the RL decision process as a pipeline:
 *   Position → Move generation → Evaluation → Reward estimate → Selection
 *
 * The candidate list is interactive: clicking an entry explains why that
 * move received its value, using ONLY data the agent actually computed
 * (feature vector differences and the network's own estimate).
 */

import { moveToCoordinate } from '../chess/moves.js';
import { FEATURE_LABELS } from '../chess/board.js';

export class DecisionVisualizer {
  /**
   * @param {object} els { pipeline, candidates, detail, explanation }
   */
  constructor(els) {
    this.els = els;
    this.candidates = [];
    this.selected = 0;
  }

  setPipelineStage(stageName) {
    const stages = this.els.pipeline?.querySelectorAll('.pipeline-stage');
    if (!stages) return;
    stages.forEach(s => s.classList.toggle('active', s.dataset.stage === stageName));
  }

  /**
   * @param {{move, value, features}[]} candidates sorted best first
   * @param {object} selectedState the game state the candidates come from
   */
  setCandidates(candidates, selectedState) {
    this.candidates = candidates || [];
    this.selectedState = selectedState;
    this.selected = 0;
    this.renderCandidates();
    this.showDetail(0);
  }

  renderCandidates() {
    const list = this.els.candidates;
    if (!list) return;
    list.innerHTML = '';
    if (!this.candidates.length) {
      list.innerHTML = '<p class="hint-text">No candidates yet — make a move or enable the bot.</p>';
      return;
    }
    const values = this.candidates.map(c => c.value);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 0.001);
    this.candidates.forEach((cand, i) => {
      const row = document.createElement('div');
      row.className = 'decision-entry' + (i === this.selected ? ' selected' : '');
      const pct = ((cand.value - min) / (max - min || 1)) * 100;

      row.innerHTML = `
        <span class="decision-move">${moveToCoordinate(cand.move)}</span>
        <div class="decision-bar"><div class="decision-fill" style="width:${pct}%"></div></div>
        <span class="decision-value">${cand.value >= 0 ? '+' : ''}${cand.value.toFixed(2)}</span>
      `;
      row.addEventListener('click', () => {
        this.selected = i;
        this.renderCandidates();
        this.showDetail(i);
      });
      list.appendChild(row);
    });
  }

  /**
   * Educational explanation for candidate i. We compare the encoded
   * features of the current position with the features the agent produced
   * for the resulting position — a transparent, honest view.
   */
  showDetail(i) {
    const cand = this.candidates[i];
    const detail = this.els.detail;
    if (!detail) return;
    if (!cand) { detail.innerHTML = '<p class="hint-text">Select a candidate move.</p>'; return; }

    const rows = FEATURE_LABELS.map((label, fi) => {
      const before = this.baseFeatures?.[fi] ?? 0;
      const after = cand.features?.[fi] ?? 0;
      const delta = after - before;
      const sign = delta > 0 ? '+' : '';
      return `<tr>
        <td>${label}</td>
        <td class="font-mono">${before.toFixed(2)}</td>
        <td class="font-mono">${after.toFixed(2)}</td>
        <td class="font-mono ${delta >= 0 ? 'good' : 'bad'}">${sign}${delta.toFixed(2)}</td>
      </tr>`;
    }).join('');

    detail.innerHTML = `
      <h4>${moveToCoordinate(cand.move)} — estimated value ${cand.value >= 0 ? '+' : ''}${cand.value.toFixed(2)}</h4>
      <p class="hint-text">Feature changes this move produces (as seen by the network):</p>
      <table class="arena-table">
        <thead><tr><th>Feature</th><th>Now</th><th>After move</th><th>Δ</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  setBaseFeatures(vector) {
    this.baseFeatures = vector;
  }

  /** Explanation text shown under the candidate list. */
  setExplanation(text) {
    if (this.els.explanation) this.els.explanation.textContent = text || '';
  }
}
