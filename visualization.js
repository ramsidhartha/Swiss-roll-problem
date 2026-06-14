/**
 * 3D & 2D Space Visualization Engines for Swiss Roll Simulations
 * Implements a classy, bright, minimalist look.
 */

class SwissRollVisualizer {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;

    // Common elements
    this.pointsMesh = null;
    this.dataManager = null;
    this.morphFactor = 0;
    this.currentMode = 'pca'; // 'pca', 'isomap', or 'nn'

    // PCA elements
    this.projectionLines = null;
    this.pcaPlane = null;
    this.pcaPlaneWireframe = null;
    this.arrowHelpers = [];

    // Isomap elements
    this.knnEdges = null;
    this.isKNNVisible = true;
    this.selectedPointA = null;
    this.selectedPointB = null;
    this.selectIndicatorA = null;
    this.selectIndicatorB = null;
    this.geodesicLine = null;
    this.euclideanLine = null;
    this.onPointSelectedCallback = null;

    // NN (Autoencoder) elements
    this.reconstructedMesh = null; // THREE.LineSegments representing decoded grid

    // Camera state for transitions
    this.isTransitioningCamera = false;
    this.targetCameraPos = new THREE.Vector3();
    this.targetCameraUp = new THREE.Vector3();
    this.savedCameraState = { pos: new THREE.Vector3(), target: new THREE.Vector3() };

    this.init();
    this.setupRaycaster();
  }

  init() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xfbfafa);
    this.scene.fog = new THREE.FogExp2(0xfbfafa, 0.005);

    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.1, 1000);
    this.camera.position.set(25, 20, 35);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight1.position.set(20, 40, 20);
    dirLight1.castShadow = true;
    this.scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xe8f0fe, 0.4);
    dirLight2.position.set(-20, 20, -20);
    this.scene.add(dirLight2);

    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2 + 0.1;

    window.addEventListener('resize', () => this.onWindowResize());
    this.animate();
  }

  setDataManager(dataManager) {
    this.dataManager = dataManager;
    this.rebuildScene();
  }

  setMode(mode) {
    this.currentMode = mode;
    this.morphFactor = 0;
    this.isCameraIn2DMode = false;
    this.isTransitioningCamera = false;
    this.camera.up.set(0, 1, 0);
    this.rebuildScene();
  }

  setKNNVisible(visible) {
    this.isKNNVisible = visible;
    if (this.knnEdges) {
      this.knnEdges.visible = visible;
    }
  }

  setOnPointSelected(callback) {
    this.onPointSelectedCallback = callback;
  }

  rebuildScene() {
    if (!this.dataManager) return;
    this.clearVisualizationObjects();

    const points = this.dataManager.points;
    const N = points.length;
    if (N === 0) return;

    const mean = this.dataManager.mean;

    // --- A. Create Point Cloud (InstancedMesh) ---
    const sphereGeom = new THREE.SphereGeometry(0.25, 12, 12);
    const material = new THREE.MeshPhongMaterial({
      shininess: 30,
      specular: 0x111111
    });

    this.pointsMesh = new THREE.InstancedMesh(sphereGeom, material, N);
    this.pointsMesh.castShadow = true;
    this.pointsMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < N; i++) {
      const p = points[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.updateMatrix();
      this.pointsMesh.setMatrixAt(i, dummy.matrix);

      color.setStyle(p.color);
      this.pointsMesh.setColorAt(i, color);
    }
    
    this.pointsMesh.instanceMatrix.needsUpdate = true;
    if (this.pointsMesh.instanceColor) this.pointsMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.pointsMesh);

    // --- B. Build Mode Specific Elements ---
    if (this.currentMode === 'pca') {
      const pca = this.dataManager.pcaResults;
      if (pca) {
        const pc1 = new THREE.Vector3(pca.eigenvectors[0][0], pca.eigenvectors[0][1], pca.eigenvectors[0][2]);
        const pc2 = new THREE.Vector3(pca.eigenvectors[1][0], pca.eigenvectors[1][1], pca.eigenvectors[1][2]);
        const pc3 = new THREE.Vector3(pca.eigenvectors[2][0], pca.eigenvectors[2][1], pca.eigenvectors[2][2]);

        const planeSize = 35;
        const planeGeom = new THREE.PlaneGeometry(planeSize, planeSize);
        const planeMat = new THREE.MeshBasicMaterial({
          color: 0x1a73e8,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        
        this.pcaPlane = new THREE.Mesh(planeGeom, planeMat);
        this.pcaPlane.position.set(mean.x, mean.y, mean.z);
        
        const targetLookAt = new THREE.Vector3().copy(this.pcaPlane.position).add(pc3);
        this.pcaPlane.lookAt(targetLookAt);
        
        const edges = new THREE.EdgesGeometry(planeGeom);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0x1a73e8,
          transparent: true,
          opacity: 0.25
        });
        this.pcaPlaneWireframe = new THREE.LineSegments(edges, lineMat);
        this.pcaPlane.add(this.pcaPlaneWireframe);
        
        const gridHelper = new THREE.GridHelper(planeSize, 14, 0x1a73e8, 0xe0e0e0);
        gridHelper.rotation.x = Math.PI / 2;
        gridHelper.material.opacity = 0.15;
        gridHelper.material.transparent = true;
        this.pcaPlane.add(gridHelper);

        this.scene.add(this.pcaPlane);

        const arrowColors = [0xe84118, 0x4cd137, 0x00a8ff];
        const meanVec = new THREE.Vector3(mean.x, mean.y, mean.z);

        for (let i = 0; i < 3; i++) {
          const dir = new THREE.Vector3(pca.eigenvectors[i][0], pca.eigenvectors[i][1], pca.eigenvectors[i][2]);
          const mag = Math.sqrt(pca.eigenvalues[i]) * 2.5;
          const arrow = new THREE.ArrowHelper(dir, meanVec, mag, arrowColors[i], 1.2, 0.4);
          this.scene.add(arrow);
          this.arrowHelpers.push(arrow);
        }

        const lineGeom = new THREE.BufferGeometry();
        const linePositions = new Float32Array(N * 6);

        for (let i = 0; i < N; i++) {
          const p = points[i];
          const proj = this.getProjected3DPos(i);

          linePositions[i * 6] = p.x;
          linePositions[i * 6 + 1] = p.y;
          linePositions[i * 6 + 2] = p.z;

          linePositions[i * 6 + 3] = proj.x;
          linePositions[i * 6 + 4] = proj.y;
          linePositions[i * 6 + 5] = proj.z;
        }

        lineGeom.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
        const projLineMat = new THREE.LineBasicMaterial({
          color: 0x9ca3af,
          transparent: true,
          opacity: 0.3,
          depthWrite: false
        });

        this.projectionLines = new THREE.LineSegments(lineGeom, projLineMat);
        this.scene.add(this.projectionLines);
      }
    } else if (this.currentMode === 'isomap') {
      if (this.dataManager.adj && this.dataManager.adj.length > 0) {
        const edgeVertices = [];
        
        for (let i = 0; i < N; i++) {
          const p1 = points[i];
          for (const edge of this.dataManager.adj[i]) {
            const j = edge.node;
            if (i < j) {
              const p2 = points[j];
              edgeVertices.push(p1.x, p1.y, p1.z);
              edgeVertices.push(p2.x, p2.y, p2.z);
            }
          }
        }

        const edgeGeom = new THREE.BufferGeometry();
        edgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(edgeVertices, 3));
        
        const edgeMat = new THREE.LineBasicMaterial({
          color: 0x6b7280,
          transparent: true,
          opacity: 0.08,
          depthWrite: false
        });

        this.knnEdges = new THREE.LineSegments(edgeGeom, edgeMat);
        this.knnEdges.visible = this.isKNNVisible;
        this.scene.add(this.knnEdges);
      }

      this.rebuildPathsAndSelection();
    } else if (this.currentMode === 'nn') {
      // In NN mode, we start with a clean scene showing only the points.
      // Reconstructed mesh is added dynamically from the training loop.
    }

    this.controls.target.set(mean.x, mean.y, mean.z);
    this.controls.update();
    this.updateMorph();
  }

  getProjected3DPos(index) {
    const p2d = this.dataManager.projectedPoints[index];
    const mean = this.dataManager.mean;
    const pca = this.dataManager.pcaResults;
    const pc1 = pca.eigenvectors[0];
    const pc2 = pca.eigenvectors[1];

    return {
      x: mean.x + p2d.u * pc1[0] + p2d.v * pc2[0],
      y: mean.y + p2d.u * pc1[1] + p2d.v * pc2[1],
      z: mean.z + p2d.u * pc1[2] + p2d.v * pc2[2]
    };
  }

  getMDS3DPos(index) {
    const isomap = this.dataManager.isomapResults;
    const points = this.dataManager.points;
    const mean = this.dataManager.mean;

    if (!isomap || !isomap.coords || !isomap.coords[index]) {
      return { x: points[index].x, y: points[index].y, z: points[index].z };
    }

    if (!this.mdsScale) {
      let minU = Infinity, maxU = -Infinity;
      let minV = Infinity, maxV = -Infinity;
      
      let sumU = 0, sumV = 0;
      const count = isomap.coords.length;
      
      for (const c of isomap.coords) {
        sumU += c.u;
        sumV += c.v;
        if (c.u < minU) minU = c.u;
        if (c.u > maxU) maxU = c.u;
        if (c.v < minV) minV = c.v;
        if (c.v > maxV) maxV = c.v;
      }

      this.mdsMeanU = sumU / count;
      this.mdsMeanV = sumV / count;
      
      const rangeU = maxU - minU;
      this.mdsScale = rangeU > 0 ? 30.0 / rangeU : 1.0;
    }

    const c = isomap.coords[index];
    
    return {
      x: mean.x + (c.u - this.mdsMeanU) * this.mdsScale,
      y: mean.y + (c.v - this.mdsMeanV) * this.mdsScale,
      z: 0
    };
  }

  /**
   * Dynamically renders the reconstructed wireframe mesh overlay for the Autoencoder.
   * @param {Array} gridPoints Flat list of {x, y, z} coordinates for the R x C reconstruction grid
   * @param {number} rows Number of grid rows (e.g. 15)
   * @param {number} cols Number of grid columns (e.g. 15)
   */
  drawReconstructedMesh(gridPoints, rows = 15, cols = 15) {
    if (this.reconstructedMesh) {
      this.scene.remove(this.reconstructedMesh);
      this.reconstructedMesh.geometry.dispose();
      this.reconstructedMesh.material.dispose();
      this.reconstructedMesh = null;
    }

    if (!gridPoints || gridPoints.length === 0) return;

    const vertices = [];

    // Connect grid coordinates
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const pCurrent = gridPoints[idx];

        // Connect horizontally to the next column
        if (c < cols - 1) {
          const pRight = gridPoints[idx + 1];
          vertices.push(pCurrent.x, pCurrent.y, pCurrent.z);
          vertices.push(pRight.x, pRight.y, pRight.z);
        }

        // Connect vertically to the next row
        if (r < rows - 1) {
          const pBottom = gridPoints[idx + cols];
          vertices.push(pCurrent.x, pCurrent.y, pCurrent.z);
          vertices.push(pBottom.x, pBottom.y, pBottom.z);
        }
      }
    }

    const meshGeom = new THREE.BufferGeometry();
    meshGeom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    
    const meshMat = new THREE.LineBasicMaterial({
      color: 0x1a73e8, // Sleek primary blue grid
      transparent: true,
      opacity: 0.5,
      linewidth: 1.5,
      depthWrite: false
    });

    this.reconstructedMesh = new THREE.LineSegments(meshGeom, meshMat);
    this.scene.add(this.reconstructedMesh);
  }

  clearVisualizationObjects() {
    this.mdsScale = null;

    if (this.pointsMesh) {
      this.scene.remove(this.pointsMesh);
      this.pointsMesh.geometry.dispose();
      this.pointsMesh.material.dispose();
      this.pointsMesh = null;
    }

    if (this.reconstructedMesh) {
      this.scene.remove(this.reconstructedMesh);
      this.reconstructedMesh.geometry.dispose();
      this.reconstructedMesh.material.dispose();
      this.reconstructedMesh = null;
    }

    // PCA elements
    if (this.pcaPlane) {
      this.scene.remove(this.pcaPlane);
      this.pcaPlane.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
      this.pcaPlane = null;
    }
    if (this.projectionLines) {
      this.scene.remove(this.projectionLines);
      this.projectionLines.geometry.dispose();
      this.projectionLines.material.dispose();
      this.projectionLines = null;
    }
    for (const arrow of this.arrowHelpers) {
      this.scene.remove(arrow);
    }
    this.arrowHelpers = [];

    // Isomap elements
    if (this.knnEdges) {
      this.scene.remove(this.knnEdges);
      this.knnEdges.geometry.dispose();
      this.knnEdges.material.dispose();
      this.knnEdges = null;
    }
    this.clearPaths();
  }

  clearPaths() {
    if (this.selectIndicatorA) {
      this.scene.remove(this.selectIndicatorA);
      this.selectIndicatorA.geometry.dispose();
      this.selectIndicatorA.material.dispose();
      this.selectIndicatorA = null;
    }
    if (this.selectIndicatorB) {
      this.scene.remove(this.selectIndicatorB);
      this.selectIndicatorB.geometry.dispose();
      this.selectIndicatorB.material.dispose();
      this.selectIndicatorB = null;
    }
    if (this.geodesicLine) {
      this.scene.remove(this.geodesicLine);
      this.geodesicLine.geometry.dispose();
      this.geodesicLine.material.dispose();
      this.geodesicLine = null;
    }
    if (this.euclideanLine) {
      this.scene.remove(this.euclideanLine);
      this.euclideanLine.geometry.dispose();
      this.euclideanLine.material.dispose();
      this.euclideanLine = null;
    }
  }

  setMorphFactor(value) {
    this.morphFactor = value;
    this.updateMorph();
  }

  updateMorph() {
    if (!this.dataManager || !this.pointsMesh) return;

    const points = this.dataManager.points;
    const N = points.length;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < N; i++) {
      const p = points[i];
      let target;

      if (this.currentMode === 'pca') {
        target = this.getProjected3DPos(i);
      } else {
        target = this.getMDS3DPos(i);
      }

      const x = THREE.MathUtils.lerp(p.x, target.x, this.morphFactor);
      const y = THREE.MathUtils.lerp(p.y, target.y, this.morphFactor);
      const z = THREE.MathUtils.lerp(p.z, target.z, this.morphFactor);

      dummy.position.set(x, y, z);
      const scale = THREE.MathUtils.lerp(1.0, 0.85, this.morphFactor);
      dummy.scale.set(scale, scale, scale);
      
      dummy.updateMatrix();
      this.pointsMesh.setMatrixAt(i, dummy.matrix);
    }

    this.pointsMesh.instanceMatrix.needsUpdate = true;

    if (this.currentMode === 'pca' && this.projectionLines) {
      const posAttr = this.projectionLines.geometry.attributes.position;
      const positions = posAttr.array;

      for (let i = 0; i < N; i++) {
        const p = points[i];
        const proj = this.getProjected3DPos(i);

        positions[i * 6] = THREE.MathUtils.lerp(p.x, proj.x, this.morphFactor);
        positions[i * 6 + 1] = THREE.MathUtils.lerp(p.y, proj.y, this.morphFactor);
        positions[i * 6 + 2] = THREE.MathUtils.lerp(p.z, proj.z, this.morphFactor);
        
        positions[i * 6 + 3] = proj.x;
        positions[i * 6 + 4] = proj.y;
        positions[i * 6 + 5] = proj.z;
      }
      
      posAttr.needsUpdate = true;
      this.projectionLines.material.opacity = (1 - this.morphFactor) * 0.3;
    }

    if (this.currentMode === 'isomap') {
      const pathOpacity = (1 - this.morphFactor);
      if (this.knnEdges) this.knnEdges.material.opacity = pathOpacity * 0.08;
      if (this.geodesicLine) this.geodesicLine.material.opacity = pathOpacity * 0.95;
      if (this.euclideanLine) this.euclideanLine.material.opacity = pathOpacity * 0.5;
      if (this.selectIndicatorA) this.selectIndicatorA.material.opacity = pathOpacity * 0.95;
      if (this.selectIndicatorB) this.selectIndicatorB.material.opacity = pathOpacity * 0.95;
    }
  }

  setupRaycaster() {
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 0.5; 
    this.mouse = new THREE.Vector2();

    this.renderer.domElement.addEventListener('pointerdown', (event) => {
      if (this.currentMode !== 'isomap' || this.morphFactor > 0.05) return;

      const rect = this.renderer.domElement.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / this.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / this.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      const intersects = this.raycaster.intersectObject(this.pointsMesh);

      if (intersects.length > 0) {
        const hit = intersects[0];
        const instanceId = hit.instanceId;
        
        if (instanceId !== undefined && instanceId >= 0) {
          this.handlePointSelection(instanceId);
        }
      }
    });
  }

  handlePointSelection(index) {
    if (this.selectedPointA === null) {
      this.selectedPointA = index;
    } else if (this.selectedPointB === null) {
      if (this.selectedPointA === index) {
        this.selectedPointA = null;
      } else {
        this.selectedPointB = index;
      }
    } else {
      this.selectedPointA = index;
      this.selectedPointB = null;
      this.clearPaths();
    }

    this.rebuildPathsAndSelection();

    if (this.onPointSelectedCallback) {
      this.onPointSelectedCallback(this.selectedPointA, this.selectedPointB);
    }
  }

  rebuildPathsAndSelection() {
    if (this.selectIndicatorA) this.scene.remove(this.selectIndicatorA);
    if (this.selectIndicatorB) this.scene.remove(this.selectIndicatorB);
    this.selectIndicatorA = null;
    this.selectIndicatorB = null;

    const points = this.dataManager.points;
    const indicatorGeom = new THREE.SphereGeometry(0.45, 16, 16);
    
    if (this.selectedPointA !== null && points[this.selectedPointA]) {
      const p = points[this.selectedPointA];
      const mat = new THREE.MeshPhongMaterial({
        color: 0xe67e22,
        shininess: 80,
        emissive: 0x331100,
        transparent: true,
        opacity: 0.95
      });
      this.selectIndicatorA = new THREE.Mesh(indicatorGeom, mat);
      this.selectIndicatorA.position.set(p.x, p.y, p.z);
      this.scene.add(this.selectIndicatorA);
    }

    if (this.selectedPointB !== null && points[this.selectedPointB]) {
      const p = points[this.selectedPointB];
      const mat = new THREE.MeshPhongMaterial({
        color: 0x1abc9c,
        shininess: 80,
        emissive: 0x002222,
        transparent: true,
        opacity: 0.95
      });
      this.selectIndicatorB = new THREE.Mesh(indicatorGeom, mat);
      this.selectIndicatorB.position.set(p.x, p.y, p.z);
      this.scene.add(this.selectIndicatorB);
    }

    this.drawSelectedPaths();
  }

  drawSelectedPaths() {
    if (this.geodesicLine) this.scene.remove(this.geodesicLine);
    if (this.euclideanLine) this.scene.remove(this.euclideanLine);
    this.geodesicLine = null;
    this.euclideanLine = null;

    if (this.selectedPointA === null || this.selectedPointB === null) return;

    const points = this.dataManager.points;
    const pA = points[this.selectedPointA];
    const pB = points[this.selectedPointB];

    const eucGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pA.x, pA.y, pA.z),
      new THREE.Vector3(pB.x, pB.y, pB.z)
    ]);
    const eucMat = new THREE.LineBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.5,
      linewidth: 1.5,
      depthWrite: false
    });
    this.euclideanLine = new THREE.Line(eucGeom, eucMat);
    this.scene.add(this.euclideanLine);

    const pathData = this.dataManager.findShortestPath(this.selectedPointA, this.selectedPointB);
    if (pathData && pathData.path.length > 0) {
      const geoPoints = pathData.path.map(idx => {
        const pt = points[idx];
        return new THREE.Vector3(pt.x, pt.y, pt.z);
      });

      const geoGeom = new THREE.BufferGeometry().setFromPoints(geoPoints);
      const geoMat = new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.95,
        linewidth: 3,
        depthWrite: false
      });

      this.geodesicLine = new THREE.Line(geoGeom, geoMat);
      this.scene.add(this.geodesicLine);
    }
  }

  resetPointSelection() {
    this.selectedPointA = null;
    this.selectedPointB = null;
    this.clearPaths();
    if (this.onPointSelectedCallback) {
      this.onPointSelectedCallback(null, null);
    }
  }

  transitionCameraTo2D() {
    const mean = this.dataManager.mean;

    this.savedCameraState.pos.copy(this.camera.position);
    this.savedCameraState.target.copy(this.controls.target);

    if (this.currentMode === 'pca') {
      const pca = this.dataManager.pcaResults;
      const pc3 = new THREE.Vector3(pca.eigenvectors[2][0], pca.eigenvectors[2][1], pca.eigenvectors[2][2]);
      const pc2 = new THREE.Vector3(pca.eigenvectors[1][0], pca.eigenvectors[1][1], pca.eigenvectors[1][2]);
      
      const distance = 40;
      this.targetCameraPos.copy(pc3).multiplyScalar(distance).add(mean);
      this.targetCameraUp.copy(pc2).normalize();
    } else {
      this.targetCameraPos.set(mean.x, mean.y, mean.z + 40);
      this.targetCameraUp.set(0, 1, 0);
    }

    this.isTransitioningCamera = true;
    this.cameraTransitionProgress = 0;
  }

  transitionCameraTo3D() {
    if (this.savedCameraState.pos.lengthSq() === 0) return;

    this.targetCameraPos.copy(this.savedCameraState.pos);
    this.targetCameraUp.set(0, 1, 0);

    this.isTransitioningCamera = true;
    this.cameraTransitionProgress = 0;
  }

  onWindowResize() {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(this.width, this.height);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    if (this.isTransitioningCamera) {
      this.cameraTransitionProgress += 0.04;
      
      if (this.cameraTransitionProgress >= 1.0) {
        this.camera.position.copy(this.targetCameraPos);
        this.camera.up.copy(this.targetCameraUp);
        this.isTransitioningCamera = false;
      } else {
        this.camera.position.lerp(this.targetCameraPos, 0.08);
        this.camera.up.lerp(this.targetCameraUp, 0.08);
      }
      this.controls.update();
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }
}


/**
 * 2D Interactive PCA Projection Playground (Tab 1 Visualizer)
 */
class LinearPCADemoVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    
    this.dataManager = null;
    this.currentAngle = 0;
    this.scale = 22;
    this.projections = [];

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const parent = this.canvas.parentElement;
    this.width = parent.clientWidth;
    this.height = parent.clientHeight || 450;
    
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    
    this.ctx.resetTransform();
    this.ctx.scale(dpr, dpr);
    this.draw();
  }

  setDataManager(dataManager) {
    this.dataManager = dataManager;
    this.draw();
  }

  setAngle(angleRad) {
    this.currentAngle = angleRad;
    
    if (this.dataManager) {
      const stats = this.dataManager.calculateProjectionStats(angleRad);
      this.projections = stats.projections;
      this.variance = stats.variance;
      this.error = stats.reconstructionError;
    }
    
    this.draw();
  }

  draw() {
    if (!this.ctx) return;

    this.ctx.fillStyle = '#fbfafa';
    this.ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width / 2;
    const cy = this.height / 2;

    this.drawGrid(cx, cy);

    if (!this.dataManager || this.projections.length === 0) return;

    this.ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    this.ctx.lineWidth = 1;
    this.ctx.setLineDash([3, 3]);
    
    for (const p of this.projections) {
      const origX = cx + p.origX * this.scale;
      const origY = cy - p.origY * this.scale;
      const projX = cx + p.x * this.scale;
      const projY = cy - p.y * this.scale;

      this.ctx.beginPath();
      this.ctx.moveTo(origX, origY);
      this.ctx.lineTo(projX, projY);
      this.ctx.stroke();
    }
    this.ctx.setLineDash([]);

    const cosA = Math.cos(this.currentAngle);
    const sinA = Math.sin(this.currentAngle);
    const halfLen = Math.max(this.width, this.height);

    const x1 = cx - halfLen * cosA;
    const y1 = cy + halfLen * sinA;
    const x2 = cx + halfLen * cosA;
    const y2 = cy - halfLen * sinA;

    this.ctx.strokeStyle = '#1a73e8';
    this.ctx.lineWidth = 2.5;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();

    this.ctx.strokeStyle = 'rgba(26, 115, 232, 0.25)';
    this.ctx.lineWidth = 1.2;
    this.ctx.setLineDash([5, 5]);
    this.ctx.beginPath();
    this.ctx.moveTo(cx - halfLen * (-sinA), cy - halfLen * cosA);
    this.ctx.lineTo(cx + halfLen * (-sinA), cy + halfLen * cosA);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    for (const p of this.projections) {
      const sx = cx + p.origX * this.scale;
      const sy = cy - p.origY * this.scale;

      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      this.ctx.fill();
      
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = 0.5;
      this.ctx.stroke();
    }

    for (const p of this.projections) {
      const sx = cx + p.x * this.scale;
      const sy = cy - p.y * this.scale;

      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      this.ctx.fill();
      
      this.ctx.strokeStyle = 'rgba(26, 115, 232, 0.8)';
      this.ctx.lineWidth = 0.75;
      this.ctx.stroke();
    }
  }

  drawGrid(cx, cy) {
    this.ctx.strokeStyle = '#e9ecef';
    this.ctx.lineWidth = 0.5;

    const gridSpacing = 2 * this.scale;
    
    for (let x = cx % gridSpacing; x < this.width; x += gridSpacing) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.height);
      this.ctx.stroke();
    }

    for (let y = cy % gridSpacing; y < this.height; y += gridSpacing) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.width, y);
      this.ctx.stroke();
    }

    this.ctx.strokeStyle = '#ced4da';
    this.ctx.lineWidth = 1;
    
    this.ctx.beginPath();
    this.ctx.moveTo(0, cy);
    this.ctx.lineTo(this.width, cy);
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.moveTo(cx, 0);
    this.ctx.lineTo(cx, this.height);
    this.ctx.stroke();
  }
}


/**
 * 2D Neural Network Space Warping Visualizer (Tab 4 Visualizer)
 */
class NeuralWarpVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    
    this.points = []; // [{x, y, color}]
    this.gridLines = []; // Array of Arrays of {x, y}
    this.bounds = { minX: -5, maxX: 5, minY: -5, maxY: 5 };
    
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const parent = this.canvas.parentElement;
    this.width = parent.clientWidth;
    this.height = parent.clientHeight || 450;
    
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    
    this.ctx.resetTransform();
    this.ctx.scale(dpr, dpr);
    this.draw();
  }

  /**
   * Sets the predicted points and warped grid lines for rendering.
   * @param {Array} points [{x, y, color}] in network output coordinates
   * @param {Array} gridLines Array of Line arrays (where each Line is an array of {x, y})
   */
  updateData(points, gridLines) {
    this.points = points;
    this.gridLines = gridLines;

    // Automatically compute bounds to center/scale the data to fill the canvas
    if (points.length > 0) {
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;

      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }

      // Also account for grid lines in bounds to prevent clip-outs
      for (const line of gridLines) {
        for (const p of line) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }

      // Add a 10% padding boundary
      const paddingX = (maxX - minX) * 0.1 || 1.0;
      const paddingY = (maxY - minY) * 0.1 || 1.0;

      this.bounds.minX = minX - paddingX;
      this.bounds.maxX = maxX + paddingX;
      this.bounds.minY = minY - paddingY;
      this.bounds.maxY = maxY + paddingY;
    }

    this.draw();
  }

  draw() {
    if (!this.ctx) return;

    // Clear canvas
    this.ctx.fillStyle = '#fbfafa';
    this.ctx.fillRect(0, 0, this.width, this.height);

    if (this.points.length === 0) {
      // Show placeholder text
      this.ctx.fillStyle = '#adb5bd';
      this.ctx.font = '14px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText('Initialize training to see space projection', this.width / 2, this.height / 2);
      return;
    }

    // Map mathematical coordinates to canvas pixel coordinates
    const mapX = (x) => {
      const denom = this.bounds.maxX - this.bounds.minX;
      const ratio = denom > 0 ? (x - this.bounds.minX) / denom : 0.5;
      return ratio * this.width;
    };

    const mapY = (y) => {
      // Invert Y for screen coordinates
      const denom = this.bounds.maxY - this.bounds.minY;
      const ratio = denom > 0 ? (y - this.bounds.minY) / denom : 0.5;
      return (1.0 - ratio) * this.height;
    };

    // 1. Draw Warped Coordinate Grid
    this.ctx.strokeStyle = '#dbeafe'; // Light blue grid
    this.ctx.lineWidth = 1;
    
    for (const line of this.gridLines) {
      if (line.length < 2) continue;
      this.ctx.beginPath();
      this.ctx.moveTo(mapX(line[0].x), mapY(line[0].y));
      for (let i = 1; i < line.length; i++) {
        this.ctx.lineTo(mapX(line[i].x), mapY(line[i].y));
      }
      this.ctx.stroke();
    }

    // 2. Draw Points
    for (const p of this.points) {
      const px = mapX(p.x);
      const py = mapY(p.y);

      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = 0.5;
      this.ctx.stroke();
    }
  }
}

// Export for module/global usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SwissRollVisualizer, LinearPCADemoVisualizer, NeuralWarpVisualizer };
} else {
  window.SwissRollVisualizer = SwissRollVisualizer;
  window.LinearPCADemoVisualizer = LinearPCADemoVisualizer;
  window.NeuralWarpVisualizer = NeuralWarpVisualizer;
}
