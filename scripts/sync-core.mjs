// Copies src/core (single source of truth) into supabase/functions/_shared/core for Deno deploys.
// Run automatically by `npm run functions:deploy`; the copy is git-ignored.
import { cpSync, rmSync } from 'node:fs';

const dest = 'supabase/functions/_shared/core';
rmSync(dest, { recursive: true, force: true });
cpSync('src/core', dest, { recursive: true, filter: (src) => !src.endsWith('.test.ts') });
console.log(`synced src/core -> ${dest}`);
