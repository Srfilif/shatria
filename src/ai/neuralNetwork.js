/**
 * neuralNetwork.js — Tiny educational feed-forward neural network.
 *
 * A minimal but REAL multilayer perceptron: forward pass, backpropagation
 * and gradient descent, all implemented by hand in plain JavaScript so
 * every number can be inspected and understood. No ML library involved.
 *
 * Architecture (default): Input(10) → Hidden(24, tanh) → Hidden(16, tanh) → Output(1, tanh)
 * The output is a value estimate of the position in [-1, 1]: +1 looks like
 * a winning position, -1 like a losing one.
 */

import { FEATURE_DIM } from '../chess/board.js';

/** Hyperbolic tangent — squashes any number into (-1, 1). */
export function tanh(x) { return Math.tanh(x); }
/** Derivative of tanh given the *output* (fast: dtanh/dx = 1 - y²). */
export function tanhDeriv(y) { return 1 - y * y; }

/** ReLU keeps positives, zeroes negatives — a modern alternative to tanh. */
export function relu(x) { return x > 0 ? x : 0; }
export function reluDeriv(y) { return y > 0 ? 1 : 0; }

/** Sigmoid squashes into (0, 1) — used when an output means "probability". */
export function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }
export function sigmoidDeriv(y) { return y * (1 - y); }

export const ACTIVATIONS = {
  tanh: { fn: tanh, deriv: tanhDeriv },
  relu: { fn: relu, deriv: reluDeriv },
  sigmoid: { fn: sigmoid, deriv: sigmoidDeriv },
};

/** Xavier-style random weight: small numbers centred on 0. */
function randomWeight(scale) {
  return (Math.random() * 2 - 1) * scale;
}

export class Layer {
  constructor(inputSize, outputSize, activationName = 'tanh') {
    this.inputSize = inputSize;
    this.outputSize = outputSize;
    this.activation = ACTIVATIONS[activationName] || ACTIVATIONS.tanh;
    this.activationName = activationName;

    // weights[j][i]: weight from input i to neuron j. biases[j]: per-neuron.
    this.weights = [];
    this.biases = [];
    const scale = Math.sqrt(1 / inputSize);
    for (let j = 0; j < outputSize; j++) {
      this.weights.push(Array.from({ length: inputSize }, () => randomWeight(scale)));
      this.biases.push(0);
    }

    // Cached forward-pass values (exposed to the visualizer).
    this.lastInput = null;
    this.lastPreActivation = null; // z = Wx + b
    this.lastOutput = null;        // a = activation(z)
  }

  /** Forward pass: output[j] = activation( Σᵢ w[j][i]·x[i] + b[j] ). */
  forward(input) {
    this.lastInput = input.slice();
    const z = new Array(this.outputSize);
    const a = new Array(this.outputSize);
    for (let j = 0; j < this.outputSize; j++) {
      const w = this.weights[j];
      let sum = this.biases[j];
      for (let i = 0; i < this.inputSize; i++) sum += w[i] * input[i];
      z[j] = sum;
      a[j] = this.activation.fn(sum);
    }
    this.lastPreActivation = z;
    this.lastOutput = a;
    return a;
  }

  /**
   * Backpropagation for this layer.
   * @param {number[]} outputGradient dL/d(output of this layer)
   * @returns {number[]} dL/d(input of this layer) — the gradient for the previous layer
   */
  backward(outputGradient, learningRate) {
    const dZ = new Array(this.outputSize);
    for (let j = 0; j < this.outputSize; j++) {
      // Chain rule: error at output × derivative of the activation function.
      dZ[j] = outputGradient[j] * this.activation.deriv(this.lastOutput[j]);
    }

    // dL/dInput[i] = Σ_j dZ[j] · weight[j][i] — chain rule back to the
    // previous layer.
    const inputGradient = new Array(this.inputSize).fill(0);
    for (let i = 0; i < this.inputSize; i++) {
      let g = 0;
      for (let j = 0; j < this.outputSize; j++) g += dZ[j] * this.weights[j][i];
      inputGradient[i] = g;
    }

    // Gradient descent: w ← w − lr · dL/dw, with dL/dw = dZ[j] · input[i].
    for (let j = 0; j < this.outputSize; j++) {
      const w = this.weights[j];
      for (let i = 0; i < this.inputSize; i++) w[i] -= learningRate * dZ[j] * this.lastInput[i];
      this.biases[j] -= learningRate * dZ[j];
    }
    return inputGradient;
  }

  /** Serialize weights for saving to localStorage / file export. */
  toJSON() {
    return {
      inputSize: this.inputSize,
      outputSize: this.outputSize,
      activationName: this.activationName,
      weights: this.weights,
      biases: this.biases,
    };
  }

  static fromJSON(data) {
    const layer = new Layer(data.inputSize, data.outputSize, data.activationName);
    layer.weights = data.weights;
    layer.biases = data.biases;
    return layer;
  }
}

export class NeuralNetwork {
  /**
   * @param {number[]} sizes e.g. [10, 24, 16, 1]
   * @param {string} activation hidden-layer activation
   */
  constructor(sizes = [FEATURE_DIM, 24, 16, 1], activation = 'tanh') {
    this.sizes = sizes.slice();
    this.layers = [];
    for (let i = 0; i < sizes.length - 1; i++) {
      this.layers.push(new Layer(sizes[i], sizes[i + 1], activation));
    }
    this.activationName = activation;
  }

  /** Run the network on an input vector; returns output activations. */
  predict(input) {
    let a = input;
    for (const layer of this.layers) a = layer.forward(a);
    return a;
  }

  /** Mean squared error over one (input, target) pair after a forward pass. */
  lastLoss(target) {
    const out = this.layers[this.layers.length - 1].lastOutput;
    let sum = 0;
    for (let j = 0; j < out.length; j++) {
      const d = out[j] - target[j];
      sum += d * d;
    }
    return sum / out.length;
  }

  /**
   * One training step: forward pass → compute output error → backpropagate
   * → update weights. Returns the MSE loss before the update.
   */
  trainStep(input, target, learningRate) {
    const output = this.predict(input);
    const loss = this.lastLoss(target);
    // dL/dOutput for MSE: (y − t) · 2/n. The constant 2/n is folded into the
    // learning rate for simplicity — classic educational simplification.
    const outSize = output.length;
    let gradient = output.map((y, j) => (y - target[j]) * (2 / outSize));
    for (let i = this.layers.length - 1; i >= 0; i--) {
      gradient = this.layers[i].backward(gradient, learningRate);
    }
    return loss;
  }

  /** Fit an array of samples in one go. Returns average loss. */
  trainBatch(samples, learningRate) {
    let total = 0;
    for (const { input, target } of samples) {
      total += this.trainStep(input, target, learningRate);
    }
    return total / Math.max(1, samples.length);
  }

  toJSON() {
    return {
      sizes: this.sizes,
      activation: this.activationName,
      layers: this.layers.map(l => l.toJSON()),
    };
  }

  static fromJSON(data) {
    const net = new NeuralNetwork(data.sizes, data.activation);
    net.layers = data.layers.map(l => Layer.fromJSON(l));
    net.sizes = data.sizes;
    return net;
  }

  /** Rough parameter count (for the dashboard "Network" card). */
  parameterCount() {
    return this.layers.reduce(
      (sum, l) => sum + l.inputSize * l.outputSize + l.outputSize, 0
    );
  }
}

/** Build a network from an architecture string like "10-24-16-1". */
export function networkFromArchitecture(architecture) {
  const sizes = architecture.split('-').map(n => parseInt(n, 10)).filter(n => n > 0);
  if (sizes.length < 2) return null;
  return new NeuralNetwork(sizes);
}
