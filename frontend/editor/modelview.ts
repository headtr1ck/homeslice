// Two versions of a model side by side (as it came, and as it would be kept), turned together:
// so the detail to keep can be chosen by looking, not by numbers alone.
import * as THREE from "three";
import { loadModelUrl } from "../render/models";

export class ModelCompare {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  private scenes: [THREE.Scene, THREE.Scene] = [this.scene(), this.scene()];
  private models: [THREE.Object3D | null, THREE.Object3D | null] = [null, null];
  private urls: [string, string] = ["", ""];
  // as the card looks at a house: from the south-east, from above at an angle
  private azimuth = Math.PI / 4;
  private elevation = 0.6;
  private edges = false;
  private drag: { x: number; y: number } | null = null;
  private frame = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setScissorTest(true);
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
  }

  private scene(): THREE.Scene {
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 6, 4);
    s.add(sun);
    return s;
  }

  /** Shows a model on one side (0: as it came, 1: as it would be kept); false if it can't be loaded. */
  async show(side: 0 | 1, url: string): Promise<boolean> {
    if (this.urls[side] === url) return true;
    this.urls[side] = url;
    const model = await loadModelUrl(url);
    // another one was asked for meanwhile
    if (this.urls[side] !== url) return true;
    const old = this.models[side];
    if (old) {
      this.scenes[side].remove(old);
      dispose(old);
    }
    this.models[side] = model;
    if (model) {
      this.scenes[side].add(model);
      this.setEdges(this.edges);
    }
    this.draw();
    return !!model;
  }

  /** Shows the triangles' edges: what the detail is. */
  setEdges(on: boolean) {
    this.edges = on;
    for (const model of this.models) {
      model?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        let lines = mesh.children.find((c) => c.userData.edges) as THREE.LineSegments | undefined;
        if (on && !lines) {
          lines = new THREE.LineSegments(new THREE.WireframeGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0x1a237e, transparent: true, opacity: 0.35 }));
          lines.userData.edges = true;
          mesh.add(lines);
        }
        if (lines) lines.visible = on;
      });
    }
    this.draw();
  }

  /** Draws both, side by side (each one's name is under its half). */
  draw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.render());
  }

  private render() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const [vw, vh] = [w / 2, h];
    // both framed alike: by the original's box, so a smaller version doesn't look bigger
    const box = new THREE.Box3();
    for (const m of this.models) if (m) box.expandByObject(m);
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    const centre = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2 || 1;
    const aspect = vw / vh;
    Object.assign(this.camera, { left: -r * aspect, right: r * aspect, top: r, bottom: -r, near: r * 0.01, far: r * 10 });
    this.camera.updateProjectionMatrix();
    const dir = new THREE.Vector3(Math.sin(this.azimuth) * Math.cos(this.elevation), Math.sin(this.elevation), Math.cos(this.azimuth) * Math.cos(this.elevation));
    this.camera.position.copy(centre).addScaledVector(dir, r * 4);
    this.camera.lookAt(centre);
    // a light ground, whatever the theme: models are made to be seen on one
    const background = new THREE.Color("#eef0f3");
    this.scenes.forEach((scene, i) => {
      scene.background = background;
      const [x, y] = [i * vw, 0];
      this.renderer.setViewport(x, y, vw, vh);
      this.renderer.setScissor(x, y, vw, vh);
      this.renderer.render(scene, this.camera);
    });
  }

  private down = (e: PointerEvent) => {
    this.drag = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture(e.pointerId);
  };
  private move = (e: PointerEvent) => {
    if (!this.drag) return;
    this.azimuth -= (e.clientX - this.drag.x) * 0.01;
    this.elevation = Math.max(-0.2, Math.min(1.5, this.elevation + (e.clientY - this.drag.y) * 0.01));
    this.drag = { x: e.clientX, y: e.clientY };
    this.draw();
  };
  private up = () => (this.drag = null);

  dispose() {
    cancelAnimationFrame(this.frame);
    for (const m of this.models) if (m) dispose(m);
    this.renderer.dispose();
  }
}

function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.geometry) return;
    mesh.geometry.dispose();
    for (const m of ([] as THREE.Material[]).concat(mesh.material ?? [])) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}
