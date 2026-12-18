/**
 * RigView: one rig drawn with Pixi, a container per slot placed at its
 * bone's world matrix each frame, showing the attachment its pose and skin
 * give it, re-sorted only when the pose's draw order changed.
 */

import type { Scope } from '@kiln/core';
import {
  type Pose,
  POSE_STRIDE,
  type Rig,
  type Skin,
  solveSocket,
} from '@kiln/rig';
import { Container, Matrix } from 'pixi.js';
import {
  type ArtLookup,
  attachmentView,
  freeAttachmentView,
} from './attachments.ts';

/** RigView.shown after a skin change: nothing is shown yet, whatever the pose says. */
const UNSHOWN = -2;
/** RigView.tints before a slot's first tint: no 0xRRGGBBAA equals it. */
const UNTINTED = -1;

function refusePose(r: Rig, p: Pose): never {
  throw new RangeError(
    `A RigView of rig '${r.id}' (${r.slots.length} slots, ${r.bones.length} bones) was applied a pose of ${p.attachment.length} slots and ${p.world.length / POSE_STRIDE} bones: apply poses made by createPose of the rig the view draws.`,
  );
}

function refuseSkin(r: Rig, s: Skin): never {
  throw new RangeError(
    `A RigView of rig '${r.id}' was given a skin of rig '${s.rig}': compose the skin with composeSkin from the rig the view draws.`,
  );
}

function refuseDestroyed(r: Rig): never {
  throw new RangeError(
    `A RigView of rig '${r.id}' was applied a pose after destroy() or the end of its scope: stop drawing it when its scope ends, or make a new view.`,
  );
}

function refuseSocket(r: Rig, name: string): never {
  const known = [...r.sockets.keys()];
  throw new RangeError(
    `Rig '${r.id}' has no socket '${name}': ${known.length === 0 ? 'it has no sockets; add them to RigDef.sockets.' : `its sockets are ${known.join(', ')}.`}`,
  );
}

/**
 * Draws one rig with Pixi. `view` holds a container per slot (labelled by
 * the slot's name) and, above them, the socket containers socket() made.
 * Nothing shows until skin() gives a skin; apply() then places each slot
 * at its bone's world matrix from the pose (solveWorld it first), shows the
 * attachment the pose and skin give it (none for -1, a point or a hull),
 * tints it by the pose's 0xRRGGBBAA, and re-sorts the slots by the pose's
 * draw order only when orderChanged is set, clearing it. The scope owns the
 * view: its end destroys it, unless destroy() came first.
 */
export class RigView {
  /** The rig's drawing: add it to a layer; the game places it there. */
  readonly view: Container;
  /** What Scope.live() shows for this view. */
  readonly label: string;
  private readonly rig: Rig;
  private readonly art: ArtLookup;
  private readonly slots: Container[] = [];
  /** Per slot × Rig.attachments, as Skin.attachments: what each attachment draws. */
  private displays: (Container | null)[] = [];
  /** The attachment index each slot shows, UNSHOWN after a skin change. */
  private readonly shown: Int16Array;
  /** The 0xRRGGBBAA each slot is tinted, UNTINTED before its first. */
  private readonly tints: Float64Array;
  private readonly socketNames: string[] = [];
  private readonly socketViews: Container[] = [];
  private readonly matrix = new Matrix();
  private readonly socketMatrix = new Float64Array(POSE_STRIDE);
  private done = false;

  /**
   * A view of `r` whose attachments draw the textures `art` gives their
   * frames (picture textures and atlas frames, sized as they will draw),
   * owned by `scope`.
   */
  constructor(r: Rig, art: ArtLookup, scope: Scope) {
    this.rig = r;
    this.art = art;
    this.label = `rig:${r.id}`;
    this.view = new Container({ label: r.id });
    this.shown = new Int16Array(r.slots.length).fill(UNSHOWN);
    this.tints = new Float64Array(r.slots.length).fill(UNTINTED);
    r.slots.forEach((name, s) => {
      const slot = new Container({
        label: name,
        blendMode: r.blend[s] ?? 'normal',
        visible: false,
      });
      slot.zIndex = s;
      this.slots.push(slot);
      this.view.addChild(slot);
    });
    scope.own(this);
  }

  /**
   * Shows `s` (composeSkin of this view's rig): every attachment it gives
   * a slot is built now, and what the previous skin built is freed. The
   * next apply() shows what its pose names.
   */
  skin(s: Skin): void {
    const r = this.rig;
    if (s.rig !== r.id) refuseSkin(r, s);
    this.freeDisplays();
    const stride = r.attachments.length;
    this.displays = s.attachments.map((attachment, k) => {
      if (attachment === null) return null;
      const slot = Math.floor(k / stride);
      const bone = r.slotBone[slot] ?? 0;
      const made = attachmentView(
        attachment,
        r.length[bone] ?? 0,
        this.art,
        r.attachments[k % stride] ?? '',
      );
      if (made !== null) this.slots[slot]?.addChild(made);
      return made;
    });
    this.shown.fill(UNSHOWN);
  }

  /**
   * Draws `p`, a solved pose of this view's rig: slot transforms from
   * p.world, attachments, tints, the draw order when p.orderChanged (then
   * cleared), and every socket container at its socket. Throws a
   * RangeError for a pose of another rig, or once the view is destroyed.
   * @hot
   */
  apply(p: Pose): void {
    if (this.done) refuseDestroyed(this.rig);
    if (p.attachment.length !== this.slots.length) refusePose(this.rig, p);
    for (let s = 0; s < this.slots.length; s += 1) this.applySlot(p, s);
    if (p.orderChanged) {
      this.sort(p.order);
      p.orderChanged = false;
    }
    for (let k = 0; k < this.socketViews.length; k += 1) this.placeSocket(p, k);
  }

  /**
   * The container that follows socket `name` (a child of view, above every
   * slot, labelled by the name): hang hats and sparks in it. It moves from
   * the next apply(). Throws a RangeError for a socket the rig lacks.
   */
  socket(name: string): Container {
    const known = this.socketNames.indexOf(name);
    if (known >= 0) {
      const made = this.socketViews[known];
      if (made !== undefined) return made;
    }
    if (!this.rig.sockets.has(name)) refuseSocket(this.rig, name);
    const socket = new Container({ label: name });
    socket.zIndex = this.slots.length + this.socketViews.length;
    this.socketNames.push(name);
    this.socketViews.push(socket);
    this.view.addChild(socket);
    return socket;
  }

  /** Frees the view, its slots, sprites, meshes and sockets, never the art's textures; once. */
  destroy(): void {
    if (this.done) return;
    this.done = true;
    this.freeDisplays();
    this.view.destroy({ children: true });
  }

  /** Places slot `s` from `p`, showing and tinting what it says. @hot */
  private applySlot(p: Pose, s: number): void {
    const slot = this.slots[s];
    if (slot === undefined) return;
    const attachment = p.attachment[s] ?? -1;
    if (attachment !== this.shown[s]) this.show(slot, s, attachment);
    if (!slot.visible) return;
    this.place(slot, p.world, (this.rig.slotBone[s] ?? 0) * POSE_STRIDE);
    const rgba = p.rgba[s] ?? 0xffffffff;
    if (rgba !== this.tints[s]) this.tint(slot, s, rgba);
  }

  /** Sets `view`'s transform to the matrix at m[o..o+5]. @hot */
  private place(view: Container, m: Float64Array, o: number): void {
    this.matrix.set(
      m[o] ?? 1,
      m[o + 1] ?? 0,
      m[o + 2] ?? 0,
      m[o + 3] ?? 1,
      m[o + 4] ?? 0,
      m[o + 5] ?? 0,
    );
    view.setFromMatrix(this.matrix);
  }

  /** Tints slot `s` 0xRRGGBBAA: the colour as its tint, the low byte as its alpha. */
  private tint(slot: Container, s: number, rgba: number): void {
    this.tints[s] = rgba;
    slot.tint = rgba >>> 8;
    slot.alpha = (rgba & 0xff) / 0xff;
  }

  /** Shows attachment `attachment` on slot `s`, hiding the one before. */
  private show(slot: Container, s: number, attachment: number): void {
    const stride = this.rig.attachments.length;
    const before = this.shown[s] ?? UNSHOWN;
    const old = before >= 0 ? this.displays[s * stride + before] : null;
    if (old) old.visible = false;
    const next =
      attachment >= 0 && attachment < stride
        ? this.displays[s * stride + attachment]
        : null;
    if (next) next.visible = true;
    slot.visible = Boolean(next);
    this.shown[s] = attachment;
  }

  /** Re-sorts the slots back to front by `order` (slot indexes). */
  private sort(order: Uint8Array): void {
    for (let k = 0; k < order.length; k += 1) {
      const slot = this.slots[order[k] ?? k];
      if (slot !== undefined) slot.zIndex = k;
    }
    this.view.sortChildren();
  }

  /** Places socket container `k` at its socket in `p`. @hot */
  private placeSocket(p: Pose, k: number): void {
    const view = this.socketViews[k];
    if (view === undefined) return;
    solveSocket(this.rig, p, this.socketNames[k] ?? '', this.socketMatrix);
    this.place(view, this.socketMatrix, 0);
  }

  /** Frees the current skin's display objects. */
  private freeDisplays(): void {
    for (const made of this.displays)
      if (made !== null) freeAttachmentView(made);
    this.displays = [];
  }
}
