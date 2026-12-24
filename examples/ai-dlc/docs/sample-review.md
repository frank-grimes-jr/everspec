<!-- everspec:local -->
# Sample review of the editor adapter

This is a teaching fixture. The agents, checks and results in the map are illustrative.

## DR-1 · Reload

Save “First edit” and open the editor again with the same store. The example reads back “First edit”. This case covers one writer only.

## DR-3 · Concurrent edits

Open the same draft in two tabs. Save “First edit” in A, then save “Older edit” from B. The adapter replaces the value of the single key. Reloading A returns “Older edit”. The first version should remain available until the writer chooses.
