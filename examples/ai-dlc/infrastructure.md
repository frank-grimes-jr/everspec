# Draft recovery

This design sketch accompanies the “Keep a draft after reload” walkthrough.
It describes an example application and doesn't deploy anything.

## Infrastructure

| Resource | Type | Depends on |
| --- | --- | --- |
| editor | Web client | drafts-api |
| drafts-api | Application service | draft-store, save-queue |
| draft-store | Document database | |
| save-queue | Event queue | |
| cleanup | Background worker | save-queue, draft-store |
