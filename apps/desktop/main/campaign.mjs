import { campaignAwards, restoreCampaignFeats } from './awards.mjs';

const campaign = 'hoof-and-yeet:fury';

async function readStat(sdk, current, name) {
  if (!current()) return null;
  const row = await sdk.stats.getStatInt(name);
  return row?.name === name && current() ? row.value : null;
}

async function reportProgress(sdk, current, name, value, limit) {
  if (!current()) return false;
  const range = await sdk.achievements.getAchievementProgressLimitsInt(name);
  if (range?.minProgress !== 0 || range.maxProgress !== limit || !current())
    return false;
  return (
    (await sdk.achievements.indicateAchievementProgress(name, value, limit)) ===
    true
  );
}

// A file queued during the last level can finish after Steam has changed users.
function statistics(sdk, current) {
  return campaignAwards({
    getStat: (name) => readStat(sdk, current, name),
    async setStat(name, value) {
      return current() && (await sdk.stats.setStatInt(name, value)) === true;
    },
    async unlocked(name) {
      if (!current()) return null;
      // Only positive evidence can suppress a durable local award. A wrapper read failure also returns false.
      const earned = await sdk.achievements.isAchievementUnlocked(name);
      return current() ? earned : null;
    },
    progress: (name, value, limit) =>
      reportProgress(sdk, current, name, value, limit),
    async unlock(name) {
      return (
        current() && (await sdk.achievements.unlockAchievement(name)) === true
      );
    },
  });
}

// A backup never feeds Steam awards, stats or the normal hydration path.
async function previousForAccount(files, open) {
  if (!open()) throw new Error('Profile unavailable.');
  const rows = await files.previous();
  if (!open()) throw new Error('Profile unavailable.');
  return rows;
}

const screens = new Map([
  ['title', '#Fury_Title'],
  ['play', '#Fury_Play'],
  ['boss', '#Fury_Boss'],
  ['smash', '#Fury_Smash'],
  ['pause', '#Fury_Pause'],
  ['watch', '#Fury_Watch'],
  ['results', '#Fury_Results'],
]);

function updatePresence(sdk, screen, level) {
  const token = screens.get(screen);
  if (!token) return false;
  const detail = screen === 'title' ? null : String(level);
  if (!sdk.richPresence.setRichPresence('level', detail)) return false;
  return sdk.richPresence.setRichPresence('steam_display', token);
}

/** Only durable progress reaches Steam. Friends see a room and level, never a profile or score. */
export class SteamCampaign {
  #sdk;
  #current;
  #warn;
  #awards;
  #closed = false;
  #online = false;
  #pending = false;
  #wanted = ['title', 0];
  #shown = null;
  constructor(sdk, current, warn) {
    this.#sdk = sdk;
    this.#current = current;
    this.#warn = warn;
    this.#awards = statistics(sdk, () => this.#ready());
  }
  #ready() {
    if (this.#closed || !this.#current()) return false;
    try {
      return this.#sdk.user.isLoggedOn() === true;
    } catch (error) {
      this.#warn('Steam network unavailable', error);
      return false;
    }
  }
  #flush() {
    if (this.#ready())
      void this.#awards.flush().catch((e) => this.#warn('Steam stats', e));
  }
  #submit() {
    if (this.#pending || !this.#online || this.#closed) return;
    this.#pending = true;
    setImmediate(() => {
      this.#pending = false;
      this.#flush();
    });
  }
  publish() {
    if (!this.#ready()) {
      this.#shown = null;
      this.#online = false;
      return;
    }
    if (!this.#online) {
      this.#online = true;
      this.#submit();
    }
    if (this.#shown === this.#wanted) return;
    try {
      if (updatePresence(this.#sdk, ...this.#wanted))
        this.#shown = this.#wanted;
    } catch (error) {
      this.#warn('Steam display', error);
    }
  }
  activity(screen, level) {
    if (this.#closed || !screens.has(screen) || !Number.isInteger(level))
      return;
    if (screen === 'title' ? level !== 0 : level < 1 || level > 2147483647)
      return;
    if (screen === this.#wanted[0] && level === this.#wanted[1]) return;
    this.#wanted = [screen, level];
    this.publish();
    this.#submit();
  }
  #report(row, live = false) {
    if (
      this.#closed ||
      row?.key !== campaign ||
      !row.text ||
      row.blocked ||
      !this.#current()
    )
      return;
    const connected = live && this.#online && this.#ready();
    if (!this.#awards.offer(row.text, connected ? 'live' : undefined)) return;
    if (connected) this.#flush();
    else this.#submit();
  }
  #restoreFeats(rows, row, snapshot) {
    if (!row || row.blocked || !snapshot) return rows;
    const legacy = rows.find((item) => item.key === campaign + ':v1');
    const empty = legacy?.text === null && !legacy.blocked;
    const text = restoreCampaignFeats(
      row.text,
      snapshot,
      this.#ready(),
      empty ? 'empty' : undefined,
    );
    if (text === row.text) return rows;
    return rows.map((item) => (item === row ? { ...row, text } : item));
  }
  // Take cached unlocks during disk I/O. A slow Steam client must not delay the title.
  async #restore(files, open) {
    if (!open()) throw new Error('Profile unavailable.');
    let snapshot;
    if (this.#ready()) {
      Promise.resolve()
        .then(() =>
          open() && this.#ready()
            ? this.#sdk.achievements.getAllAchievements()
            : undefined,
        )
        .then((rows) => {
          snapshot = rows;
        })
        .catch((error) => this.#warn('Steam awards unavailable', error));
    }
    const rows = await files.load();
    if (!open()) throw new Error('Profile unavailable.');
    const row = rows.find((item) => item.key === campaign);
    this.#report(row);
    const result = this.#restoreFeats(rows, row, snapshot);
    // The SDK can deliver an account change while reconciling even offline.
    if (!open()) throw new Error('Profile unavailable.');
    return result;
  }
  observe(files) {
    let accepting = true;
    const open = () => accepting && !this.#closed && this.#current();
    return {
      load: () => this.#restore(files, open),
      previous: () => previousForAccount(files, open),
      commit: async (job) => {
        if (!open())
          return {
            status: 'blocked',
            revision:
              Number.isSafeInteger(job?.revision) && job.revision > 0
                ? job.revision
                : 0,
          };
        const result = await files.commit(job);
        if (result.status === 'ok' && result.revision === job.revision)
          this.#report(job, true);
        return result;
      },
      close() {
        accepting = false;
        return files.close();
      },
    };
  }
  close() {
    if (this.#closed) return;
    this.#closed = true;
    const clear = this.#current();
    this.#awards.close();
    if (clear) this.#sdk.richPresence.clearRichPresence();
  }
}
