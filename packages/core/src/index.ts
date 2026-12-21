/**
 * @kiln/core: the determinism kit (seeded random, fixed-step runner, input
 * logs, state hashes) and the primitives every layer shares: machine, ease,
 * Scope, Signal, Json, Result. Layer 0: it imports nothing, and never
 * touches the DOM, timers or npm packages.
 *
 * Determinism kit:
 * - random, hashSeed, stream, nextRandom: seeded mulberry32 draws, FNV-1a
 *   seeds, and streams derived from stable keys and kept as plain data;
 * - dmath: sin, cos, atan2, acos, exp, ipow, hypot with the same bits in
 *   every engine;
 * - stateHash, eventHash, StateShapeError: hashes of plain-data state and
 *   event windows, refusing what is not plain JSON data;
 * - SimDef, ClockPort, Runner: a sim stepped at a fixed rate on a clock,
 *   inputs stamped onto ticks, stalls skipped or paused (DEFAULT_STALL);
 * - InputLog, InputLogRecorder, replay, CHECK_EVERY: runs recorded as the
 *   actions of each tick, replayed and checked hash by hash.
 *
 * Shared primitives: machine (pure state tables), ease (bit-stable curves),
 * createScope (ownership trees), signal (watchable values), Json and
 * DeepReadonly (plain data), Result with ok and err (failures as values).
 *
 * Host policy, pure and fed by the caller:
 * - createGovernor, Tier: the render quality tier, moved by frame timing;
 * - createBudget, DEVICE_BUDGETS: bytes per asset group against per-device
 *   caps, and what to evict (idle level groups, least recently used first)
 *   before a tier drops;
 * - SaveSchema, decodeSave, encodeSave: versioned saves, migrated, read from
 *   legacy keys and never thrown on, whatever the stored text.
 *
 * Device ports, DOM-free (implemented by @kiln/platform, faked by
 * @kiln/testkit): FramePort, LifecyclePort, ViewportPort, InputPort, KvPort,
 * HapticsPort, CapsPort. ThermalState is the installed player’s heat advisory.
 */

export {
  type BudgetCaps,
  type BudgetLine,
  type BudgetPlan,
  createBudget,
  DEVICE_BUDGETS,
  type DeviceClass,
  type MemoryBudget,
} from './budget.ts';
export { dmath, type DMath } from './dmath.ts';
export { type EaseName, ease } from './ease.ts';
export {
  eventHash,
  type HashOptions,
  type NonFinite,
  StateShapeError,
  stateHash,
} from './hash.ts';
export {
  createGovernor,
  type Governor,
  type Tier,
  type TierStep,
} from './governor.ts';
export { type DeepReadonly, err, type Json, ok, type Result } from './json.ts';
export {
  CHECK_EVERY,
  type Check,
  type InputLog,
  type InputLogHeader,
  InputLogRecorder,
  type InputLogWriter,
  type LogSource,
} from './log.ts';
export { type Machine, type MachineTable, machine } from './machine.ts';
export {
  type CapsPort,
  type FramePort,
  type GestureKind,
  type HapticsPort,
  type InputPort,
  type Insets,
  type KvPort,
  type KvWrite,
  type LifecycleEvent,
  type LifecyclePort,
  type ThermalState,
  type ViewportInfo,
  type ViewportPort,
  type Visibility,
} from './ports.ts';
export { hashSeed, nextRandom, random, type Stream, stream } from './random.ts';
export { type Mismatch, replay, type ReplayResult } from './replay.ts';
export { Runner, type RunnerOptions } from './runner.ts';
export {
  type DecodedSave,
  decodeSave,
  encodeSave,
  type FreshReason,
  type LegacySave,
  type SaveSchema,
} from './save.ts';
export { createScope, type Releasable, type Scope } from './scope.ts';
export { type Signal, type SignalSource, signal } from './signal.ts';
export {
  type ClockPort,
  DEFAULT_STALL,
  type FrameContext,
  type FrameResult,
  type GameId,
  type PauseReason,
  type SimDef,
  type StallPolicy,
  type SummaryValue,
  type TickEvent,
  type TickHandler,
} from './sim.ts';
