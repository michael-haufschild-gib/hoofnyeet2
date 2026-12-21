/** The four Studio services that own physical Rojo source roots. */
export const STUDIO_SERVICES = [
  'ReplicatedFirst',
  'ReplicatedStorage',
  'ServerScriptService',
  'ServerStorage',
] as const;

type StudioService = (typeof STUDIO_SERVICES)[number];
type ServiceRoot = { $className: StudioService; $path: string };

/** Map local input services into an isolated place with no live place or asset identifiers. */
export function studioProject(rules: number) {
  const tree: Record<string, ServiceRoot | string> = {
    $className: 'DataModel',
  };
  for (const service of STUDIO_SERVICES) {
    tree[service] = { $className: service, $path: 'src/' + service };
  }
  return { name: 'Hoof and Yeet R' + rules, tree };
}

/** The only place operations are local. The portable verifier owns the shared rule syntax. */
export function studioCommand(argv: readonly string[]) {
  const args = argv[0] === '--' ? argv.slice(1) : argv;
  const mode = args[0];
  if (mode === undefined || mode === '--rules') return { mode: 'build', args };
  if (mode !== 'build' && mode !== 'clean' && mode !== 'audit')
    throw new Error('Expected build, audit or clean');
  return { mode, args: args.slice(1) };
}
