# WarmRoute for CodeStorm

## The product decision

A visitor has only the deployed link. Start with a question they can answer by trying the planner. How should three Ranchi shelters share nine bundles when 77 people need help? The opening shift uses fictional counts, a controlled forecast and four sample volunteers. The goal is to show how a planner behaves when there is too little stock.

Open two screens with the same QR link. There is no registration, external messaging, live purchase, or real dispatch. The PostgreSQL writes are real. Locations, pickup points and volunteer actions are for demonstration.

### A one-minute walkthrough

1. **0–12 seconds.** Open the bare site. Under the demonstration rule, there are 45 blankets for 77 people at 8°C. The three shelters need 40, 25 and 12. Filling them in order would send 40, 5 and 0. Assigning the next bundle to the lowest covered share sends 20, 15 and 10. The minimum planned coverage rises from 0% to 50%. Received counts stay at zero.
2. **12–25 seconds.** Choose **Use shorter trips**. Each shelter keeps its blanket count. For this starting scenario, straight-line distance summed over open bundles falls from 64.5 km to 50.5 km. The map and the list show which collection points changed. This is a model estimate, with one trip per bundle. It excludes traffic, road shape and combining trips.
3. **25–38 seconds.** Trigger the 3°C forecast. This example policy doubles the target. The shortage becomes 109. Record 20 extra blankets at Station Road. The shortage becomes 89 and open bundles can move. A reservation keeps its destination.
4. **38–55 seconds.** Race Riya and Aman. Look for one reservation and one confirmed conflict. Pick up on the other screen, then deliver. Refresh to see the same delivery. A transport error must never count as a losing claim.
5. **55–60 seconds.** Point to the shift log and actual delivery count. For deeper questions, open the extended simulator to show the route planner, low-data mode or offline reconciliation. Its data is independent.

## Review of the extended revision

The [source record](SOURCE.md) identifies the revision and every excluded export. This review covers repository structure, source and configuration, integrations and tests. It is not a field trial.

| Area | Finding | CodeStorm treatment |
| --- | --- | --- |
| `frontend/src/main.tsx`, `App.tsx`, views and components | Dozens of tools compete for attention. MapLibre and the city model are comparatively large. | A separate, bilingual dispatch entry loads first. The 2D map loads on demand. Full React navigation and the 3D map stay available under practice mode. |
| `frontend/src/api.ts`, `mock/mockApi.ts` | An empty API URL runs the shared engine and local storage in the browser. A URL enables the AWS API. Neither setting is a Dart backend. | `dispatch/client.ts` calls a same-origin Serverpod web route. The simulator displays a practice banner. No silent fallback into local state on a server error. |
| `shared/engine/allocate.ts`, `optimise.ts`, `demand.ts`, `vrp.ts` | The full planner handles multiple items, uncertain demand and vehicle tours. The TypeScript optimiser uses a fairness guard. | The live Dart planner works on one item in whole bundles. It compares a fixed-order baseline, preserves reservations and uses dynamic programming to minimise distance for the same counts. The larger solver remains available in practice. |
| `shared/engine/service.ts`, `entities.ts`, `journal.ts`, `backend/src/table.ts` | DynamoDB transactions and receipt keys prevent concurrent claims. | A PostgreSQL row per shift, a row lock, version checks and a bounded request ledger protect writes. No global reset. The demo keeps 16 activity entries and 128 successful command keys. |
| `backend/src/handler.ts`, `stream.ts`, `projector.ts`, `ws.ts` | Lambda, DynamoDB Streams and API Gateway push changes to clients. | Serverpod owns the live write. A visible screen refreshes every four seconds and when it regains focus. A claim expires on the next server request after 15 minutes. No AWS workers need to run. |
| `frontend/src/offline.ts`, `useWarmRoute.ts`, `shared/engine/hlc.ts` | The original offline queue and cached plan are keyed by sandbox. Switching identity while offline needs care. | The live UI pauses writes until connected. Keep rehearsal data separate from real people. Before extending offline writes to live accounts, scope pending actions and the cache by city, role and person, then test identity switches and stale retries. |
| `backend/src/bedrock.ts`, `assistant.ts`, `nightplan.ts`, `shared/engine/checkin.ts` | Bedrock is an AWS integration with deterministic fallbacks. | The public dispatch needs no LLM or secret. The simulator can demonstrate rule-based interpretation. Add a model only for a tested flow such as extracting a headcount for human confirmation. |
| `shared/engine/privacy.ts`, `integrations.ts`, `webhooks.ts`, `backend/src/aws.ts` | AWS services handle encryption, object storage, text alerts and external integrations. | The shared shift accepts predefined actions and counts, with no contact details, photos, external sends or real aid records. |
| `infra/`, cost and operations views | SAM, CloudFront, multi-region arrangements and cost models are AWS-specific. | Keep the AWS deployment path intact. The new Serverpod package serves React and handles dispatch. Do not present the AWS cost estimates as a Serverpod bill. |
| `sdk/`, `docs/openapi.yaml`, `formal/`, test suites | These describe the full API and its original claim protocol. | They stay covered by their existing checks. The smaller Dart API has independent unit, PostgreSQL HTTP and browser checks. The original formal model is not a proof of the new implementation. |
| `video/`, docs, asset and test tooling | The pre-recorded movie demonstrates another deployment. | Link the original exports separately. Use the current web URL for judging. |

## Priorities before judging

- **First,** launch from the event console, confirm that the deployed web assets and database work, test the QR link on two real devices and confirm the trial will remain active through review.
- **Then,** try the blind one-minute walkthrough with at least three people. Record whether each person can name the shortage, finish a handoff without help and explain the difference between planned and delivered stock. Publish actual counts and problems encountered.
- **For reliability,** record real hosted latency, actual error counts and the device/network used. The CI race runs locally on a runner. Historic AWS and in-memory performance numbers cannot establish Cloud performance.
- **Before field use,** replace shared-link access with named accounts and server-enforced roles. Introduce room creation quotas, explicit retention, recovery, durable event and receipt tables, verified shelter data, local approval of allocation rules and safeguards for location sharing. The present link grants edit access to its holder. Rooms expire after 24 hours, with bounded cleanup on new visits. Reopening an expired code can start a fresh demo.
- **If the project grows,** split contested records by bundle, add authenticated streams and monitor saturation. Preserve atomic updates and retries in the same transaction. A single locked row is deliberately small and easy to reason about for nine bundles.

## What to say if asked what changed

“I started with the WarmRoute winter-relief project. For CodeStorm I added a Serverpod and PostgreSQL dispatch flow. You can see how the plan changes when supplies arrive and watch two volunteers compete for one bundle. The numbers come from a sample scenario. The database enforces the pickup, and I can show the tests for it.”
