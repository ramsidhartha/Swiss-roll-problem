/**
 * Guided Story Mode (Scrollytelling Engine)
 * Coordinates transitions and maps scroll progress to WebGL/Canvas visualization metrics
 */

class StoryEngine {
  constructor(options) {
    this.options = options;
    
    this.container = document.getElementById('story-mode-container');
    this.scrollPane = document.getElementById('story-scroll-pane');
    this.canvasWrapper = document.getElementById('story-canvas-wrapper');
    this.visualizerTitle = document.getElementById('story-visualizer-title');
    
    this.sections = Array.from(document.querySelectorAll('.story-section'));
    this.activeSection = null;
    this.activeWidget = null;

    // Track original parents of visualizer elements to restore them in Sandbox Mode
    this.originalParents = {
      'pca-tool': document.querySelector('#content-pca-tool .canvas-wrapper'),
      'pca-failure': document.querySelector('#content-pca-failure .canvas-3d'),
      'isomap': document.querySelector('#content-isomap .canvas-3d'),
      'nn': document.querySelector('#content-nn .double-canvas-container')
    };

    // Cache visualizer DOM element targets
    this.domElements = {
      'pca-tool': document.getElementById('canvas2d'),
      'pca-failure': document.getElementById('canvas3d'),
      'isomap': document.getElementById('canvas3dIsomap'),
      'nn': document.querySelector('#content-nn .double-canvas-container') // move the double viewport grid
    };

    this.setupScrollListener();
  }

  setupScrollListener() {
    this.scrollPane.addEventListener('scroll', () => {
      this.handleScroll();
    });
  }

  handleScroll() {
    if (this.container.classList.contains('hidden')) return;

    const paneRect = this.scrollPane.getBoundingClientRect();
    const paneCenter = paneRect.top + paneRect.height / 2;

    let closestSection = null;
    let minDistance = Infinity;

    // 1. Identify which section is closest to the middle of the scroll view
    for (const section of this.sections) {
      const rect = section.getBoundingClientRect();
      const sectionCenter = rect.top + rect.height / 2;
      const distance = Math.abs(paneCenter - sectionCenter);

      if (distance < minDistance) {
        minDistance = distance;
        closestSection = section;
      }
    }

    if (closestSection && this.activeSection !== closestSection) {
      this.activateSection(closestSection);
    }

    // 2. Compute scroll progress within the active section
    if (this.activeSection) {
      const rect = this.activeSection.getBoundingClientRect();
      // progress is 0.0 when section top is at center, 1.0 when section bottom is at center
      let progress = (paneCenter - rect.top) / rect.height;
      progress = Math.max(0.0, Math.min(1.0, progress));

      this.updateSectionProgress(this.activeSection.id, progress);
    }
  }

  activateSection(section) {
    // Remove active state from all sections
    this.sections.forEach(s => s.classList.remove('active'));
    section.classList.add('active');

    this.activeSection = section;
    const tab = section.getAttribute('data-tab');
    const targetState = section.getAttribute('data-target-state');

    // Update sticky visualizer title
    const chapter = section.getAttribute('data-chapter');
    const title = section.querySelector('h2').textContent;
    this.visualizerTitle.textContent = `Chapter ${chapter}: ${title}`;

    // Swap Visualizer element into the sticky Story panel
    this.mountVisualizer(tab);

    // Initialize state on enter
    this.initVisualState(section.id, targetState);
  }

  mountVisualizer(tab) {
    const targetEl = this.domElements[tab];
    if (!targetEl) return;

    // If it's already inside our story canvas wrapper, do nothing
    if (targetEl.parentElement === this.canvasWrapper) return;

    // Clear anything currently in the story canvas wrapper
    this.canvasWrapper.innerHTML = '';

    // Append our target element
    this.canvasWrapper.appendChild(targetEl);

    // Trigger window resize so WebGL/Canvas adapts to the new container size
    setTimeout(() => {
      this.triggerResize(tab);
    }, 10);
  }

  triggerResize(tab) {
    if (tab === 'pca-tool') {
      this.options.visualizer2d.resize();
    } else if (tab === 'pca-failure') {
      this.options.visualizer3dPCA.onWindowResize();
    } else if (tab === 'isomap') {
      this.options.visualizer3dIsomap.onWindowResize();
    } else if (tab === 'nn') {
      this.options.visualizer3dNN.onWindowResize();
      this.options.visualizer2dNN.resize();
    }
  }

  restoreVisualizers() {
    // Put all visualizers back in their sandbox tabs
    for (const [tab, parent] of Object.entries(this.originalParents)) {
      const el = this.domElements[tab];
      if (el && parent && el.parentElement !== parent) {
        parent.appendChild(el);
        this.triggerResize(tab);
      }
    }

    // Destroy any active widgets
    if (this.activeWidget) {
      if (typeof this.activeWidget.destroy === 'function') {
        this.activeWidget.destroy();
      }
      this.activeWidget = null;
    }
  }

  initVisualState(sectionId, targetState) {
    // Stop neural network training by default
    this.options.stopNNTraining();

    // Destroy active slide widgets
    if (this.activeWidget) {
      if (typeof this.activeWidget.destroy === 'function') {
        this.activeWidget.destroy();
      }
      this.activeWidget = null;
    }
    
    document.getElementById('manifold-traverser-widget').innerHTML = '';
    document.getElementById('genetics-plot-widget').innerHTML = '';

    if (sectionId === 'section-1') {
      // PCA Tool: Ellipse
      document.getElementById('dataset2dSelect').value = 'ellipse';
      this.options.demoManager2d.generateData('ellipse', 200);
      this.options.visualizer2d.setAngle(0);
    } else if (sectionId === 'section-2') {
      // PCA Tool: Ellipse Interactive
      document.getElementById('dataset2dSelect').value = 'ellipse';
      this.options.demoManager2d.generateData('ellipse', 200);
    } else if (sectionId === 'section-3') {
      // PCA Tool: Curved Interactive
      document.getElementById('dataset2dSelect').value = 'curved';
      this.options.demoManager2d.generateData('curved', 200);
    } else if (sectionId === 'section-4') {
      // PCA Failure: Swiss Roll static
      this.options.visualizer3dPCA.setMode('pca');
      this.options.visualizer3dPCA.setMorphFactor(0);
      
      // Spawn Manifold Traverser Widget
      this.activeWidget = new window.ManifoldTraverser('manifold-traverser-widget');
    } else if (sectionId === 'section-5') {
      // PCA Failure: Morph
      this.options.visualizer3dPCA.setMode('pca');
    } else if (sectionId === 'section-6') {
      // Isomap Dijkstra Path
      this.options.visualizer3dIsomap.setMode('isomap');
      this.options.visualizer3dIsomap.setMorphFactor(0);
      
      // Trigger selection of 2 points to show Dijkstra
      this.options.visualizer3dIsomap.handlePointSelection(35);
      this.options.visualizer3dIsomap.handlePointSelection(265);
    } else if (sectionId === 'section-7') {
      // Isomap Morph
      this.options.visualizer3dIsomap.setMode('isomap');
      this.options.visualizer3dIsomap.resetPointSelection();
    } else if (sectionId === 'section-8') {
      // Genetics Plot
      this.options.visualizer3dIsomap.setMode('isomap');
      this.options.visualizer3dIsomap.setMorphFactor(1.0);
      
      // Spawn Genetics Scatter Plot Widget
      this.activeWidget = new window.GeneticsPlot('genetics-plot-widget');
    } else if (sectionId === 'section-9') {
      // Neural Warping supervised
      this.options.nnModelSelect.value = 'supervised';
      this.options.nnModelSelect.dispatchEvent(new Event('change'));
      this.options.startNNTraining();
    } else if (sectionId === 'section-10') {
      // Neural Warping autoencoder
      this.options.nnModelSelect.value = 'autoencoder';
      this.options.nnModelSelect.dispatchEvent(new Event('change'));
      this.options.startNNTraining();
    }
  }

  updateSectionProgress(sectionId, progress) {
    if (sectionId === 'section-2') {
      // Map progress to projection angle: 0 to 90 degrees
      const angleRad = progress * (Math.PI / 2);
      this.options.visualizer2d.setAngle(angleRad);
    } else if (sectionId === 'section-3') {
      // Map progress to projection angle on C-Shape: 0 to 180 degrees
      const angleRad = progress * Math.PI;
      this.options.visualizer2d.setAngle(angleRad);
    } else if (sectionId === 'section-5') {
      // Map progress to morph factor of PCA Failure (3D to 2D)
      this.options.visualizer3dPCA.setMorphFactor(progress);
      
      // Rotate camera to show top-down projection view as morph approaches 100%
      if (progress > 0.9) {
        if (!this.isCameraIn2D) {
          this.options.visualizer3dPCA.transitionCameraTo2D();
          this.isCameraIn2D = true;
        }
      } else {
        if (this.isCameraIn2D && progress < 0.8) {
          this.options.visualizer3dPCA.transitionCameraTo3D();
          this.isCameraIn2D = false;
        }
      }
    } else if (sectionId === 'section-7') {
      // Map progress to morph factor of Isomap (Unrolling 3D to 2D)
      this.options.visualizer3dIsomap.setMorphFactor(progress);
      
      // Rotate camera to show flat layout as morph approaches 100%
      if (progress > 0.9) {
        if (!this.isCameraIsomap2D) {
          this.options.visualizer3dIsomap.transitionCameraTo2D();
          this.isCameraIsomap2D = true;
        }
      } else {
        if (this.isCameraIsomap2D && progress < 0.8) {
          this.options.visualizer3dIsomap.transitionCameraTo3D();
          this.isCameraIsomap2D = false;
        }
      }
    }
  }
}

// Bind to window for global access
window.StoryEngine = StoryEngine;
