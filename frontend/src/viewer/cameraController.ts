import { type PerspectiveCamera, type Ray, Raycaster, Sphere, Vector2, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { cubeTurn } from "./cubeShape";
import {
  CLICK_TOLERANCE_PX,
  createDoublePressDetector,
  type Direction,
  framingDistance,
  HOME_DIRECTION,
  mouseButtonsFor,
  type NavigationMode,
  nearestAngle,
  viewAngles,
} from "./navigation";

export interface CameraView {
  azimuth: number;
  polar: number;
  distance: number;
  target: Vector3;
}

const MOVE_DURATION_MS = 300;
/** Framed while nothing is imported. */
const EMPTY_SPACE = new Sphere(new Vector3(), 110);
/** Looking exactly along Z would leave the horizontal direction undefined. */
const MIN_POLAR = 1e-3;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Moves the camera: mouse gestures of Fusion, framing and standard views. */
export class CameraController {
  private readonly controls: OrbitControls;
  private readonly middlePresses = createDoublePressDetector();
  private content = EMPTY_SPACE;
  private move: { from: CameraView; to: CameraView; start: number | null } | null = null;
  private readonly disposal = new AbortController();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly element: HTMLElement,
    private readonly requestFrame: () => void,
    private readonly onChange: (view: CameraView) => void,
  ) {
    camera.up.set(0, 0, 1); // read by OrbitControls when it is created
    this.controls = new OrbitControls(camera, element);
    this.controls.enableDamping = false;
    this.controls.zoomToCursor = true;
    this.setContent(null);
    this.setMode("select");
    this.apply(this.framed(viewAngles(HOME_DIRECTION)));
    this.controls.addEventListener("start", this.stopMove);
    this.controls.addEventListener("change", this.publish);
    element.addEventListener("pointerdown", this.onPointerDown);
    element.addEventListener("pointerup", this.onPointerUp);
    element.addEventListener("mousedown", preventAutoscroll);
  }

  dispose() {
    this.disposal.abort();
    this.controls.dispose();
    this.element.removeEventListener("pointerdown", this.onPointerDown);
    this.element.removeEventListener("pointerup", this.onPointerUp);
    this.element.removeEventListener("mousedown", preventAutoscroll);
  }

  setMode(mode: NavigationMode) {
    this.controls.mouseButtons = mouseButtonsFor(mode);
  }

  /** What there is to frame, or null. The zoom limits follow, for parts from 0.1 mm to 10 m. */
  setContent(content: Sphere | null) {
    this.content = content ?? EMPTY_SPACE;
    this.controls.minDistance = Math.min(2, this.content.radius / 50);
    this.controls.maxDistance = Math.max(20_000, this.content.radius * 20);
  }

  /** Frame everything without changing the orientation. */
  fit = () => {
    this.moveTo(this.framed(this.view()));
  };

  home = () => {
    this.moveTo(this.framed(viewAngles(HOME_DIRECTION)));
  };

  private lookFrom(direction: Direction) {
    this.moveTo({ ...this.view(), ...viewAngles(direction) });
  }

  /** The left button went down on the view cube: a drag turns the view, a click looks from this side. */
  pressCube(press: PointerEvent, direction: Direction) {
    let last = { x: press.clientX, y: press.clientY };
    let dragging = false;
    const released = new AbortController();
    const signal = AbortSignal.any([released.signal, this.disposal.signal]);

    this.controls.enabled = false; // the left button may already orbit, pan or zoom
    this.element.setPointerCapture(press.pointerId); // follow the mouse outside the cube and the window
    this.element.addEventListener(
      "pointermove",
      ({ clientX: x, clientY: y }) => {
        const [dx, dy] = [x - last.x, y - last.y];
        if (!dragging && Math.hypot(dx, dy) <= CLICK_TOLERANCE_PX) return;
        if (!dragging) this.stopMove();
        dragging = true;
        last = { x, y };
        const view = this.view();
        const turn = cubeTurn(dx, dy);
        this.apply({ ...view, azimuth: view.azimuth + turn.azimuth, polar: view.polar + turn.polar });
      },
      { signal },
    );
    this.element.addEventListener("pointerup", () => !dragging && this.lookFrom(direction), { signal });
    // Always the last event of the press, even when Windows interrupts it.
    this.element.addEventListener(
      "lostpointercapture",
      () => {
        released.abort();
        this.controls.enabled = true;
      },
      { signal },
    );
  }

  /** While the mouse holds something else, such as a handle. */
  suspend(isSuspended: boolean) {
    this.controls.enabled = !isSuspended;
  }

  /** Continue the current movement. Called before each frame. */
  advance(now: number) {
    if (!this.move) return;
    this.move.start ??= now;
    const { from, to, start } = this.move;
    const progress = Math.min(1, (now - start) / MOVE_DURATION_MS);
    const t = easeInOut(progress);
    if (progress === 1) this.move = null;
    this.apply({
      azimuth: mix(from.azimuth, to.azimuth, t),
      polar: mix(from.polar, to.polar, t),
      distance: mix(from.distance, to.distance, t),
      target: from.target.clone().lerp(to.target, t),
    });
    this.requestFrame();
  }

  view(): CameraView {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    return {
      azimuth: Math.atan2(offset.y, offset.x),
      polar: Math.acos(Math.min(1, Math.max(-1, offset.z / distance))),
      distance,
      target: this.controls.target.clone(),
    };
  }

  /** From the eye, through a place of the window in pixels. */
  rayThrough(x: number, y: number): Ray {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const caster = new Raycaster();
    caster.setFromCamera(new Vector2((2 * (x - left)) / width - 1, 1 - (2 * (y - top)) / height), this.camera);
    return caster.ray;
  }

  private framed({ azimuth, polar }: Pick<CameraView, "azimuth" | "polar">): CameraView {
    const { center, radius } = this.content;
    const distance = framingDistance(radius, this.camera.fov, this.camera.aspect);
    return { azimuth, polar, distance, target: center.clone() };
  }

  private moveTo(to: CameraView) {
    const from = this.view();
    this.move = { from, to: { ...to, azimuth: nearestAngle(from.azimuth, to.azimuth) }, start: null };
    this.requestFrame();
  }

  private apply({ azimuth, polar, distance, target }: CameraView) {
    const safePolar = Math.min(Math.PI - MIN_POLAR, Math.max(MIN_POLAR, polar));
    const flat = distance * Math.sin(safePolar);
    this.controls.target.copy(target);
    this.camera.position.set(
      target.x + flat * Math.cos(azimuth),
      target.y + flat * Math.sin(azimuth),
      target.z + distance * Math.cos(safePolar),
    );
    this.controls.update();
    this.publish();
  }

  private readonly publish = () => {
    const view = this.view();
    this.camera.near = view.distance / 100;
    this.camera.far = view.distance * 100;
    this.camera.updateProjectionMatrix();
    this.onChange(view);
    this.requestFrame();
  };

  private readonly stopMove = () => {
    this.move = null;
  };

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.button === 1 && this.middlePresses.press(event.timeStamp, event.clientX, event.clientY)) this.fit();
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (event.button === 1) this.middlePresses.release(event.clientX, event.clientY);
  };
}

function preventAutoscroll(event: MouseEvent) {
  if (event.button === 1) event.preventDefault();
}
