import { isDeepStrictEqual } from 'node:util';

function optionsOf({
  seed,
  tutorial = false,
  route,
  perks = [],
  resume = null,
  feats = [],
}) {
  return { seed, tutorial, route, perks, resume, feats };
}

// Free Play receives its seed before the title opens. A fresh tour still rolls its own.
function selected(selection, scenario) {
  if (!selection || !Number.isInteger(selection.seed)) return false;
  if (selection.free !== Boolean(scenario.freeLevel)) return false;
  const actual = optionsOf(selection);
  const wanted = optionsOf(scenario.options);
  if (!selection.free && !wanted.resume) actual.seed = wanted.seed;
  return isDeepStrictEqual(actual, wanted);
}

function sameLevel(level, wanted) {
  if (!level || !Number.isFinite(level.at)) return false;
  const { at: _at, ...state } = level;
  return isDeepStrictEqual(state, wanted);
}

function retryCheck(data, scenario, notes) {
  const { marks, levels } = data;
  if (
    !marks.death ||
    !(marks.again >= marks.death) ||
    !(marks.control1Presented >= marks.again)
  )
    notes.push('Missing retry presentation');
  if (levels.length !== 2 || !sameLevel(levels[1], scenario.restart))
    notes.push('Again failed to restore checkpoint');
}

function liveCheck(data, input, notes) {
  const { marks } = data;
  if (!marks.resume || !(marks.resumePresented >= marks.resume))
    notes.push('Missing live resume');
  if (input.resumeCancelTick === null || data.actions.length !== 3)
    notes.push('Missing or misplaced live input reset');
  if (
    input.live.nextFrameMs.n !== 2 ||
    input.live.eligible.length !== 2 ||
    data.poses.length !== 2 ||
    data.actions.slice(0, 2).some(([, action]) => action !== 'L')
  )
    notes.push('Missing live kick response');
  if (!marks.hitPresented || !data.events.some((e) => e[1] === 'hit'))
    notes.push('No live impact');
}

function retrySeen({ play, failed, retry, control0Presented }) {
  return play <= failed && failed <= retry && retry <= control0Presented;
}

function cancelledFirst({ start, cancelled, play }) {
  return start <= cancelled && cancelled <= play;
}

function completeTicket(marks, retry) {
  let previous = retry ? marks.retry : marks.play;
  const name = retry ? 'retrySet' : 'mediaSet';
  for (let n = 1; n <= 5; n++) {
    const next = marks[name + n];
    if (!Number.isFinite(next) || !(next >= previous)) return false;
    previous = next;
  }
  return previous <= marks.kit && marks.kit <= marks.control0Presented;
}

function checkTicket(marks, recovery, notes) {
  const retry = recovery?.kind === 'retry';
  if (retry && !(recovery.blocked > 0 && retrySeen(marks)))
    notes.push('Missing failure or out-of-order retry');
  else if (!retry && marks.failed !== undefined) notes.push('Launch failed');
  else if (!completeTicket(marks, retry))
    notes.push('Missing or out-of-order media sets');
}

function checkRecovery({ marks, recovery }, notes) {
  checkTicket(marks, recovery, notes);
  if (!recovery) return;
  if (!recovery.kept || !recovery.restored)
    notes.push('Recovery changed the checkpoint');
  if (recovery.kind === 'cancel' && !cancelledFirst(marks))
    notes.push('Cancellation did not precede launch');
}

/** The title selection and initial state are independent evidence. A replay can replace a wrong selection. */
export function verifyOpening(data, scenario, input, ticks, notes) {
  checkRecovery(data, notes);
  if (!selected(data.selection, scenario))
    notes.push('Unexpected launch selection');
  if (!sameLevel(data.levels[0], scenario.opening))
    notes.push('Unexpected opening state');
  if (scenario.restart) retryCheck(data, scenario, notes);
  else if (data.levels.length !== 1) notes.push('Unexpected restart');
  const through = scenario.restart && data.marks.end ? scenario.end : data.last;
  if (!(through >= ticks)) notes.push('Incomplete scenario');
  if (!scenario.replay) liveCheck(data, input, notes);
}
