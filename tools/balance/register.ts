import * as nodeModule from 'node:module';

// Loaded with `node --experimental-strip-types --import ./tools/balance/register.ts`. Node strips
// the types of a .ts file, but the sim and bots sources import each other without an extension
// (`./constants`), which Node's resolver does not complete. This resolve hook adds `.ts` to such a
// relative import when it comes from one of the source trees, and leaves every other specifier
// alone. The protocol and server trees joined with the server's transport (P3 of the online design,
// #433): `npm run server` and the room children the router forks load them through this hook. It
// needs no dependency, but `module.registerHooks` came in Node 22.15.

const MIN_NODE = '22.15';

/**
 * The source trees whose extensionless relative imports the hook completes. The server tree is the
 * whole package, so the room child the socket test starts from `packages/server/test` is covered.
 */
const SOURCE_TREES = ['/packages/sim/src/', '/packages/bots/src/', '/packages/protocol/src/', '/packages/server/'];

/** True for `./x` and `../x` with no extension on the last segment. */
function isExtensionless(specifier: string): boolean {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return false;
  const last = specifier.slice(specifier.lastIndexOf('/') + 1);
  return !last.includes('.');
}

if (typeof nodeModule.registerHooks !== 'function') {
  throw new Error(
    `This loader (tools/balance/register.ts) needs Node ${MIN_NODE} or later (module.registerHooks); this is Node ${process.versions.node}.`,
  );
}

nodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    if (
      parent === undefined ||
      !isExtensionless(specifier) ||
      !SOURCE_TREES.some((tree) => parent.includes(tree))
    ) {
      return nextResolve(specifier, context);
    }
    return nextResolve(`${specifier}.ts`, context);
  },
});
