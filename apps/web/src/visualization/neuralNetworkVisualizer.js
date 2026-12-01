/**
 * neuralNetworkVisualizer.js — Interactive SVG view of the network.
 *
 * Renders layers as columns of circles and weights as lines whose thickness
 * and color encode the weight. After every forward pass the node fills show
 * the real activations; clicking a neuron opens a detail panel with bias,
 * activation value and its incoming weights.
 */

import { FEATURE_LABELS } from '../chess/board.js';

const NS = 'http://www.w3.org/2000/svg';

export class NetworkVisualizer {
  /**
   * @param {HTMLElement} container
   * @param {NeuralNetwork} network
   * @param {function} onNeuronClick(neuronInfo)
   */
  constructor(container, network, onNeuronClick = () => {}, options = {}) {
    this.container = container;
    this.network = network;
    this.onNeuronClick = onNeuronClick;
    this.nodeEls = [];
    this.connectionEls = [];
    this.layerNames = options.layerNames || null;
    this.build();
  }

  /** Replace layer-caption names (locale switch) and rebuild the diagram. */
  setLayerNames(layerNames) {
    this.layerNames = layerNames;
    this.build();
  }

  setNetwork(network) {
    this.network = network;
    this.build();
  }

  layerName(li) {
    const sizes = this.network.sizes;
    const names = this.layerNames || { input: 'Input', hidden: 'Hidden', output: 'Output' };
    if (li === 0) return `${names.input} (${sizes[0]})`;
    if (li === sizes.length - 1) return `${names.output} (${sizes[li]})`;
    return `${names.hidden} ${li} (${sizes[li]})`;
  }

  build() {
    this.container.innerHTML = '';
    const sizes = this.network.sizes;
    const maxLayerSize = Math.max(...sizes);
    const W = 120 + (sizes.length - 1) * 170;
    const H = Math.max(260, maxLayerSize * 26 + 40);

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'nn-svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    const xFor = li => 70 + li * 170;
    const yFor = (li, j) => {
      const size = sizes[li];
      const gap = Math.min(26, (H - 40) / size);
      const total = (size - 1) * gap;
      return H / 2 - total / 2 + j * gap;
    };

    this.nodeEls = [];
    this.connectionEls = [];

    // Connections first (so nodes render above them).
    for (let li = 0; li < this.network.layers.length; li++) {
      const layer = this.network.layers[li];
      const group = document.createElementNS(NS, 'g');
      for (let j = 0; j < layer.outputSize; j++) {
        for (let i = 0; i < layer.inputSize; i++) {
          const line = document.createElementNS(NS, 'line');
          line.setAttribute('x1', xFor(li)); line.setAttribute('y1', yFor(li, i));
          line.setAttribute('x2', xFor(li + 1)); line.setAttribute('y2', yFor(li + 1, j));
          line.setAttribute('class', 'nn-conn');
          group.appendChild(line);
          this.connectionEls.push({ el: line, layerIndex: li, from: i, to: j });
        }
      }
      svg.appendChild(group);
    }

    // Nodes.
    for (let li = 0; li < sizes.length; li++) {
      const col = document.createElementNS(NS, 'g');
      const nodes = [];
      for (let j = 0; j < sizes[li]; j++) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('class', 'nn-node');
        g.setAttribute('transform', `translate(${xFor(li)}, ${yFor(li, j)})`);
        const circle = document.createElementNS(NS, 'circle');
        circle.setAttribute('r', Math.max(5, Math.min(10, 220 / sizes[li])));
        g.appendChild(circle);
        g.addEventListener('click', () => this.emitNeuronInfo(li, j));
        const title = document.createElementNS(NS, 'title');
        g.appendChild(title);
        col.appendChild(g);
        nodes.push(g);
      }
      svg.appendChild(col);

      // Layer captions.
      const caption = document.createElementNS(NS, 'text');
      caption.setAttribute('x', xFor(li));
      caption.setAttribute('y', 14);
      caption.setAttribute('text-anchor', 'middle');
      caption.setAttribute('class', 'nn-caption');
      caption.textContent = this.layerName(li);
      svg.appendChild(caption);

      this.nodeEls.push(nodes);
    }

    this.container.appendChild(svg);
    this.paint();
  }

  emitNeuronInfo(layerIndex, neuronIndex) {
    if (layerIndex === 0) {
      this.onNeuronClick({
        layer: 'input', index: neuronIndex,
        label: FEATURE_LABELS[neuronIndex] || `Input ${neuronIndex}`,
      });
      return;
    }
    const layer = this.network.layers[layerIndex - 1];
    this.onNeuronClick({
      layer: layerIndex === this.network.layers.length ? 'output' : `hidden ${layerIndex}`,
      index: neuronIndex,
      activationValue: layer.lastOutput?.[neuronIndex] ?? 0,
      bias: layer.biases[neuronIndex],
      activationFunction: layer.activationName,
      weights: layer.weights[neuronIndex].slice(),
      layerIndex,
    });
  }

  /**
   * Repaint node fills from the last forward pass + animate the flow.
   * Call after `network.predict(...)` with the input vector used.
   */
  paint(inputVector = null) {
    const sizes = this.network.sizes;

    // Input layer: paint from the actual feature vector.
    if (inputVector && this.nodeEls[0]) {
      this.nodeEls[0].forEach((el, i) => {
        const v = inputVector[i] ?? 0;
        el.firstChild.setAttribute('fill', activationColor(v));
        el.firstChild.setAttribute('fill-opacity', String(0.25 + Math.min(1, Math.abs(v)) * 0.75));
      });
    }

    for (let li = 1; li < sizes.length; li++) {
      const layer = this.network.layers[li - 1];
      this.nodeEls[li]?.forEach((el, j) => {
        const v = layer.lastOutput?.[j] ?? 0;
        el.firstChild.setAttribute('fill', activationColor(v));
        el.firstChild.setAttribute('fill-opacity', String(0.25 + Math.min(1, Math.abs(v)) * 0.75));
      });
    }

    // Connection thickness/color from real weights.
    for (const { el, layerIndex, from, to } of this.connectionEls) {
      const layer = this.network.layers[layerIndex];
      const w = layer.weights[to][from];
      // SVG attributes cannot use CSS var() — literal colors instead.
      el.setAttribute('stroke', w >= 0 ? '#5fd3ff' : '#ff6b6b');
      el.setAttribute('stroke-opacity', String(Math.min(0.7, 0.06 + Math.abs(w) * 0.25)));
      el.setAttribute('stroke-width', String(Math.min(2, 0.3 + Math.abs(w) * 0.5)));
    }
  }

  /** Briefly animate information flowing left → right. */
  animateFlow() {
    let delay = 0;
    this.connectionEls.forEach(({ el, layerIndex }) => {
      setTimeout(() => {
        el.classList.add('nn-flow');
        setTimeout(() => el.classList.remove('nn-flow'), 350);
      }, delay + layerIndex * 120);
    });
  }
}

/** Map an activation value in [-1, 1] to a color (blue = negative, orange = positive). */
function activationColor(v) {
  return v >= 0 ? '#ffb454' : '#5fd3ff';
}
