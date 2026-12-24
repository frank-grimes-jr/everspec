#!/usr/bin/env node
// Explicit opt-in entry point. Never included in the plugin's pre-approved commands.
import { publishMap } from './build.mjs';
import { verifyRequirements, watchBuild } from './lib/verifier.mjs';
import { parseArgs } from './lib/common.mjs';

const args = parseArgs(process.argv.slice(2));
if (args.watch) await watchBuild(args);
else await publishMap(verifyRequirements);
