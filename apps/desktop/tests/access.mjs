const campaign = 'hoof-and-yeet:fury';
/** The local disk contract includes both device records independently of campaign health. */
export const diskSettings = ['kiln:boot', campaign + ':keyboard'];

/** Exercise the mirror against a writable or a protected disk. */
export function diskAccess(protectedSave) {
  const legacy = campaign + ':v1';
  return protectedSave
    ? { writable: diskSettings, readOnly: [campaign, legacy] }
    : { writable: [...diskSettings, campaign], readOnly: [legacy] };
}
