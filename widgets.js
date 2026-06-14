/**
 * Interactive Presentation Widgets for Swiss Roll Guided Story Mode
 * Implements:
 * 1. ManifoldTraverser (3D Wavy Surface navigation showing local vs global coordinates)
 * 2. GeneticsPlot (t-SNE/UMAP cell type clustering showing cell markers CD3D/GFAP on hover)
 */

class ManifoldTraverser {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; width: 100%; height: 100%; font-family: system-ui, sans-serif;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 1rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 0.75rem; font-weight: 600; color: #475569;">
          <span>SURFACE TRAVERSER (LOCAL VS. GLOBAL)</span>
          <span>Click & Drag or Use Arrow Keys</span>
        </div>
        <div style="display: flex; flex: 1; min-height: 0; position: relative;">
          <canvas id="manifold-canvas" style="flex: 1; width: 100%; height: 100%; display: block;"></canvas>
          <div style="position: absolute; bottom: 8px; left: 8px; background: rgba(255, 255, 255, 0.95); border: 1px solid #e2e8f0; padding: 8px; border-radius: 6px; font-size: 0.72rem; font-family: monospace; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); pointer-events: none;">
            <div style="font-weight: bold; color: #1a73e8; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px;">Coordinates:</div>
            <div>Local Flat (u, v): [<span id="local-u" style="color: #ef4444;">0.00</span>, <span id="local-v" style="color: #10b981;">0.00</span>]</div>
            <div>Global 3D (x, y, z): [<span id="global-x">0.00</span>, <span id="global-y">0.00</span>, <span id="global-z" style="font-weight:bold; color: #3b82f6;">0.00</span>]</div>
          </div>
        </div>
      </div>
    `;

    this.canvas = document.getElementById('manifold-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // Local coordinates: u in [0, 4*PI], v in [-1.5, 1.5]
    this.u = 2 * Math.PI;
    this.v = 0.0;
    
    this.scale = 22;
    this.isDragging = false;

    this.setupEvents();
    this.resize();
    
    // Bind window resize
    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);
  }

  resize() {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    this.width = parent.clientWidth;
    this.height = parent.clientHeight;
    
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    
    this.ctx.resetTransform();
    this.ctx.scale(dpr, dpr);
    this.draw();
  }

  setupEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.handleMouse(e);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDragging) this.handleMouse(e);
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    // Arrow keys listener
    window.addEventListener('keydown', (e) => {
      // Only capture arrow keys if active slide has this widget
      const widgetInDOM = document.getElementById('manifold-canvas');
      if (!widgetInDOM) return;

      let moved = false;
      const step = 0.15;
      
      if (e.key === 'ArrowLeft') {
        this.u = Math.max(0.1, this.u - step);
        moved = true;
      } else if (e.key === 'ArrowRight') {
        this.u = Math.min(4 * Math.PI, this.u + step);
        moved = true;
      } else if (e.key === 'ArrowUp') {
        this.v = Math.min(1.5, this.v + step);
        moved = true;
      } else if (e.key === 'ArrowDown') {
        this.v = Math.max(-1.5, this.v - step);
        moved = true;
      }

      if (moved) {
        e.preventDefault();
        this.draw();
      }
    });
  }

  handleMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Inverse projection approximation to find closest grid coordinate
    const cx = this.width / 2;
    const cy = this.height / 2 + 10;
    
    // sx = cx + (u - 2*pi)*scale - v*cos(pi/6)*scale
    // sy = cy - z*scale - v*sin(pi/6)*scale
    // Let's search grid for closest point (Brute-Force is fast enough for local 20x20 grid)
    let bestU = this.u, bestV = this.v;
    let minDist = Infinity;

    for (let u = 0.1; u <= 4 * Math.PI; u += 0.25) {
      for (let v = -1.5; v <= 1.5; v += 0.25) {
        const proj = this.project(u, v, cx, cy);
        const dx = mx - proj.x;
        const dy = my - proj.y;
        const dist = dx * dx + dy * dy;
        if (dist < minDist) {
          minDist = dist;
          bestU = u;
          bestV = v;
        }
      }
    }

    this.u = bestU;
    this.v = bestV;
    this.draw();
  }

  // Wavy 3D manifold shape: z = 2.0 * sin(u)
  project(u, v, cx, cy) {
    // 3D coordinates
    const x = u - 2 * Math.PI; // center u
    const y = v;
    const z = 2.2 * Math.sin(u * 0.85); // Sinusoidal wave height

    // Perspective isometric projection matrix
    const angleX = Math.PI / 8; // Pitch
    const angleY = -Math.PI / 6; // Yaw

    // Rotate Y (Yaw)
    const rotX = x * Math.cos(angleY) - y * Math.sin(angleY);
    const rotY = x * Math.sin(angleY) + y * Math.cos(angleY);
    
    // Rotate X (Pitch)
    const px = rotX;
    const py = rotY * Math.cos(angleX) - z * Math.sin(angleX);

    return {
      x: cx + px * this.scale,
      y: cy + py * this.scale,
      realX: x,
      realY: y,
      realZ: z
    };
  }

  draw() {
    if (!this.ctx) return;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width / 2;
    const cy = this.height / 2 + 10;

    // Draw reference global axes (XYZ in gray)
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 1;
    this.ctx.setLineDash([5, 5]);
    
    // Draw X axis
    const x0 = this.project(-2 * Math.PI, 0, cx, cy);
    const x1 = this.project(2 * Math.PI, 0, cx, cy);
    this.ctx.beginPath();
    this.ctx.moveTo(x0.x, x0.y);
    this.ctx.lineTo(x1.x, x1.y);
    this.ctx.stroke();

    this.ctx.setLineDash([]);

    // 1. Draw Surface grid lines
    const uSegments = 40;
    const vSegments = 12;
    
    this.ctx.strokeStyle = '#cbd5e1';
    this.ctx.lineWidth = 0.5;

    // Draw lines of constant v
    for (let j = 0; j <= vSegments; j++) {
      const v = -1.5 + (3.0 * j) / vSegments;
      this.ctx.beginPath();
      const start = this.project(0.1, v, cx, cy);
      this.ctx.moveTo(start.x, start.y);
      for (let i = 1; i <= uSegments; i++) {
        const u = 0.1 + (4.0 * Math.PI * i) / uSegments;
        const p = this.project(u, v, cx, cy);
        this.ctx.lineTo(p.x, p.y);
      }
      this.ctx.stroke();
    }

    // Draw lines of constant u
    for (let i = 0; i <= uSegments; i += 2) {
      const u = 0.1 + (4.0 * Math.PI * i) / uSegments;
      this.ctx.beginPath();
      const start = this.project(u, -1.5, cx, cy);
      this.ctx.moveTo(start.x, start.y);
      for (let j = 1; j <= vSegments; j++) {
        const v = -1.5 + (3.0 * j) / vSegments;
        const p = this.project(u, v, cx, cy);
        this.ctx.lineTo(p.x, p.y);
      }
      this.ctx.stroke();
    }

    // 2. Draw Active coordinate walker
    const currentProj = this.project(this.u, this.v, cx, cy);

    // Draw local coordinate vectors tangent to surface (red for u, green for v)
    const eps = 0.2;
    const projU = this.project(this.u + eps, this.v, cx, cy);
    const projV = this.project(this.u, this.v + eps, cx, cy);

    // Tan U vector (Local x direction)
    this.ctx.strokeStyle = '#ef4444';
    this.ctx.lineWidth = 2.5;
    this.ctx.beginPath();
    this.ctx.moveTo(currentProj.x, currentProj.y);
    this.ctx.lineTo(
      currentProj.x + (projU.x - currentProj.x) * 6,
      currentProj.y + (projU.y - currentProj.y) * 6
    );
    this.ctx.stroke();

    // Tan V vector (Local y direction)
    this.ctx.strokeStyle = '#10b981';
    this.ctx.lineWidth = 2.5;
    this.ctx.beginPath();
    this.ctx.moveTo(currentProj.x, currentProj.y);
    this.ctx.lineTo(
      currentProj.x + (projV.x - currentProj.x) * 6,
      currentProj.y + (projV.y - currentProj.y) * 6
    );
    this.ctx.stroke();

    // Draw red dot at active position
    this.ctx.fillStyle = '#1a73e8';
    this.ctx.strokeStyle = '#ffffff';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.arc(currentProj.x, currentProj.y, 6.5, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();

    // Update coordinate badge readouts
    document.getElementById('local-u').textContent = this.u.toFixed(2);
    document.getElementById('local-v').textContent = this.v.toFixed(2);
    
    document.getElementById('global-x').textContent = currentProj.realX.toFixed(2);
    document.getElementById('global-y').textContent = currentProj.realY.toFixed(2);
    document.getElementById('global-z').textContent = currentProj.realZ.toFixed(2);
  }

  destroy() {
    window.removeEventListener('resize', this.resizeHandler);
  }
}


class GeneticsPlot {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; width: 100%; height: 100%; font-family: system-ui, sans-serif; position: relative;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 1rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 0.75rem; font-weight: 600; color: #475569;">
          <span>UMAP PROJECTION: scRNA-seq CLUSTERS (20,000 GENES TO 2D)</span>
          <span>Hover over cells</span>
        </div>
        <div style="flex: 1; min-height: 0; position: relative;">
          <canvas id="genetics-canvas" style="width: 100%; height: 100%; display: block;"></canvas>
          <div id="genetics-tooltip" style="position: absolute; display: none; background: rgba(255, 255, 255, 0.95); border: 1px solid #cbd5e1; padding: 10px; border-radius: 8px; font-size: 0.72rem; box-shadow: var(--shadow-lg); pointer-events: none; max-width: 200px; z-index: 1000; backdrop-filter: blur(4px);"></div>
        </div>
      </div>
    `;

    this.canvas = document.getElementById('genetics-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.tooltip = document.getElementById('genetics-tooltip');

    this.points = [];
    this.generateData();

    this.setupEvents();
    this.resize();
    
    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);
  }

  generateData() {
    this.points = [];
    const cellTypes = [
      {
        name: 'T-Cell (Immune Lymphocyte)',
        color: '#ef4444',
        meanX: -3.5, meanY: 2.0, std: 0.8,
        markers: { CD3D: 'High (9.2)', CD4: 'Moderate (7.1)', GFAP: 'None (0.0)' },
        desc: 'Identifies viral infection and mediates adaptive immunity.'
      },
      {
        name: 'B-Cell (Antibody Producer)',
        color: '#10b981',
        meanX: 3.0, meanY: 2.5, std: 0.9,
        markers: { CD19: 'High (8.8)', MS4A1: 'High (9.5)', CD3D: 'None (0.0)' },
        desc: 'Produces antibodies to target pathogens.'
      },
      {
        name: 'Astrocyte (Brain Glial Cell)',
        color: '#3b82f6',
        meanX: 1.0, meanY: -3.0, std: 0.75,
        markers: { GFAP: 'High (10.1)', ALDH1L1: 'High (8.4)', CD3D: 'None (0.0)' },
        desc: 'Supports synaptic functions and brain health.'
      },
      {
        name: 'Embryonic Stem Cell',
        color: '#8b5cf6',
        meanX: -2.0, meanY: -2.5, std: 0.7,
        markers: { SOX2: 'High (9.8)', NANOG: 'High (9.1)', CD19: 'None (0.0)' },
        desc: 'Pluripotent cell capable of differentiating into any cell type.'
      }
    ];

    // Generate 120 points per cell type
    for (const type of cellTypes) {
      for (let i = 0; i < 110; i++) {
        const x = type.meanX + this.randomNormal() * type.std;
        const y = type.meanY + this.randomNormal() * type.std;
        this.points.push({ x, y, type });
      }
    }
  }

  randomNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  resize() {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    this.width = parent.clientWidth;
    this.height = parent.clientHeight;

    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';

    this.ctx.resetTransform();
    this.ctx.scale(dpr, dpr);
    this.draw();
  }

  setupEvents() {
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const cx = this.width / 2;
      const cy = this.height / 2;
      const scale = 30; // mapping scale

      // Search for hovered point
      let hovered = null;
      let minDist = 12; // hover threshold in pixels

      for (const p of this.points) {
        const px = cx + p.x * scale;
        const py = cy - p.y * scale; // invert Y

        const dx = mx - px;
        const dy = my - py;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < minDist) {
          minDist = dist;
          hovered = p;
        }
      }

      if (hovered) {
        // Draw selection and update tooltip
        this.hoverPoint = hovered;
        this.draw();
        
        // Show tooltip
        this.tooltip.style.display = 'block';
        this.tooltip.style.left = `${mx + 15}px`;
        this.tooltip.style.top = `${my - 10}px`;
        this.tooltip.style.borderLeft = `4px solid ${hovered.type.color}`;
        
        let markerHtml = '';
        for (const [gene, val] of Object.entries(hovered.type.markers)) {
          markerHtml += `<div style="display:flex; justify-content:space-between; margin-top:2px;">
            <span style="font-weight:600; color:#475569;">${gene}:</span>
            <span style="font-family:monospace; color:#0f172a;">${val}</span>
          </div>`;
        }

        this.tooltip.innerHTML = `
          <div style="font-weight:700; color:${hovered.type.color}; font-size:0.8rem; margin-bottom:4px;">${hovered.type.name}</div>
          <div style="color:#64748b; font-size:0.68rem; margin-bottom:6px; line-height:1.3;">${hovered.type.desc}</div>
          <div style="border-top:1px solid #e2e8f0; padding-top:4px;">
            <div style="font-size:0.65rem; font-weight:700; color:#94a3b8; text-transform:uppercase;">Gene Expressions:</div>
            ${markerHtml}
          </div>
        `;
      } else {
        this.hoverPoint = null;
        this.tooltip.style.display = 'none';
        this.draw();
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverPoint = null;
      this.tooltip.style.display = 'none';
      this.draw();
    });
  }

  draw() {
    if (!this.ctx) return;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width / 2;
    const cy = this.height / 2;
    const scale = 30;

    // Draw reference grids
    this.ctx.strokeStyle = '#f1f5f9';
    this.ctx.lineWidth = 0.75;
    const gridSpacing = 40;
    for (let x = cx % gridSpacing; x < this.width; x += gridSpacing) {
      this.ctx.beginPath(); this.ctx.moveTo(x, 0); this.ctx.lineTo(x, this.height); this.ctx.stroke();
    }
    for (let y = cy % gridSpacing; y < this.height; y += gridSpacing) {
      this.ctx.beginPath(); this.ctx.moveTo(0, y); this.ctx.lineTo(this.width, y); this.ctx.stroke();
    }

    // Draw all points
    for (const p of this.points) {
      const px = cx + p.x * scale;
      const py = cy - p.y * scale;

      this.ctx.fillStyle = p.type.color;
      this.ctx.globalAlpha = this.hoverPoint ? (this.hoverPoint === p ? 1.0 : 0.2) : 0.65;
      
      this.ctx.beginPath();
      this.ctx.arc(px, py, this.hoverPoint === p ? 5.5 : 3.5, 0, Math.PI * 2);
      this.ctx.fill();

      if (this.hoverPoint === p) {
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 1.5;
        this.ctx.stroke();
      }
    }
    this.ctx.globalAlpha = 1.0;

    // Draw cluster labels on screen
    const labels = [
      { name: 'T-Cells', color: '#ef4444', x: -3.5, y: 3.1 },
      { name: 'B-Cells', color: '#10b981', x: 3.0, y: 3.6 },
      { name: 'Astrocytes', color: '#3b82f6', x: 1.0, y: -4.0 },
      { name: 'Stem Cells', color: '#8b5cf6', x: -2.0, y: -3.4 }
    ];

    this.ctx.font = 'bold 10px system-ui, sans-serif';
    this.ctx.textAlign = 'center';
    
    for (const label of labels) {
      this.ctx.fillStyle = label.color;
      const lx = cx + label.x * scale;
      const ly = cy - label.y * scale;
      
      // Draw background pill
      this.ctx.fillStyle = 'rgba(255,255,255,0.9)';
      const textWidth = this.ctx.measureText(label.name).width;
      this.ctx.fillRect(lx - textWidth/2 - 4, ly - 9, textWidth + 8, 14);
      
      this.ctx.strokeStyle = label.color;
      this.ctx.lineWidth = 0.5;
      this.ctx.strokeRect(lx - textWidth/2 - 4, ly - 9, textWidth + 8, 14);

      this.ctx.fillStyle = label.color;
      this.ctx.fillText(label.name, lx, ly + 1);
    }
  }

  destroy() {
    window.removeEventListener('resize', this.resizeHandler);
  }
}

// Bind to window for global access
window.ManifoldTraverser = ManifoldTraverser;
window.GeneticsPlot = GeneticsPlot;
