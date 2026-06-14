/**
 * Swiss Roll Simulation Coordinator
 * Orchestrates:
 * - Tab 1 (2D PCA Linear Playground)
 * - Tab 2 (3D PCA Swiss Roll Projection)
 * - Tab 3 (3D Isomap Geodesic Unrolling)
 * - Tab 4 (3D/2D Neural Network Manifold Warping & Autoencoder)
 */

document.addEventListener('DOMContentLoaded', () => {
  // ==========================================================================
  // TEMPORARY VARIABLE STORAGE & TAB INITIALIZERS
  // ==========================================================================
  let visualizer3dIsomap = null;
  let visualizer3dNN = null;
  let visualizer2dNN = null;

  // Tab switching listener
  const tabButtons = document.querySelectorAll('.nav-tabs .tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('disabled') || btn.classList.contains('active')) return;

      // Update active button
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Update active tab content
      const targetTab = btn.getAttribute('data-tab');
      tabContents.forEach(content => {
        if (content.id === `content-${targetTab}`) {
          content.classList.remove('hidden');
        } else {
          content.classList.add('hidden');
        }
      });

      // Pause training loop if leaving Tab 4
      if (targetTab !== 'nn') {
        stopNNTraining();
      }

      // Trigger resize/updates for newly shown canvas elements
      if (targetTab === 'pca-tool' && visualizer2d) {
        visualizer2d.resize();
      } else if (targetTab === 'pca-failure' && visualizer3dPCA) {
        visualizer3dPCA.onWindowResize();
      } else if (targetTab === 'isomap' && visualizer3dIsomap) {
        visualizer3dIsomap.onWindowResize();
      } else if (targetTab === 'nn' && visualizer3dNN && visualizer2dNN) {
        visualizer3dNN.onWindowResize();
        visualizer2dNN.resize();
      }
    });
  });


  // ==========================================================================
  // TAB 1: PCA AS A TOOL (2D LINEAR PLAYGROUND)
  // ==========================================================================
  const demoManager2d = new LinearPCADemoManager();
  const visualizer2d = new LinearPCADemoVisualizer('canvas2d');
  visualizer2d.setDataManager(demoManager2d);

  const dataset2dSelect = document.getElementById('dataset2dSelect');
  const pointCount2d = document.getElementById('pointCount2d');
  const pointCount2dVal = document.getElementById('pointCount2dVal');
  const regenerate2dBtn = document.getElementById('regenerate2dBtn');
  
  const angleSlider = document.getElementById('angleSlider');
  const angleVal = document.getElementById('angleVal');
  const snapPcaBtn = document.getElementById('snapPcaBtn');

  const degValDisplay = document.getElementById('degValDisplay');
  const varMetricVal = document.getElementById('varMetricVal');
  const varMetricBar = document.getElementById('varMetricBar');
  const errMetricVal = document.getElementById('errMetricVal');
  const errMetricBar = document.getElementById('errMetricBar');

  let snapAnimationId = null;

  function update2dDataset() {
    const type = dataset2dSelect.value;
    const count = parseInt(pointCount2d.value);
    pointCount2dVal.textContent = count;

    demoManager2d.generateData(type, count);
    
    const angleDeg = parseInt(angleSlider.value);
    update2dProjection(angleDeg);
  }

  function update2dProjection(angleDeg) {
    const rad = angleDeg * Math.PI / 180;
    visualizer2d.setAngle(rad);

    angleVal.textContent = `${angleDeg}°`;
    degValDisplay.textContent = `${angleDeg.toFixed(1)}°`;

    const variance = visualizer2d.variance || 0;
    const error = visualizer2d.error || 0;
    const totalSumSq = demoManager2d.totalSumSq;
    const N = demoManager2d.points.length;

    const totalVar = N > 1 ? totalSumSq / (N - 1) : 1;
    const varPercent = Math.max(0, Math.min(100, (variance / totalVar) * 100));
    const errPercent = Math.max(0, Math.min(100, 100 - varPercent));

    varMetricVal.textContent = variance.toFixed(2);
    varMetricBar.style.width = `${varPercent}%`;

    errMetricVal.textContent = error.toFixed(1);
    errMetricBar.style.width = `${errPercent}%`;
  }

  function animateSnapToPCA() {
    if (snapAnimationId) cancelAnimationFrame(snapAnimationId);

    const targetRad = demoManager2d.optimalAngle;
    let targetDeg = Math.round(targetRad * 180 / Math.PI);
    
    if (targetDeg > 180) targetDeg -= 180;
    if (targetDeg < 0) targetDeg += 180;

    let startDeg = parseInt(angleSlider.value);
    
    const duration = 500;
    const startTime = performance.now();

    function step(timestamp) {
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / duration);
      const ease = progress * (2 - progress);
      const currentDeg = Math.round(startDeg + (targetDeg - startDeg) * ease);

      angleSlider.value = currentDeg;
      update2dProjection(currentDeg);

      if (progress < 1) {
        snapAnimationId = requestAnimationFrame(step);
      } else {
        snapAnimationId = null;
      }
    }

    snapAnimationId = requestAnimationFrame(step);
  }

  dataset2dSelect.addEventListener('change', update2dDataset);
  pointCount2d.addEventListener('input', () => {
    pointCount2dVal.textContent = pointCount2d.value;
  });
  pointCount2d.addEventListener('change', update2dDataset);
  regenerate2dBtn.addEventListener('click', update2dDataset);
  
  angleSlider.addEventListener('input', (e) => {
    if (snapAnimationId) {
      cancelAnimationFrame(snapAnimationId);
      snapAnimationId = null;
    }
    update2dProjection(parseInt(e.target.value));
  });

  snapPcaBtn.addEventListener('click', animateSnapToPCA);
  update2dDataset();


  // ==========================================================================
  // TAB 2: PCA FAILURE (3D SWISS ROLL)
  // ==========================================================================
  const dataManager3dPCA = new SwissRollManager();
  const visualizer3dPCA = new SwissRollVisualizer('canvas3d');
  visualizer3dPCA.setDataManager(dataManager3dPCA);

  const pointCountInput = document.getElementById('pointCount');
  const pointCountVal = document.getElementById('pointCountVal');
  const noiseLevelInput = document.getElementById('noiseLevel');
  const noiseLevelVal = document.getElementById('noiseLevelVal');
  const spiralTightnessInput = document.getElementById('spiralTightness');
  const spiralTightnessVal = document.getElementById('spiralTightnessVal');
  const regenerateBtn = document.getElementById('regenerateBtn');
  
  const morphSlider = document.getElementById('morphSlider');
  const morphVal = document.getElementById('morphVal');
  const playMorphBtn = document.getElementById('playMorphBtn');
  const resetMorphBtn = document.getElementById('resetMorphBtn');
  const resetCameraBtn = document.getElementById('resetCameraBtn');
  
  const viewportLabel = document.getElementById('viewportLabel');
  const pulseIndicator = document.querySelector('#content-pca-failure .pulse-indicator');

  const pc1VarVal = document.getElementById('pc1VarVal');
  const pc1VarBar = document.getElementById('pc1VarBar');
  const pc2VarVal = document.getElementById('pc2VarVal');
  const pc2VarBar = document.getElementById('pc2VarBar');
  const pc3VarVal = document.getElementById('pc3VarVal');
  const pc3VarBar = document.getElementById('pc3VarBar');

  let morphAnimationId = null;
  let isMorphPlaying = false;
  let isCameraIn2DMode = false;

  function generate3dDataset() {
    const count = parseInt(pointCountInput.value);
    const noise = parseFloat(noiseLevelInput.value);
    const tightness = parseFloat(spiralTightnessInput.value);

    pointCountVal.textContent = count;
    noiseLevelVal.textContent = noise.toFixed(2);
    spiralTightnessVal.textContent = tightness.toFixed(1);

    dataManager3dPCA.generateData(count, noise, tightness);
    visualizer3dPCA.rebuildScene();
    update3dPCAStatistics();

    stopMorphAnimation();
    morphSlider.value = 0;
    morphVal.textContent = '0%';
    visualizer3dPCA.setMorphFactor(0);
    
    viewportLabel.textContent = '3D Space View';
    pulseIndicator.className = 'pulse-indicator green';
    isCameraIn2DMode = false;
  }

  function update3dPCAStatistics() {
    const pca = dataManager3dPCA.pcaResults;
    if (!pca) return;

    const v1 = (pca.explainedVarianceRatio[0] * 100).toFixed(1) + '%';
    const v2 = (pca.explainedVarianceRatio[1] * 100).toFixed(1) + '%';
    const v3 = (pca.explainedVarianceRatio[2] * 100).toFixed(1) + '%';

    pc1VarVal.textContent = v1;
    pc1VarBar.style.width = v1;

    pc2VarVal.textContent = v2;
    pc2VarBar.style.width = v2;

    pc3VarVal.textContent = v3;
    pc3VarBar.style.width = v3;
  }

  function handleMorphSlider(factor) {
    visualizer3dPCA.setMorphFactor(factor);
    morphVal.textContent = Math.round(factor * 100) + '%';

    if (factor >= 0.99) {
      viewportLabel.textContent = '2D Projected View (PCA Subspace)';
      pulseIndicator.className = 'pulse-indicator blue';
      
      if (!isCameraIn2DMode) {
        visualizer3dPCA.transitionCameraTo2D();
        isCameraIn2DMode = true;
      }
    } else {
      viewportLabel.textContent = '3D Space View';
      pulseIndicator.className = 'pulse-indicator green';
      
      if (isCameraIn2DMode && factor < 0.95) {
        visualizer3dPCA.transitionCameraTo3D();
        isCameraIn2DMode = false;
      }
    }
  }

  function toggleMorphAnimation() {
    if (isMorphPlaying) {
      stopMorphAnimation();
    } else {
      startMorphAnimation();
    }
  }

  function startMorphAnimation() {
    let currentVal = parseInt(morphSlider.value);
    if (currentVal >= 100) currentVal = 0;

    isMorphPlaying = true;
    playMorphBtn.textContent = 'Pause Animation';

    function animateStep() {
      if (!isMorphPlaying) return;

      currentVal += 1.5;
      if (currentVal >= 100) {
        currentVal = 100;
        morphSlider.value = currentVal;
        handleMorphSlider(1.0);
        stopMorphAnimation();
      } else {
        morphSlider.value = Math.round(currentVal);
        handleMorphSlider(currentVal / 100);
        morphAnimationId = requestAnimationFrame(animateStep);
      }
    }

    morphAnimationId = requestAnimationFrame(animateStep);
  }

  function stopMorphAnimation() {
    isMorphPlaying = false;
    playMorphBtn.textContent = 'Animate Projection';
    if (morphAnimationId) {
      cancelAnimationFrame(morphAnimationId);
      morphAnimationId = null;
    }
  }

  pointCountInput.addEventListener('input', () => {
    pointCountVal.textContent = pointCountInput.value;
  });
  noiseLevelInput.addEventListener('input', () => {
    noiseLevelVal.textContent = parseFloat(noiseLevelInput.value).toFixed(2);
  });
  spiralTightnessInput.addEventListener('input', () => {
    spiralTightnessVal.textContent = parseFloat(spiralTightnessInput.value).toFixed(1);
  });

  regenerateBtn.addEventListener('click', generate3dDataset);

  morphSlider.addEventListener('input', (e) => {
    stopMorphAnimation();
    const val = parseInt(e.target.value) / 100;
    handleMorphSlider(val);
  });

  playMorphBtn.addEventListener('click', toggleMorphAnimation);
  
  resetMorphBtn.addEventListener('click', () => {
    stopMorphAnimation();
    morphSlider.value = 0;
    handleMorphSlider(0);
  });

  resetCameraBtn.addEventListener('click', () => {
    if (parseFloat(morphSlider.value) >= 99) {
      visualizer3dPCA.transitionCameraTo2D();
    } else {
      visualizer3dPCA.camera.position.set(25, 20, 35);
      visualizer3dPCA.camera.up.set(0, 1, 0);
      visualizer3dPCA.controls.target.set(dataManager3dPCA.mean.x, dataManager3dPCA.mean.y, dataManager3dPCA.mean.z);
      visualizer3dPCA.controls.update();
    }
  });

  generate3dDataset();


  // ==========================================================================
  // TAB 3: STEP-BY-STEP ISOMAP (GEODESIC UNROLLING)
  // ==========================================================================
  const dataManagerIsomap = new SwissRollManager();
  visualizer3dIsomap = new SwissRollVisualizer('canvas3dIsomap');
  
  visualizer3dIsomap.setMode('isomap');
  visualizer3dIsomap.setDataManager(dataManagerIsomap);

  const pointCountIsomap = document.getElementById('pointCountIsomap');
  const pointCountIsomapVal = document.getElementById('pointCountIsomapVal');
  const neighborsK = document.getElementById('neighborsK');
  const neighborsKVal = document.getElementById('neighborsKVal');
  const showKnnCheckbox = document.getElementById('showKnnCheckbox');
  const regenerateIsomapBtn = document.getElementById('regenerateIsomapBtn');

  const morphSliderIsomap = document.getElementById('morphSliderIsomap');
  const morphIsomapVal = document.getElementById('morphIsomapVal');
  const playMorphIsomapBtn = document.getElementById('playMorphIsomapBtn');
  const resetMorphIsomapBtn = document.getElementById('resetMorphIsomapBtn');
  const resetCameraIsomapBtn = document.getElementById('resetCameraIsomapBtn');

  const viewportLabelIsomap = document.getElementById('viewportLabelIsomap');
  const pulseIndicatorIsomap = document.querySelector('#content-isomap .pulse-indicator');
  const isomapWarningCard = document.getElementById('isomapWarningCard');
  const componentsCountVal = document.getElementById('componentsCountVal');

  const nodeAValDisplay = document.getElementById('nodeAValDisplay');
  const nodeBValDisplay = document.getElementById('nodeBValDisplay');
  const eucDistanceDisplay = document.getElementById('eucDistanceDisplay');
  const geoDistanceDisplay = document.getElementById('geoDistanceDisplay');
  const ratioDistanceDisplay = document.getElementById('ratioDistanceDisplay');

  const mdsEv1Display = document.getElementById('mdsEv1Display');
  const mdsEv2Display = document.getElementById('mdsEv2Display');

  let morphIsomapId = null;
  let isMorphIsomapPlaying = false;
  let isCameraIsomap2D = false;

  function generateIsomapDataset() {
    const count = parseInt(pointCountIsomap.value);
    const k = parseInt(neighborsK.value);

    pointCountIsomapVal.textContent = count;
    neighborsKVal.textContent = k;

    mdsEv1Display.textContent = 'Calculating...';
    mdsEv2Display.textContent = 'Calculating...';

    const noise = 0.02;
    const tightness = 2.0; // Spreads spiral layers to prevent k-NN short-circuiting

    setTimeout(() => {
      dataManagerIsomap.generateData(count, noise, tightness);
      dataManagerIsomap.computeIsomap(k);
      
      visualizer3dIsomap.rebuildScene();

      // Check graph connectivity and warn user if disconnected
      componentsCountVal.textContent = dataManagerIsomap.componentsCount;
      if (dataManagerIsomap.graphConnected) {
        isomapWarningCard.classList.add('hidden');
      } else {
        isomapWarningCard.classList.remove('hidden');
      }

      // Display solved eigenvalues
      const mds = dataManagerIsomap.isomapResults;
      if (mds) {
        mdsEv1Display.textContent = mds.eigenvalues[0].toFixed(1);
        mdsEv2Display.textContent = mds.eigenvalues[1].toFixed(1);
      } else {
        mdsEv1Display.textContent = 'Failed';
        mdsEv2Display.textContent = 'Failed';
      }

      // Reset selection state
      visualizer3dIsomap.resetPointSelection();

      // Reset unrolling slider
      stopIsomapMorphAnimation();
      morphSliderIsomap.value = 0;
      morphIsomapVal.textContent = '0%';
      visualizer3dIsomap.setMorphFactor(0);
      
      viewportLabelIsomap.textContent = '3D Space View';
      pulseIndicatorIsomap.className = 'pulse-indicator green';
      isCameraIsomap2D = false;

      // When Isomap dataset changes, reset the Neural Network state as well
      // since the NN uses the active Isomap points and targets
      if (visualizer3dNN) {
        stopNNTraining();
        initNNModels();
      }
    }, 20);
  }

  visualizer3dIsomap.setOnPointSelected((idxA, idxB) => {
    nodeAValDisplay.textContent = idxA !== null ? `#${idxA}` : '-';
    nodeBValDisplay.textContent = idxB !== null ? `#${idxB}` : '-';

    if (idxA !== null && idxB !== null) {
      const eucDist = dataManagerIsomap.getEuclideanDistance(idxA, idxB);
      eucDistanceDisplay.textContent = eucDist.toFixed(2);

      const pathData = dataManagerIsomap.findShortestPath(idxA, idxB);
      if (pathData && pathData.distance !== Infinity) {
        geoDistanceDisplay.textContent = pathData.distance.toFixed(2);
        const ratio = pathData.distance / eucDist;
        ratioDistanceDisplay.textContent = `${ratio.toFixed(2)}x`;
      } else {
        geoDistanceDisplay.textContent = '∞ (Disconnected)';
        ratioDistanceDisplay.textContent = '∞';
      }
    } else {
      eucDistanceDisplay.textContent = '-';
      geoDistanceDisplay.textContent = '-';
      ratioDistanceDisplay.textContent = '-';
    }
  });

  function handleIsomapMorphSlider(factor) {
    visualizer3dIsomap.setMorphFactor(factor);
    morphIsomapVal.textContent = Math.round(factor * 100) + '%';

    if (factor >= 0.99) {
      viewportLabelIsomap.textContent = '2D Unrolled Manifold (MDS Space)';
      pulseIndicatorIsomap.className = 'pulse-indicator blue';
      
      if (!isCameraIsomap2D) {
        visualizer3dIsomap.transitionCameraTo2D();
        isCameraIsomap2D = true;
      }
    } else {
      viewportLabelIsomap.textContent = '3D Space View';
      pulseIndicatorIsomap.className = 'pulse-indicator green';
      
      if (isCameraIsomap2D && factor < 0.95) {
        visualizer3dIsomap.transitionCameraTo3D();
        isCameraIsomap2D = false;
      }
    }
  }

  function toggleIsomapMorphAnimation() {
    if (isMorphIsomapPlaying) {
      stopIsomapMorphAnimation();
    } else {
      startIsomapMorphAnimation();
    }
  }

  function startIsomapMorphAnimation() {
    let currentVal = parseInt(morphSliderIsomap.value);
    if (currentVal >= 100) currentVal = 0;

    isMorphIsomapPlaying = true;
    playMorphIsomapBtn.textContent = 'Pause Animation';

    function animateStep() {
      if (!isMorphIsomapPlaying) return;

      currentVal += 1.5;
      if (currentVal >= 100) {
        currentVal = 100;
        morphSliderIsomap.value = currentVal;
        handleIsomapMorphSlider(1.0);
        stopIsomapMorphAnimation();
      } else {
        morphSliderIsomap.value = Math.round(currentVal);
        handleIsomapMorphSlider(currentVal / 100);
        morphIsomapId = requestAnimationFrame(animateStep);
      }
    }

    morphIsomapId = requestAnimationFrame(animateStep);
  }

  function stopIsomapMorphAnimation() {
    isMorphIsomapPlaying = false;
    playMorphIsomapBtn.textContent = 'Animate Unrolling';
    if (morphIsomapId) {
      cancelAnimationFrame(morphIsomapId);
      morphIsomapId = null;
    }
  }

  pointCountIsomap.addEventListener('input', () => {
    pointCountIsomapVal.textContent = pointCountIsomap.value;
  });
  neighborsK.addEventListener('input', () => {
    neighborsKVal.textContent = neighborsK.value;
  });
  
  showKnnCheckbox.addEventListener('change', (e) => {
    visualizer3dIsomap.setKNNVisible(e.target.checked);
  });

  regenerateIsomapBtn.addEventListener('click', generateIsomapDataset);

  morphSliderIsomap.addEventListener('input', (e) => {
    stopIsomapMorphAnimation();
    const val = parseInt(e.target.value) / 100;
    handleIsomapMorphSlider(val);
  });

  playMorphIsomapBtn.addEventListener('click', toggleIsomapMorphAnimation);
  
  resetMorphIsomapBtn.addEventListener('click', () => {
    stopIsomapMorphAnimation();
    morphSliderIsomap.value = 0;
    handleIsomapMorphSlider(0);
  });

  resetCameraIsomapBtn.addEventListener('click', () => {
    if (parseFloat(morphSliderIsomap.value) >= 99) {
      visualizer3dIsomap.transitionCameraTo2D();
    } else {
      visualizer3dIsomap.camera.position.set(25, 20, 35);
      visualizer3dIsomap.camera.up.set(0, 1, 0);
      visualizer3dIsomap.controls.target.set(dataManagerIsomap.mean.x, dataManagerIsomap.mean.y, dataManagerIsomap.mean.z);
      visualizer3dIsomap.controls.update();
    }
  });

  generateIsomapDataset();


  // ==========================================================================
  // TAB 4: NEURAL WARPING (SUPERVISED MLP VS. SELF-SUPERVISED AUTOENCODER)
  // ==========================================================================
  visualizer3dNN = new SwissRollVisualizer('canvas3dNN');
  visualizer3dNN.setMode('nn');
  visualizer3dNN.setDataManager(dataManagerIsomap); // Share dataset from Tab 3

  visualizer2dNN = new NeuralWarpVisualizer('canvas2dNN');

  // UI elements
  const nnModelSelect = document.getElementById('nnModelSelect');
  const learningRateInput = document.getElementById('learningRate');
  const lrValBadge = document.getElementById('lrVal');
  const hiddenSizeSelect = document.getElementById('hiddenSizeSelect');
  
  const trainToggleBtn = document.getElementById('trainToggleBtn');
  const resetNnWeightsBtn = document.getElementById('resetNnWeightsBtn');

  // Readouts
  const nnEpochCount = document.getElementById('nnEpochCount');
  const nnLossVal = document.getElementById('nnLossVal');
  const nnLossBar = document.getElementById('nnLossBar');

  // Explanations & Titles
  const explanationSupervised = document.getElementById('explanation-supervised');
  const explanationUnsupervised = document.getElementById('explanation-unsupervised');
  const explanationAutoencoder = document.getElementById('explanation-autoencoder');
  
  const nnExplanationTitle = document.getElementById('nnExplanationTitle');
  const canvas2dNNTitle = document.getElementById('canvas2dNNTitle');
  const nnTutorialText = document.getElementById('nnTutorialText');

  // NN State
  let mlpModel = null;
  let autoencoderModel = null;
  let currentEpoch = 0;
  let isNNTraining = false;
  let nnTrainingId = null;
  let scaledIsomapTargets = []; // Target coords pre-scaled for Tanh layer

  // 3D manifold grid coordinates for rendering MLP grid deformation
  let manifoldGrid3D = [];
  const gridRows = 12;
  const gridCols = 12;

  function initNNModels() {
    const hiddenSize = parseInt(hiddenSizeSelect.value);

    // MLP: 3 inputs (X, Y, Z centered) -> Hidden -> 2 outputs (coordinates in range [-1, 1])
    mlpModel = new NeuralNetwork([3, hiddenSize, 2], ['tanh', 'linear']);

    // Autoencoder: 3 inputs -> Hidden -> 2 bottleneck -> Hidden -> 3 reconstructed outputs
    autoencoderModel = new NeuralNetwork([3, hiddenSize, 2, hiddenSize, 3], ['tanh', 'tanh', 'tanh', 'linear']);

    currentEpoch = 0;
    isNNTraining = false;
    trainToggleBtn.textContent = 'Start Training Loop';
    trainToggleBtn.className = 'btn btn-secondary';

    nnEpochCount.textContent = '0';
    nnLossVal.textContent = '0.0000';
    nnLossBar.style.width = '100%';

    // Scale targets to fit [-0.85, 0.85] for optimal Tanh mapping convergence
    prepareSupervisedTargets();

    // Reconstruct the 3D grid templates once
    generateManifoldGridTemplate();

    // Clear visualization mesh from 3D scene
    visualizer3dNN.drawReconstructedMesh(null);

    // Rebuild points and camera inside the 3D viewer
    visualizer3dNN.rebuildScene();

    // Force first visual redraw
    updateNNVisualization();
  }

  function prepareSupervisedTargets() {
    scaledIsomapTargets = [];
    if (!dataManagerIsomap.isomapResults || !dataManagerIsomap.isomapResults.coords) return;

    const coords = dataManagerIsomap.isomapResults.coords;
    const N = coords.length;

    let sumU = 0, sumV = 0;
    for (const c of coords) {
      sumU += c.u;
      sumV += c.v;
    }
    const meanU = sumU / N;
    const meanV = sumV / N;

    let maxAbsU = 0, maxAbsV = 0;
    for (const c of coords) {
      const u = c.u - meanU;
      const v = c.v - meanV;
      if (Math.abs(u) > maxAbsU) maxAbsU = Math.abs(u);
      if (Math.abs(v) > maxAbsV) maxAbsV = Math.abs(v);
    }

    const scaleU = maxAbsU > 0 ? 0.85 / maxAbsU : 1.0;
    const scaleV = maxAbsV > 0 ? 0.85 / maxAbsV : 1.0;

    scaledIsomapTargets = coords.map(c => [
      (c.u - meanU) * scaleU,
      (c.v - meanV) * scaleV
    ]);
  }

  /**
   * Generates a 3D grid wrapping around the Swiss Roll surface
   * representing a regular coordinate grid to observe coordinate space warping
   */
  function generateManifoldGridTemplate() {
    manifoldGrid3D = [];
    
    // Grid bounds matching Swiss roll coordinates
    const tMin = 1.5 * Math.PI;
    const tMax = 4.5 * Math.PI;
    const heightMax = 15;
    const tightness = 2.0; // must match Isomap dataset tightness

    for (let r = 0; r < gridRows; r++) {
      const ratioR = r / (gridRows - 1);
      const height = heightMax * ratioR;
      
      for (let c = 0; c < gridCols; c++) {
        const ratioC = c / (gridCols - 1);
        const t = tMin + (tMax - tMin) * ratioC;

        const x = tightness * t * Math.cos(t);
        const z = tightness * t * Math.sin(t);
        const y = height;

        manifoldGrid3D.push({ x, y, z });
      }
    }
  }

  function updateNNVisualization() {
    const modelType = nnModelSelect.value;
    const points = dataManagerIsomap.points;
    const N = points.length;
    const mean = dataManagerIsomap.mean;

    const predPoints = [];

    // 1. Calculate projected 2D coordinates for all points
    for (let i = 0; i < N; i++) {
      const p = points[i];
      // Neural networks train on centered coordinates
      const input = [p.x - mean.x, p.y - mean.y, p.z - mean.z];
      
      let u = 0, v = 0;

      if (modelType === 'supervised') {
        const pred = mlpModel.forward(input);
        u = pred[0];
        v = pred[1];
      } else if (modelType === 'unsupervised') {
        const pred = mlpModel.forward(input);
        u = pred[0];
        v = pred[1];
      } else if (modelType === 'autoencoder') {
        const bottleneck = autoencoderModel.getBottleneck(input);
        u = bottleneck[0];
        v = bottleneck[1];
      }

      predPoints.push({ x: u, y: v, color: p.color });
    }

    // 2. Generate 2D grid lines representing space warping (MLP modes only)
    const gridLines2D = [];
    
    if (modelType === 'supervised' || modelType === 'unsupervised') {
      const activeModel = mlpModel;

      // Draw rows
      for (let r = 0; r < gridRows; r++) {
        const rowLine = [];
        for (let c = 0; c < gridCols; c++) {
          const pt3D = manifoldGrid3D[r * gridCols + c];
          const input = [pt3D.x - mean.x, pt3D.y - mean.y, pt3D.z - mean.z];
          const pred = activeModel.forward(input);
          rowLine.push({ x: pred[0], y: pred[1] });
        }
        gridLines2D.push(rowLine);
      }

      // Draw columns
      for (let c = 0; c < gridCols; c++) {
        const colLine = [];
        for (let r = 0; r < gridRows; r++) {
          const pt3D = manifoldGrid3D[r * gridCols + c];
          const input = [pt3D.x - mean.x, pt3D.y - mean.y, pt3D.z - mean.z];
          const pred = activeModel.forward(input);
          colLine.push({ x: pred[0], y: pred[1] });
        }
        gridLines2D.push(colLine);
      }
    }

    // Pass points and grid to 2D visualizer
    visualizer2dNN.updateData(predPoints, gridLines2D);

    // 3. Generate 3D wireframe mesh representing reconstructed coordinates (Autoencoder mode only)
    if (modelType === 'autoencoder') {
      const reconstructedPoints3D = [];
      
      for (const pt3D of manifoldGrid3D) {
        const input = [pt3D.x - mean.x, pt3D.y - mean.y, pt3D.z - mean.z];
        const reconstructedCentered = autoencoderModel.forward(input);
        
        // Add back mean to position correctly in Three.js space
        reconstructedPoints3D.push({
          x: reconstructedCentered[0] + mean.x,
          y: reconstructedCentered[1] + mean.y,
          z: reconstructedCentered[2] + mean.z
        });
      }

      // Render wireframe
      visualizer3dNN.drawReconstructedMesh(reconstructedPoints3D, gridRows, gridCols);
    } else {
      // Clear wireframe
      visualizer3dNN.drawReconstructedMesh(null);
    }
  }

  function trainNNStep() {
    if (!isNNTraining) return;

    const modelType = nnModelSelect.value;
    const lr = parseFloat(learningRateInput.value);
    
    const points = dataManagerIsomap.points;
    const N = points.length;
    const mean = dataManagerIsomap.mean;

    // Run 6 epochs of training per frame to make training converge fast (5-10 seconds total)
    const epochsPerFrame = 6;
    let totalLoss = 0;

    for (let e = 0; e < epochsPerFrame; e++) {
      let epochLoss = 0;
      
      // Shuffle indices for Stochastic Gradient Descent
      const indices = Array.from({ length: N }, (_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }

      for (const idx of indices) {
        const p = points[idx];
        const input = [p.x - mean.x, p.y - mean.y, p.z - mean.z];

        if (modelType === 'supervised') {
          const target = scaledIsomapTargets[idx];
          if (target) {
            epochLoss += mlpModel.trainStep(input, target, lr);
          }
        } else if (modelType === 'unsupervised') {
          // Failure demo: feedforward propagation with constant 0 target (collapses coordinates)
          // or simply let it do nothing. We'll train with target = [0, 0] to show collapse failure
          epochLoss += mlpModel.trainStep(input, [0.0, 0.0], lr);
        } else if (modelType === 'autoencoder') {
          // Self-supervised: target is the input itself
          epochLoss += autoencoderModel.trainStep(input, input, lr);
        }
      }

      totalLoss += (epochLoss / N);
      currentEpoch++;
    }

    const avgLoss = totalLoss / epochsPerFrame;

    // Update readouts
    nnEpochCount.textContent = currentEpoch;
    nnLossVal.textContent = avgLoss.toFixed(5);

    // Adjust visual loss bar
    let lossPercent = 100;
    if (modelType === 'supervised') {
      lossPercent = Math.max(0, Math.min(100, avgLoss * 600)); // Supervised loss converges near 0.001
    } else if (modelType === 'autoencoder') {
      lossPercent = Math.max(0, Math.min(100, avgLoss * 3)); // Autoencoder MSE converges near 0.5-2.0
    }
    nnLossBar.style.width = `${lossPercent}%`;

    // Redraw canvases
    updateNNVisualization();

    // Trigger next step
    nnTrainingId = requestAnimationFrame(trainNNStep);
  }

  function startNNTraining() {
    if (isNNTraining) return;
    
    isNNTraining = true;
    trainToggleBtn.textContent = 'Pause Training Loop';
    trainToggleBtn.className = 'btn btn-secondary';
    
    nnTrainingId = requestAnimationFrame(trainNNStep);
  }

  function stopNNTraining() {
    isNNTraining = false;
    trainToggleBtn.textContent = 'Start Training Loop';
    trainToggleBtn.className = 'btn btn-secondary';
    
    if (nnTrainingId) {
      cancelAnimationFrame(nnTrainingId);
      nnTrainingId = null;
    }
  }

  // Model switching handler
  nnModelSelect.addEventListener('change', () => {
    stopNNTraining();
    
    const val = nnModelSelect.value;

    // Show/hide appropriate explanation box
    explanationSupervised.classList.add('hidden');
    explanationUnsupervised.classList.add('hidden');
    explanationAutoencoder.classList.add('hidden');

    if (val === 'supervised') {
      explanationSupervised.classList.remove('hidden');
      nnExplanationTitle.textContent = 'Geometric Space Warping';
      canvas2dNNTitle.textContent = 'Projected Space (2D Target)';
      nnTutorialText.textContent = 'Click Start Training. Watch the grid stretch and bend (supervised space warping) to align with Isomap space.';
    } else if (val === 'unsupervised') {
      explanationUnsupervised.classList.remove('hidden');
      nnExplanationTitle.textContent = 'Unsupervised Collapsing';
      canvas2dNNTitle.textContent = 'Projected Space (No Labels)';
      nnTutorialText.textContent = 'Click Start Training. Notice how without a self-supervised objective, coordinates collapse to a single point (failure).';
    } else if (val === 'autoencoder') {
      explanationAutoencoder.classList.remove('hidden');
      nnExplanationTitle.textContent = 'Self-Supervised Autoencoder';
      canvas2dNNTitle.textContent = 'Bottleneck Space (Encoder Z)';
      nnTutorialText.textContent = 'Click Start Training. Watch the blue mesh wrap around the 3D Swiss Roll while the colored dots unroll in bottleneck space.';
    }

    // Reset models
    initNNModels();
  });

  // Learning rate range
  learningRateInput.addEventListener('input', (e) => {
    lrValBadge.textContent = parseFloat(e.target.value).toFixed(3);
  });

  // Train button
  trainToggleBtn.addEventListener('click', () => {
    if (isNNTraining) {
      stopNNTraining();
    } else {
      startNNTraining();
    }
  });

  // Reset button
  resetNnWeightsBtn.addEventListener('click', () => {
    stopNNTraining();
    initNNModels();
  });

  // Re-init when hidden neurons changes
  hiddenSizeSelect.addEventListener('change', () => {
    stopNNTraining();
    initNNModels();
  });

  // Initialize Tab 4
  initNNModels();

  // ==========================================================================
  // PRESENTATION/STORY ENGINE INTEGRATION
  // ==========================================================================
  
  const storyEngine = new StoryEngine({
    visualizer2d,
    visualizer3dPCA,
    visualizer3dIsomap,
    visualizer3dNN,
    visualizer2dNN,
    demoManager2d,
    dataManager3dPCA,
    dataManagerIsomap,
    initNNModels,
    startNNTraining,
    stopNNTraining,
    nnModelSelect,
    learningRateInput,
    hiddenSizeSelect
  });

  const toggleSandboxBtn = document.getElementById('toggle-sandbox-btn');
  const toggleStoryBtn = document.getElementById('toggle-story-btn');
  const sandboxTabs = document.getElementById('sandbox-tabs');
  const storyModeContainer = document.getElementById('story-mode-container');

  function switchMode(mode) {
    if (mode === 'story') {
      toggleSandboxBtn.classList.remove('active');
      toggleStoryBtn.classList.add('active');

      // Hide sandbox tabs and active sandbox grid contents
      sandboxTabs.classList.add('hidden');
      tabContents.forEach(c => c.classList.add('hidden'));

      // Pause any active training
      stopNNTraining();

      // Show story mode container
      storyModeContainer.classList.remove('hidden');

      // Trigger story scroll evaluation
      storyEngine.handleScroll();
    } else {
      toggleStoryBtn.classList.remove('active');
      toggleSandboxBtn.classList.add('active');

      // Hide story mode container
      storyModeContainer.classList.add('hidden');

      // Restore visualizer canvas elements back to their original sandbox tabs
      storyEngine.restoreVisualizers();

      // Show sandbox tabs and restore active sandbox tab content
      sandboxTabs.classList.remove('hidden');
      const activeTabBtn = document.querySelector('.nav-tabs .tab-btn.active');
      const targetTab = activeTabBtn ? activeTabBtn.getAttribute('data-tab') : 'pca-tool';
      
      tabContents.forEach(content => {
        if (content.id === `content-${targetTab}`) {
          content.classList.remove('hidden');
        } else {
          content.classList.add('hidden');
        }
      });

      // Pause training loop by default when entering sandbox
      stopNNTraining();

      // Trigger resize for the active tab's visualizer
      setTimeout(() => {
        if (targetTab === 'pca-tool' && visualizer2d) {
          visualizer2d.resize();
        } else if (targetTab === 'pca-failure' && visualizer3dPCA) {
          visualizer3dPCA.onWindowResize();
        } else if (targetTab === 'isomap' && visualizer3dIsomap) {
          visualizer3dIsomap.onWindowResize();
        } else if (targetTab === 'nn' && visualizer3dNN && visualizer2dNN) {
          visualizer3dNN.onWindowResize();
          visualizer2dNN.resize();
        }
      }, 20);
    }
  }

  toggleSandboxBtn.addEventListener('click', () => switchMode('sandbox'));
  toggleStoryBtn.addEventListener('click', () => switchMode('story'));
});
