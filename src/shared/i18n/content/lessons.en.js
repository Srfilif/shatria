/**
 * lessons.en.js — English overrides for the authored (Spanish) AI lessons.
 *
 * Keyed by lesson id; merged by `localizeLesson`. Demo descriptors are
 * locale-free and stay in `src/data/lessons.js`.
 */

export const LESSON_OVERRIDES_EN = {
  'what-is-ai': {
    title: 'What is AI?',
    summary: 'Programs that perform tasks that normally require human intelligence.',
    body: `An Artificial Intelligence is a system that makes decisions to reach a goal.
      In this lab the goal is "to win the chess game". There are many approaches:
      human-written rules (heuristic agent), exhaustive search (like Deep Blue) or
      learning from data and rewards (our RL agent). All of them are AI: they differ
      in WHERE they get their knowledge FROM.`,
  },
  'what-is-ml': {
    title: 'What is Machine Learning?',
    summary: 'Instead of programming rules, the program learns patterns from examples.',
    body: `Classic programming: Rules + Data → Answers.
      Machine Learning: Data + Answers → Rules (the "model").
      In the lab: the agent plays thousands of games (data) and tunes its neural network
      to estimate which positions are good. Nobody programmed "the queen is worth 9": it
      can discover it from rewards alone.`,
  },
  'what-is-rl': {
    title: 'What is Reinforcement Learning?',
    summary: 'Learning by trial and error using rewards.',
    body: `RL learns from INTERACTION, not from labelled examples. The agent takes an action,
      receives a reward and tunes its behavior to maximize total long-term reward. It is
      the loop: State → Action → Reward → New state → …
      Turn it on in the Training section and watch the agent improve over episodes.`,
  },
  agent: {
    title: 'What is an agent?',
    summary: 'The one that observes, decides and acts inside the environment.',
    body: `An agent is the entity that perceives the environment (the board), decides (uses its
      policy) and acts (moves a piece). In Chess AI Lab you have 4 agents: Random, Heuristic,
      RL and Neural Network. They all share the same "body" (the chess engine) but a
      different "brain".`,
  },
  state: {
    title: 'What is a state?',
    summary: 'A complete description of the situation at a given moment.',
    body: `In chess a state includes: the position of all 32 pieces, whose move it is,
      castling rights, en passant possibility and the 50-move counter. The agent does not
      watch the game "on video": only the current state. That is why representation
      (Board → Input) is critical: if important data is missing from the state, the
      agent cannot use it.`,
  },
  action: {
    title: 'What is an action?',
    summary: 'Each available decision the agent can execute.',
    body: `An action is a legal move. From the starting position there are 20 possible
      actions (16 pawn moves + 4 knight moves). Complex positions have more than 50. The
      action set changes in every state, and actions that look good ("capture the queen")
      can be traps ("…and lose the knight on the next move").`,
  },
  reward: {
    title: 'What is a reward?',
    summary: 'The number that tells the agent whether something went well or badly.',
    body: `The reward is the ONLY "good/bad" signal in RL. Capturing a piece, giving check or
      winning the game produce rewards; losing material or the game produce punishments. In
      the Chess → REWARD CONFIGURATION section you can change these values: raise "Capture
      Pawn" to +10 and watch the agent become a pawn hunter.`,
  },
  policy: {
    title: 'What is a policy?',
    summary: "The agent's strategy: what to do in each state.",
    body: `Policy π is the function that assigns each state an action (or a probability of
      each action). In our lab the policy is implicit: the neural network estimates the
      value of each position and the agent picks the move leading to the most valuable
      state. Training = improving the policy. The heuristic agent has a human-written
      policy; the RL agent's one emerges from training.`,
  },
  'neural-network': {
    title: 'What is a neural network?',
    summary: 'Layers of math units that turn numbers into predictions.',
    body: `An artificial neural network is a stack of mathematical transformations:
      multiplications by weights, bias additions and activation functions. Nothing
      mystical: chained linear algebra. Explore this lab's Neural Network section: each
      circle is a number computed in real time and each line a real network weight.`,
  },
  weights: {
    title: 'What are weights?',
    summary: 'The adjustable numbers that encode what was learned.',
    body: `A weight w multiplies an input: w·x. If w is large and positive, that input
      "pushes" strongly upward; if negative, downward. Everything the network "knows" is
      stored in its weights: training means finding better weights, not changing the
      code. In the visualizer, thick blue lines are strong positive weights; red ones,
      negative.`,
  },
  activation: {
    title: 'What is an activation function?',
    summary: 'The curve that decides how much each neuron "passes".',
    body: `Without nonlinear activations (tanh, ReLU, sigmoid), stacking layers would be
      useless: the product of linear transformations is another linear transformation.
      The activation bends/squashes the result and lets the network represent curves and
      complex decisions. Try the mini-network in the demo: change the activation and
      watch the output change.`,
  },
  backpropagation: {
    title: 'What is backpropagation?',
    summary: 'Sharing the blame for the error backwards through the network.',
    body: `After a prediction, we compute the error (difference between prediction and
      target). With the chain rule, that error is shared backwards: each weight receives
      its share of blame proportional to how much it influenced. That is how weights are
      tuned in the direction that reduces the error. It is "just" chained derivatives —
      look at the demo to see the error flow.`,
  },
  'gradient-descent': {
    title: 'What is gradient descent?',
    summary: 'Walking down the error mountain, step by step.',
    body: `Picture the error as a mountain landscape and the weights as your position. The
      gradient points uphill; to minimize the error, you walk the opposite way. The
      learning rate is the step size: too large → you jump over the valley; too small →
      it takes forever. Tune the learning rate in Training and compare the loss curves.`,
  },
  'exploration-exploitation': {
    title: 'What is exploration vs exploitation?',
    summary: 'The dilemma between trying new things or using what already works.',
    body: `With ε = 1.0 the agent always explores (plays randomly): discovers a lot but wins
      little. With ε = 0 it always exploits: repeats its best known move even when it is
      mediocre. The classic fix is decaying ε over time: explore when young, exploit when
      adult. Move it in the Training section slider and watch the effect on the curves.`,
  },
  overfitting: {
    title: 'What does overfitting mean?',
    summary: 'Memorizing the examples instead of learning the pattern.',
    body: `An overfit agent performs great on positions it already saw and terribly on new
      ones. In RL it looks like an agent that only knows its memorized openings. Remedies:
      more position variety (high ε at the start), smaller networks, replay memory, and
      stopping training when the error on new positions starts rising.`,
  },
  'why-hard': {
    title: 'Why is training a chess AI hard?',
    summary: 'Huge state space and sparse rewards.',
    body: `Chess has more possible positions than atoms in the observable universe (≈10⁴³).
      The key reward (win/lose) arrives only at the END of the game: the "credit
      assignment problem" — which of the 40 moves was responsible? With few games and a
      small network, the agent learns basic material before strategy. That is why our lab
      is an educational model: DeepMind needed millions of games for AlphaZero.`,
  },
};
