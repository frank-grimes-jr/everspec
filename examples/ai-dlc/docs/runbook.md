<!-- everspec:local -->
# Draft missing after reload

Training scenario · No live service is connected. The release owner coordinates recovery and escalates suspected loss to the storage owner.

## Diagnose
Compare the last acknowledged version with the version returned after reload. Check whether cleanup ran between the two events. Use IDs and timestamps, never the writer’s text.

## Recover
Pause cleanup in the test environment. Preserve both versions and restore the snapshot into an isolated store. Stop if either original is missing. Let the writer choose before any replacement.

## Verify
Reload from both test tabs. Compare the chosen text byte for byte, confirm both originals remain available, then resume cleanup. Record the environment and outcome in verification.md.
