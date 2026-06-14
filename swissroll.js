/**
 * Swiss Roll Math, PCA, Isomap, and Neural Network Solver Engine
 * Designed for intuitive, dependency-free in-browser math execution.
 */

class SwissRollManager {
  constructor() {
    this.points = []; // Array of objects: { x, y, z, t, height, color }
    this.centeredPoints = []; // Centered coordinates for PCA
    this.mean = { x: 0, y: 0, z: 0 };
    
    // PCA Results
    this.pcaResults = null;
    this.projectedPoints = [];

    // Isomap Results
    this.adj = [];
    this.isomapResults = null;
    this.graphConnected = true;
    this.componentsCount = 1;
  }

  generateData(numPoints = 600, noise = 0.05, tightness = 1.5) {
    this.points = [];
    const tMin = 1.5 * Math.PI;
    const tMax = 4.5 * Math.PI;
    const heightMax = 15;

    for (let i = 0; i < numPoints; i++) {
      const t = tMin + (tMax - tMin) * Math.random();
      const height = heightMax * Math.random();

      let x = tightness * t * Math.cos(t);
      let z = tightness * t * Math.sin(t);
      let y = height;

      if (noise > 0) {
        x += this.randomNormal() * noise;
        y += this.randomNormal() * noise;
        z += this.randomNormal() * noise;
      }

      const hue = ((t - tMin) / (tMax - tMin)) * 280;
      const color = `hsl(${hue}, 85%, 50%)`;

      this.points.push({ x, y, z, t, height, color });
    }

    this.points.sort((a, b) => a.t - b.t);
    this.computePCA();
    return this.points;
  }

  randomNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  computePCA() {
    const N = this.points.length;
    if (N === 0) return;

    let sumX = 0, sumY = 0, sumZ = 0;
    for (const p of this.points) {
      sumX += p.x;
      sumY += p.y;
      sumZ += p.z;
    }
    this.mean.x = sumX / N;
    this.mean.y = sumY / N;
    this.mean.z = sumZ / N;

    this.centeredPoints = this.points.map(p => ({
      x: p.x - this.mean.x,
      y: p.y - this.mean.y,
      z: p.z - this.mean.z
    }));

    const cov = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ];

    for (const p of this.centeredPoints) {
      cov[0][0] += p.x * p.x;
      cov[0][1] += p.x * p.y;
      cov[0][2] += p.x * p.z;

      cov[1][0] += p.y * p.x;
      cov[1][1] += p.y * p.y;
      cov[1][2] += p.y * p.z;

      cov[2][0] += p.z * p.x;
      cov[2][1] += p.z * p.y;
      cov[2][2] += p.z * p.z;
    }

    const divisor = N - 1;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cov[r][c] /= divisor;
      }
    }

    this.covarianceMatrix = cov;

    const { eigenvalues, eigenvectors } = this.jacobi3x3(cov);

    const totalEigenvalueSum = eigenvalues.reduce((sum, val) => sum + val, 0);
    const explainedVarianceRatio = eigenvalues.map(val => val / totalEigenvalueSum);

    this.pcaResults = {
      eigenvalues,
      eigenvectors,
      explainedVarianceRatio
    };

    const pc1 = eigenvectors[0];
    const pc2 = eigenvectors[1];

    this.projectedPoints = this.centeredPoints.map(p => {
      const u = p.x * pc1[0] + p.y * pc1[1] + p.z * pc1[2];
      const v = p.x * pc2[0] + p.y * pc2[1] + p.z * pc2[2];
      return { u, v };
    });
  }

  jacobi3x3(A) {
    let V = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
    let D = [
      [A[0][0], A[0][1], A[0][2]],
      [A[1][0], A[1][1], A[1][2]],
      [A[2][0], A[2][1], A[2][2]]
    ];
    
    const maxIterations = 50;
    const epsilon = 1e-9;
    
    for (let iter = 0; iter < maxIterations; iter++) {
      let row = 0, col = 1;
      let maxVal = Math.abs(D[0][1]);
      if (Math.abs(D[0][2]) > maxVal) {
        maxVal = Math.abs(D[0][2]);
        row = 0; col = 2;
      }
      if (Math.abs(D[1][2]) > maxVal) {
        maxVal = Math.abs(D[1][2]);
        row = 1; col = 2;
      }
      
      if (maxVal < epsilon) break;
      
      let theta = 0.5 * (D[col][col] - D[row][row]) / D[row][col];
      let t = 1.0 / (Math.abs(theta) + Math.sqrt(1.0 + theta * theta));
      if (theta < 0) t = -t;
      let c = 1.0 / Math.sqrt(1.0 + t * t);
      let s = t * c;
      let tau = s / (1.0 + c);
      
      let tempRowRow = D[row][row] - t * D[row][col];
      let tempColCol = D[col][col] + t * D[row][col];
      D[row][row] = tempRowRow;
      D[col][col] = tempColCol;
      D[row][col] = 0;
      D[col][row] = 0;
      
      for (let i = 0; i < 3; i++) {
        if (i !== row && i !== col) {
          let tempRow = D[i][row] - s * (D[i][col] + tau * D[i][row]);
          let tempCol = D[i][col] + s * (D[i][row] - tau * D[i][col]);
          D[i][row] = D[row][i] = tempRow;
          D[i][col] = D[col][i] = tempCol;
        }
      }
      
      for (let i = 0; i < 3; i++) {
        let tempRow = V[i][row] - s * (V[i][col] + tau * V[i][row]);
        let tempCol = V[i][col] + s * (V[i][row] - tau * V[i][col]);
        V[i][row] = tempRow;
        V[i][col] = tempCol;
      }
    }
    
    let eigenvalues = [D[0][0], D[1][1], D[2][2]];
    let eigenvectors = [
      [V[0][0], V[1][0], V[2][0]],
      [V[0][1], V[1][1], V[2][1]],
      [V[0][2], V[1][2], V[2][2]]
    ];
    
    let indices = [0, 1, 2];
    indices.sort((a, b) => eigenvalues[b] - eigenvalues[a]);
    
    return {
      eigenvalues: indices.map(i => eigenvalues[i]),
      eigenvectors: indices.map(i => eigenvectors[i])
    };
  }

  // ==========================================================================
  // ISOMAP MATHEMATICAL SUITE
  // ==========================================================================
  computeIsomap(k = 8) {
    const N = this.points.length;
    if (N === 0) return;

    this.buildKNNGraph(k);
    this.checkGraphConnectivity();

    const D = new Array(N);
    for (let i = 0; i < N; i++) {
      D[i] = this.runDijkstra(i);
    }

    let maxFiniteDist = 0;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (D[i][j] !== Infinity && D[i][j] > maxFiniteDist) {
          maxFiniteDist = D[i][j];
        }
      }
    }
    
    const penaltyDist = maxFiniteDist > 0 ? maxFiniteDist * 3.0 : 100.0;
    
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (D[i][j] === Infinity) {
          D[i][j] = penaltyDist;
        }
      }
    }

    this.isomapResults = this.computeMDS(D, N);
  }

  getEuclideanDistance(i, j) {
    const p1 = this.points[i];
    const p2 = this.points[j];
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    const dz = p1.z - p2.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  buildKNNGraph(k) {
    const N = this.points.length;
    this.adj = Array.from({ length: N }, () => []);

    for (let i = 0; i < N; i++) {
      const dists = [];
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        dists.push({ node: j, dist: this.getEuclideanDistance(i, j) });
      }

      dists.sort((a, b) => a.dist - b.dist);

      for (let m = 0; m < Math.min(k, dists.length); m++) {
        const neighbor = dists[m];
        this.adj[i].push({ node: neighbor.node, weight: neighbor.dist });
      }
    }

    for (let i = 0; i < N; i++) {
      for (const edge of this.adj[i]) {
        const j = edge.node;
        const exists = this.adj[j].some(e => e.node === i);
        if (!exists) {
          this.adj[j].push({ node: i, weight: edge.weight });
        }
      }
    }
  }

  checkGraphConnectivity() {
    const N = this.points.length;
    const visited = new Array(N).fill(false);
    let components = 0;

    for (let i = 0; i < N; i++) {
      if (!visited[i]) {
        components++;
        const queue = [i];
        visited[i] = true;
        
        while (queue.length > 0) {
          const u = queue.shift();
          for (const edge of this.adj[u]) {
            const v = edge.node;
            if (!visited[v]) {
              visited[v] = true;
              queue.push(v);
            }
          }
        }
      }
    }

    this.componentsCount = components;
    this.graphConnected = (components === 1);
  }

  runDijkstra(start) {
    const N = this.points.length;
    const dist = new Array(N).fill(Infinity);
    const visited = new Array(N).fill(false);
    
    dist[start] = 0;

    for (let step = 0; step < N; step++) {
      let u = -1;
      let minDist = Infinity;
      for (let i = 0; i < N; i++) {
        if (!visited[i] && dist[i] < minDist) {
          minDist = dist[i];
          u = i;
        }
      }

      if (u === -1) break;
      visited[u] = true;

      for (const edge of this.adj[u]) {
        const v = edge.node;
        const weight = edge.weight;
        if (!visited[v] && dist[u] + weight < dist[v]) {
          dist[v] = dist[u] + weight;
        }
      }
    }

    return dist;
  }

  findShortestPath(start, end) {
    const N = this.points.length;
    const dist = new Array(N).fill(Infinity);
    const prev = new Array(N).fill(-1);
    const visited = new Array(N).fill(false);

    dist[start] = 0;

    for (let step = 0; step < N; step++) {
      let u = -1;
      let minDist = Infinity;
      for (let i = 0; i < N; i++) {
        if (!visited[i] && dist[i] < minDist) {
          minDist = dist[i];
          u = i;
        }
      }

      if (u === -1 || u === end) break;
      visited[u] = true;

      for (const edge of this.adj[u]) {
        const v = edge.node;
        const weight = edge.weight;
        if (!visited[v] && dist[u] + weight < dist[v]) {
          dist[v] = dist[u] + weight;
          prev[v] = u;
        }
      }
    }

    const path = [];
    if (dist[end] !== Infinity) {
      let curr = end;
      while (curr !== -1) {
        path.push(curr);
        curr = prev[curr];
      }
      path.reverse();
    }

    return {
      path,
      distance: dist[end]
    };
  }

  computeMDS(D, N) {
    const D2 = new Array(N);
    for (let i = 0; i < N; i++) {
      D2[i] = new Array(N);
      for (let j = 0; j < N; j++) {
        D2[i][j] = D[i][j] * D[i][j];
      }
    }

    const rowMeans = new Array(N).fill(0);
    let totalSum = 0;
    for (let i = 0; i < N; i++) {
      let rSum = 0;
      for (let j = 0; j < N; j++) {
        rSum += D2[i][j];
      }
      rowMeans[i] = rSum / N;
      totalSum += rSum;
    }
    const meanAll = totalSum / (N * N);

    const B = new Array(N);
    for (let i = 0; i < N; i++) {
      B[i] = new Array(N);
      for (let j = 0; j < N; j++) {
        B[i][j] = -0.5 * (D2[i][j] - rowMeans[i] - rowMeans[j] + meanAll);
      }
    }

    const ev1 = this.powerIteration(B, N, null);
    if (!ev1) return null;

    const B_deflated = new Array(N);
    for (let i = 0; i < N; i++) {
      B_deflated[i] = new Array(N);
      for (let j = 0; j < N; j++) {
        B_deflated[i][j] = B[i][j] - ev1.eigenvalue * ev1.eigenvector[i] * ev1.eigenvector[j];
      }
    }

    const ev2 = this.powerIteration(B_deflated, N, ev1.eigenvector);
    if (!ev2) return null;

    const l1 = Math.max(0, ev1.eigenvalue);
    const l2 = Math.max(0, ev2.eigenvalue);
    const s1 = Math.sqrt(l1);
    const s2 = Math.sqrt(l2);

    const coords = new Array(N);
    for (let i = 0; i < N; i++) {
      coords[i] = {
        u: s1 * ev1.eigenvector[i],
        v: s2 * ev2.eigenvector[i]
      };
    }

    return {
      coords,
      eigenvalues: [l1, l2]
    };
  }

  powerIteration(A, N, orthoVector) {
    let v = new Array(N);
    for (let i = 0; i < N; i++) {
      v[i] = Math.random() - 0.5;
    }

    if (orthoVector) {
      let dot = 0;
      for (let i = 0; i < N; i++) dot += v[i] * orthoVector[i];
      for (let i = 0; i < N; i++) v[i] -= dot * orthoVector[i];
    }

    let norm = 0;
    for (let i = 0; i < N; i++) norm += v[i] * v[i];
    norm = Math.sqrt(norm);
    if (norm < 1e-8) return null;
    for (let i = 0; i < N; i++) v[i] /= norm;

    const maxIter = 120;
    const tol = 1e-7;
    let eigenvalue = 0;

    for (let iter = 0; iter < maxIter; iter++) {
      const nextV = new Array(N).fill(0);

      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          nextV[i] += A[i][j] * v[j];
        }
      }

      if (orthoVector) {
        let dot = 0;
        for (let i = 0; i < N; i++) dot += nextV[i] * orthoVector[i];
        for (let i = 0; i < N; i++) nextV[i] -= dot * orthoVector[i];
      }

      let nextEigenvalue = 0;
      for (let i = 0; i < N; i++) nextEigenvalue += v[i] * nextV[i];

      let nextNorm = 0;
      for (let i = 0; i < N; i++) nextNorm += nextV[i] * nextV[i];
      nextNorm = Math.sqrt(nextNorm);
      if (nextNorm < 1e-8) break;

      for (let i = 0; i < N; i++) nextV[i] /= nextNorm;

      let diff = 0;
      for (let i = 0; i < N; i++) {
        const d = Math.abs(v[i]) - Math.abs(nextV[i]);
        diff += d * d;
      }

      v = nextV;
      eigenvalue = nextEigenvalue;

      if (diff < tol) break;
    }

    return {
      eigenvector: v,
      eigenvalue
    };
  }
}

/**
 * 2D PCA & Linear Projection Demo Manager (Tab 1)
 */
class LinearPCADemoManager {
  constructor() {
    this.points = [];
    this.optimalAngle = 0;
    this.maxVariance = 0;
    this.minError = 0;
    this.totalSumSq = 0;
  }

  generateData(type = 'ellipse', numPoints = 200) {
    this.points = [];
    
    if (type === 'ellipse') {
      const slantAngle = 25 * Math.PI / 180;
      const majorStd = 6.0;
      const minorStd = 1.8;

      for (let i = 0; i < numPoints; i++) {
        const u1 = this.randomNormal() * majorStd;
        const u2 = this.randomNormal() * minorStd;

        const x = u1 * Math.cos(slantAngle) - u2 * Math.sin(slantAngle);
        const y = u1 * Math.sin(slantAngle) + u2 * Math.cos(slantAngle);

        const minU1 = -3 * majorStd;
        const maxU1 = 3 * majorStd;
        const ratio = Math.max(0, Math.min(1, (u1 - minU1) / (maxU1 - minU1)));
        const hue = ratio * 280;
        const color = `hsl(${hue}, 85%, 50%)`;

        this.points.push({ x, y, color });
      }
    } else if (type === 'curved') {
      const r = 6.0;
      const tMin = -0.75 * Math.PI;
      const tMax = 0.75 * Math.PI;

      for (let i = 0; i < numPoints; i++) {
        const t = tMin + (tMax - tMin) * Math.random();
        const radialNoise = (Math.random() - 0.5) * 1.5;
        const currR = r + radialNoise;

        const x = currR * Math.cos(t) - 1.5;
        const y = currR * Math.sin(t);

        const ratio = (t - tMin) / (tMax - tMin);
        const hue = ratio * 280;
        const color = `hsl(${hue}, 85%, 50%)`;

        this.points.push({ x, y, color });
      }
    }

    this.centerData();
    this.computeOptimalPCA();
    return this.points;
  }

  randomNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  centerData() {
    const N = this.points.length;
    if (N === 0) return;

    let sumX = 0, sumY = 0;
    for (const p of this.points) {
      sumX += p.x;
      sumY += p.y;
    }
    const meanX = sumX / N;
    const meanY = sumY / N;

    for (const p of this.points) {
      p.x -= meanX;
      p.y -= meanY;
    }

    this.totalSumSq = 0;
    for (const p of this.points) {
      this.totalSumSq += p.x * p.x + p.y * p.y;
    }
  }

  computeOptimalPCA() {
    const N = this.points.length;
    if (N === 0) return;

    let cxx = 0, cyy = 0, cxy = 0;
    for (const p of this.points) {
      cxx += p.x * p.x;
      cyy += p.y * p.y;
      cxy += p.x * p.y;
    }

    const divisor = N - 1;
    cxx /= divisor;
    cyy /= divisor;
    cxy /= divisor;

    this.optimalAngle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    
    if (this.optimalAngle < 0) {
      this.optimalAngle += Math.PI;
    }

    const trace = cxx + cyy;
    const det = cxx * cyy - cxy * cxy;
    const eigenvalue1 = 0.5 * (trace + Math.sqrt(trace * trace - 4 * det));
    
    this.maxVariance = eigenvalue1;
  }

  calculateProjectionStats(angleRad) {
    const N = this.points.length;
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);

    let sumSqProj = 0;
    let sumSqError = 0;

    const projections = this.points.map(p => {
      const val = p.x * cosA + p.y * sinA;
      const projX = val * cosA;
      const projY = val * sinA;

      const dx = p.x - projX;
      const dy = p.y - projY;
      const err = dx * dx + dy * dy;

      sumSqProj += val * val;
      sumSqError += err;

      return {
        val,
        x: projX,
        y: projY,
        origX: p.x,
        origY: p.y,
        color: p.color
      };
    });

    const variance = sumSqProj / (N - 1);
    const reconstructionError = sumSqError;

    return {
      projections,
      variance,
      reconstructionError,
      totalSumSq: this.totalSumSq
    };
  }
}

// ==========================================================================
// DENSE LAYER & NEURAL NETWORK IN-BROWSER LIBRARY (Tab 4 Math Engine)
// ==========================================================================

class DenseLayer {
  constructor(inputSize, outputSize, activation = 'tanh') {
    this.inputSize = inputSize;
    this.outputSize = outputSize;
    this.activation = activation;

    // Xavier/Glorot Initialization for Tanh activation
    const limit = Math.sqrt(6.0 / (inputSize + outputSize));
    this.weights = Array.from({ length: outputSize }, () =>
      Array.from({ length: inputSize }, () => (Math.random() * 2 - 1) * limit)
    );
    this.biases = new Array(outputSize).fill(0);

    // Activations and backprop vectors
    this.inputs = null;
    this.outputs = null;
    
    // Gradients
    this.dWeights = Array.from({ length: outputSize }, () => new Array(inputSize).fill(0));
    this.dBiases = new Array(outputSize).fill(0);
  }

  forward(inputs) {
    this.inputs = inputs;
    const outputs = new Array(this.outputSize);
    
    for (let i = 0; i < this.outputSize; i++) {
      let sum = this.biases[i];
      for (let j = 0; j < this.inputSize; j++) {
        sum += this.weights[i][j] * inputs[j];
      }
      outputs[i] = this.activate(sum);
    }
    this.outputs = outputs;
    return outputs;
  }

  activate(x) {
    if (this.activation === 'tanh') {
      return Math.tanh(x);
    } else if (this.activation === 'linear') {
      return x;
    }
    return x;
  }

  backward(dOutputs) {
    const dInputs = new Array(this.inputSize).fill(0);

    for (let i = 0; i < this.outputSize; i++) {
      let actDeriv = 1.0;
      if (this.activation === 'tanh') {
        const val = this.outputs[i];
        actDeriv = 1.0 - val * val; // derivative of tanh
      }

      // Delta of the neuron
      const delta = dOutputs[i] * actDeriv;

      // Accumulate gradients for weights & biases
      for (let j = 0; j < this.inputSize; j++) {
        this.dWeights[i][j] += delta * this.inputs[j];
        dInputs[j] += delta * this.weights[i][j]; // Gradients flowing back
      }
      this.dBiases[i] += delta;
    }

    return dInputs;
  }

  updateWeights(lr) {
    // Gradient descent updates
    for (let i = 0; i < this.outputSize; i++) {
      for (let j = 0; j < this.inputSize; j++) {
        // Simple Gradient clipping to prevent instability in deep architectures
        let dw = this.dWeights[i][j];
        if (dw > 5) dw = 5;
        if (dw < -5) dw = -5;

        this.weights[i][j] -= lr * dw;
        this.dWeights[i][j] = 0; // Reset
      }
      let db = this.dBiases[i];
      if (db > 5) db = 5;
      if (db < -5) db = -5;

      this.biases[i] -= lr * db;
      this.dBiases[i] = 0; // Reset
    }
  }
}

class NeuralNetwork {
  constructor(layerSizes, activations = []) {
    this.layers = [];
    for (let i = 0; i < layerSizes.length - 1; i++) {
      const act = activations[i] || (i === layerSizes.length - 2 ? 'linear' : 'tanh');
      this.layers.push(new DenseLayer(layerSizes[i], layerSizes[i + 1], act));
    }
  }

  forward(inputs) {
    let curr = inputs;
    for (const layer of this.layers) {
      curr = layer.forward(curr);
    }
    return curr;
  }

  backward(dLoss) {
    let curr = dLoss;
    for (let i = this.layers.length - 1; i >= 0; i--) {
      curr = this.layers[i].backward(curr);
    }
  }

  updateWeights(lr) {
    for (const layer of this.layers) {
      layer.updateWeights(lr);
    }
  }

  /**
   * Executes a single forward and backward step, returns Loss
   */
  trainStep(input, target, lr) {
    const pred = this.forward(input);
    const dLoss = new Array(pred.length);
    let loss = 0;

    for (let i = 0; i < pred.length; i++) {
      const diff = pred[i] - target[i];
      dLoss[i] = diff; // dLoss/dPred = (y_pred - y_target) for MSE
      loss += 0.5 * diff * diff;
    }

    this.backward(dLoss);
    this.updateWeights(lr);
    return loss;
  }

  /**
   * Specifically extracts bottleneck 2D activation for Autoencoder mode
   * (Assumes layer[1] size is 2, i.e., 3 -> 32 -> 2)
   */
  getBottleneck(input) {
    let curr = input;
    curr = this.layers[0].forward(curr); // 3 -> 32
    curr = this.layers[1].forward(curr); // 32 -> 2
    return curr;
  }
}

// Export for module/global usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SwissRollManager, LinearPCADemoManager, DenseLayer, NeuralNetwork };
} else {
  window.SwissRollManager = SwissRollManager;
  window.LinearPCADemoManager = LinearPCADemoManager;
  window.DenseLayer = DenseLayer;
  window.NeuralNetwork = NeuralNetwork;
}
