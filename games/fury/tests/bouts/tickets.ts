import type { TestContext } from 'node:test';
import { FuryArt } from '../../src/view/art';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastingOffice } from '../../src/view/openers/bout/company';
import { bossBout } from '../combat/late-cast';
import { findPerformer } from '../headliners/rehearsal';

/** Cast every billed opponent at the same perch the fight uses. The caller owns the test canvas. */
export function castBout(t: TestContext, level: number, seed: number) {
  const { s, host } = bossBout(level - 1, seed);
  const company = new CastingOffice();
  const art = new FuryArt();
  const tickets = s.enemies
    .filter((e) => e.kind === 'boss')
    .map((e) => {
      const member = company.cast(art, s, e);
      const actor = member.player;
      if (!(actor instanceof Headliner)) throw new Error(e.actor);
      const part = (label: string) => findPerformer(actor.view, label);
      return { member, actor, e, part };
    });
  t.after(() => {
    for (const { actor, member } of tickets) {
      actor.dispose();
      member.shadow.destroy();
    }
    company.clear();
    company.shade.destroy();
  });
  const draw = (width = 290) => {
    for (const { member, e } of tickets) member.place(s, e, s.time, width);
  };
  return { s, host, tickets, draw };
}
