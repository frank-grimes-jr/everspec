<!-- everspec:local -->
# From the editor to storage

The editor sends the draft to drafts-api. The API commits the text to draft-store and submits housekeeping work to save-queue. The cleanup worker must preserve the active version.

The Infrastructure view reads these five resources from infrastructure.md. The diagram describes a design, not a live deployment.
