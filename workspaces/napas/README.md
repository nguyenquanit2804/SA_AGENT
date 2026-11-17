# Workspace: NAPAS Interbank Transfer (pilot)

Seed model for the pilot **Mobile Banking — NAPAS Interbank Transfer**, in the
directory layout `archi validate` reads (`model.yaml` + `entities/` + `relationships.yaml`).

```bash
pnpm archi validate workspaces/napas/model
```

## What is in it

| Element | Basis |
|---|---|
| 4 Systems: Mobile Banking, ePayment, Core Banking (internal), NAPAS (external) | Pilot scope |
| Actor "Mobile Banking customer", UseCase "Interbank transfer via NAPAS" | Pilot scope |
| `category`, `status` of each System | **Assumption** — schema requires them; confirm against CMDB |

## What is deliberately missing

Services, interfaces, calls, events, data entities, flows and deployment are all
**unknown**. They are not modelled until there is a SourceArtifact (BRD, API
catalogue, sequence diagram, CMDB export) to cite. The draft profile therefore
reports a warning that the use case has no main Flow (UC-002); that warning is
the honest state of the model, not a bug.

Lifecycle is `draft`. It should not move to `review` until the main flow is
backed by evidence.
