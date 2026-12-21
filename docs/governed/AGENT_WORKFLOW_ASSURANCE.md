# Agent Workflow Assurance — positive, negative, chaos, and recovery

**Document ID:** `TOS-DOC-GOV-AGENT-ASSURANCE-0001`  
**State:** Proposed for governed review; not an execution grant or activated control  
**Intake:** #71; roadmap #19 (milestones 4, 6, 9); related #28/#29 (context continuity), #45 (additive reconciliation)  
**Pinned design baseline:** TOS `ced1bf0d627a2c63fae7b4949078a93c31873abb`; TSAL `496d099004bd825ebdede8f12dcd8d0b3542901e`

## Purpose and authority

A human-accountable engineering team delivers functional, people-centered products before embedding AI or automation in products. Agents are reusable assignment functions, not product runtime dependencies. A provider-neutral workflow may initially be human-assisted through a native collaboration environment, without an external model API integration or a permanent worker service.

This proposal specializes [BVA](BATCH_VERIFY_ACTIVATE_WORKFLOW.md); it does not replace it, add a native contract type, edit an existing contract/schema, authorize a provider, activate an agent, grant a credential or approve any promotion. The applicable owner and project authority remain controlling. Material work follows TOS-DEC-020 (GitHub issue/milestone tracker and evidence). Use the existing registry and actual approved contract instances; template status is not runtime authority.

## Team, roles and assignment

- Owner: product decisions, material scope/authority changes, reserved actions and promotion.
- CTO or other named human-accountable coordinator: intake, task dependency checks, work-order routing, scope/lease/grant reconciliation, conflict handling, and durable checkpoint/receipt. One coordination writer in the human-assisted initial mode; agents send proposals rather than editing shared state.
- Reusable project knowledge is versioned, scoped and source-bound. Synthetic development data is default; sensitive data access requires separate explicit authorization.
- Role card, named agent/session, bounded objective, permitted operations and targets, exact base, allowed paths, forbidden paths, required commands, stop conditions, acceptance, distinct review and evidence destination must precede execution. Native work-order schema remains unchanged; separate linked grant, lease, task, evidence and reviewer records carry additional details.
- Special-purpose specialist may be commissioned only by the coordinator within an approved task and bounded profile. No unapproved recursive delegation or inherited privileges; specialist stops at checkpoint, revocation, completion or expiry.

Reuse [agent registry](../../agents/registry.yaml) and [pre-engine roster](../architecture/pre-engine-agent-roster.md). These functional mappings neither create new TOS agent IDs nor claim availability.

| Function / registry role | Responsibility and boundary |
| --- | --- |
| Contract Steward / contract-steward | Propose versioned contract changes and tests; not own auditor. |
| Contract Auditor / contract-auditor | Review exact candidate and conformance; no self-audit. |
| Truth Steward / truth-steward | Reconcile conflicting authoritative observations; preserve UNKNOWN. |
| Requirements Steward / requirements-steward | User stories, acceptance, decisions and gaps; no unapproved product choices. |
| Evidence Steward / evidence-steward | Exact-candidate receipts and independent evaluation; no author self-verification. |
| Security and Privacy Steward / security-privacy-steward | Scope, data and threat review, denied-path checks; no new access without approval. |
| Release and Promotion Steward / release-promotion-steward | Exact-head evidence and recommendation; no reserved promotion action by role alone. |
| Knowledge Steward / knowledge-steward | Versioned context, glossary and durable handoff; no silent source rewriting. |
| Workflow Coordinator / workflow-coordinator | Intake, admission, resource ownership, message/event journal, reconciliation, stop. |
| Integration Steward / integration-steward | Interface/adaptor mappings and failure modes; no unapproved provider or deployment. |
| Project software implementer / temporary specialist | Project function, not canonical role ID; isolate small changes, return exact diff and tests. |

The registry declares its agent engine not implemented. The five specified roles have human-assisted execution metadata; the remaining five are unavailable. The registry is reconciled with the pre-engine roster for specification status only. Logical project assignments neither grant authority nor activate any role. Recheck actual authorization before each use.

## Tool library and authority

The available tool catalog is not an authorization grant. Recheck capability availability and actual connector/credential scope at dispatch. Assign smallest read/write profile per task; human-assisted prompt boundaries are not a security ACL. Privileged access requires deterministic admission where mechanically evaluable, with no alternate adapter bypass.

| Profile | Permitted only when granted | Default exclusions |
| --- | --- | --- |
| Source read | Approved source/version, project-context retrieval | Unrelated private data and arbitrary connectors |
| Scoped messaging | Named peers/coordinator, correlated proposal/ack/handoff | External communications, sensitive payloads |
| Coordination | Approved task dispatch, status, bounded stop; controlled ledger writes | Standing workers, unapproved recursion or shared mutation |
| Repository read | Exact authorized repo/ref, issues/PR/test receipts | All repository writes |
| Isolated implementation | Approved issue/work order, branch/path scope, bounded local tests | Main, production, secrets, releases, destructive operations |
| Review/evidence | Exact candidate readback, approved read-only validation | Author self-approval, mutation of candidate |
| Infrastructure preview/read | Explicit target, synthetic test context | DB writes, secrets, deployments, costs and new paid resources |
| Privileged operations | Separately approved operation and environment, mechanical admission and negative checks | All other privileged operations |

## Asynchronous coordination and resource ownership

Use existing task/work-order, message/event, lease, handoff, evidence and evaluation controls. Display human-readable projections without changing canonical schema or state vocabulary. Native task states are backlog, ready, leased, active, review, verification, blocked, done, cancelled. Ready is not authority. Pending ACK, conflicting claim and unavailable session are reasons/derived state, not proof of completion.

1. Define outcome, risk, dependencies, source, approval, target, grant, budget, and stop condition; pin the exact candidate/base.
2. Reserve disjoint resource keys or branch/worktree paths before dispatch; check overlap with existing owner. Read-only lanes may share a pinned snapshot. An agent cannot claim new scope on its own.
3. Dispatch and receive explicit ACK; named peers may exchange scoped messages; all scope/state changes pass through the coordinator. A message includes stable ID, correlation, task, sender/recipient, type, source/base, payload, observed timestamp and ACK state. Keep original observations and disagreements.
4. Reconcile exactly once: same ID/same content is duplicate/no-op; conflicting content for the same ID quarantined/HOLD; out-of-order ACK waits for the referenced record. Apply the quarantine lifecycle below, including when a late dependency arrives. No unacknowledged dependency or unresolved collision can pass a gate.
5. Freeze exact output; distinct reviewer checks candidate and evidence. If modified, invalidate dependent review and rerun.
6. On interruption/expiry, stop or revoke grant, preserve partial work and exact fingerprint, reconcile session/remote effects and ownership before reassignment. Expiry alone is not permission to overwrite. A replacement agent reads durable checkpoint, acknowledges grant, resumes unfinished work only.
7. Record evidence and closure readback, release reservation, record next explicit gate. Never equate role description, credentials, registration, approval, conformance, grant, admission, execution and verification.

### Message identity and quarantine invariant

- The coordination authority defines the message identity scope and canonical content representation before execution. Persist original ID, candidate/scope, original content or digest, competing observations, origin state, and collision revision. Same ID/same canonical content is a no-op unless the ID is held or retired; different content is a collision, never a replacement or an additional effect.
- Collision containment takes precedence over deduplication, dependency resolution, retry, recovery and gate evaluation. A pending original and all competing variants MUST remain non-executable and unavailable for automatic drain even if the referenced record later arrives. A collision discovered after an effect preserves that effect and prevents further action under the ID; do not assume rollback occurred. Preserve the original and all competing evidence until an authorized disposition is durably recorded.
- Only the designated authorized reconciliation actor may resolve a collision using a verified decision bound to the exact candidate, message ID, current collision revision, permitted disposition, reason and evidence reference. A new competing variant invalidates a prior unexecuted resolution grant; missing, stale or mismatched authority/HOLD. Reconcile actual effects before releasing a gate. The conservative reference disposition retires the disputed ID, clears only its pending reservation, preserves original/competing evidence and any prior effect, and never replays that ID. Any genuinely new work requires a fresh ID and separate valid authorization. A resolution does not discharge an unrelated dependency or collision.
- A held or retired ID cannot be reintroduced by a duplicate, late ACK, resumption or automated retry. A processed-but-quarantined or retired ID cannot satisfy a new dependent ACK; that dependency holds for explicit reconciliation. Recovery steps and message IDs are distinct namespaces; recovery must be explicitly scoped to authorized unfinished steps and may not bypass message quarantine. A resolved collision retains a durable resolution receipt and retired-ID tombstone for the applicable replay horizon. A runtime implementation must prove atomic journal/hold/tombstone updates, durable readback and safe concurrent/restart handling; in-memory examples do not establish these properties.

These are initially coordinator-enforced controls. For real concurrent writers demonstrate atomic ownership/fencing or equivalent and safe revocation, stale-token refusal, and actual denied mutation before claiming enforcement. A Page, issue or dashboard is a coordination projection, not an always-on worker, secure lock, or authoritative runtime state.

## Assurance gates (proposed mandatory operating baseline)

Every agent-enabled workflow assesses all applicable gates and records requirements before execution. A material executable/workflow change groups positive, negative, chaos and recovery tests into the BVA batch. A static document/read-only task can use proportionate safe fixtures/reviews. No task is required to execute irrelevant failure scenarios; justify applicability explicitly. Required applicable checks cannot be skipped to declare PASS. Risk and actual side effects determine fidelity.

| Gate | Required proof and behavior |
| --- | --- |
| G0 Admission | Approved task/work order; exact base/target; authorized operations, exclusions, risk class, limits and stop conditions; acceptance traceability. Unknown scope/authority blocks. |
| G1 Positive | Observable golden path and expected transitions; verified permitted outcome, independently read back when side effects matter. |
| G2 Negative | Invalid inputs, identity/target, unauthorized tool/action, overlapping scope, wrong base, forbidden transition, malformed/missing evidence, duplicate/conflicting messages where applicable. Seed deliberate violations to ensure detection. Prove actual safe denial path before claiming runtime enforcement. |
| G3 Chaos | Isolated material faults: interrupted or expired worker, lost/duplicated/out-of-order message, unavailable dependency, corrupt/stale/missing state, concurrent conflict, retry exhaustion, ambiguous external outcome. Preserve invariants and bounded effects; no harmful production injection. |
| G4 Recovery | Exact durable checkpoint, pre/post state, session/lease revocation and explicit new grant; resume unfinished steps only; safe replay/refusal, rollback/compensation or reconciliation. Unknown external effect holds; do not blindly retry. |
| G5 Independent verification | Distinct reviewer and exact immutable candidate, observable expected/actual checks and evidence. Candidate change invalidates affected evidence; author cannot verify own material work. |
| G6 Activation and closeout | Separately authorized bounded activation if applicable; pre-state, actual effect, independent authoritative readback, negative post-activation proof, safe replay; durable receipts, release resources and explicit next gate. |

PASS means the relevant observable condition actually holds for the exact candidate. FAIL means a demonstrated violation; BLOCKED a known missing prerequisite; UNKNOWN missing, pending, stale, conflicting or ambiguous evidence. HOLD is progression disposition, not a substitute for evidence status. Document non-applicability and reason separately. Never promote while a required criterion is not PASS. Review/technical PASS is not owner approval.

### Acceptance coverage and exact-candidate gate invariant

Before any gate, freeze the authorized acceptance set and its version, with unique stable criterion IDs, applicability, evidence requirements and approval source (CTR-015/016/018; CTR-069–073, 093/095). An approved change creates a new version and invalidates affected evidence; gate callers cannot define, remove, substitute or supply their own PASS list. Derive the mandatory set from trusted readback, not request payloads, reviewer assertions alone, or a count.

For each required ID, resolve exactly one authoritative current evaluation bound to that ID, the exact candidate, expected evidence and authorized distinct reviewer. A full evidence journal may contain multiple historical records; the current evaluation projection must reconcile them before the gate. Validate the ID set for exact coverage and uniqueness, reject unknown/substituted/duplicate IDs, and require nonempty evidence references matching the expected authoritative evidence, not arbitrary truthy values, and verified matching subject, version, status and review. Validate the actual authorized owner and explicit affirmative approval; a string or caller assertion is not approval. Missing, stale, conflicting, unbound, FAIL, BLOCKED or UNKNOWN evidence holds. An explicitly authorized N/A classification is recorded outside the mandatory set; an empty or silently reduced set is not proof of completion. Authority to promote is separate and must be current, candidate-bound and verified. A distinct reviewer cannot self-approve or be invented by the requester.

The gate MUST fail closed if any required dependency or ACK is unresolved, any collision is unresolved, or any required evidence is missing or non-PASS. Full positive coverage, independent review, explicit authority and absence of blockers are conjunctive conditions; neither a successful subset nor a successful test count satisfies them. A candidate change invalidates affected evidence and requires re-evaluation.

## Existing contract and TSAL mapping

| Concern | TOS-CTR references | Existing TSAL failure categories |
| --- | --- | --- |
| Acceptance, done, milestone, promotion and task | 015–018, 022–025 | F19, F20, F22, F27, F49, F50 |
| Message and ownership | 024, 025, 044, 092 | F01–F04, F16–F18, F37, F40, F48–F49 |
| Evidence, validation, test strategy, negative control, observability | 069–073 | F27–F28, F38–F43, F50–F52 |
| Role, authority, tool permission, override | 085–087, 096 | F09–F10, F35, F44–F46 |
| Agent evaluation, independent review, audit | 091, 093, 095 | F27, F38, F43, F50 |
| Failure, retry, recovery and escalation | 094, 096 | F05–F08, F11–F18, F29–F31, F40–F43 |
| Scheduled/external-authority systems when applicable | BVA and project contracts | F24–F26, F32–F34, F51–F52 |

Reuse the pinned [TSAL failure-test matrix](https://github.com/peteywee/TSAL/blob/496d099004bd825ebdede8f12dcd8d0b3542901e/FAILURE-TEST-MATRIX.md) and [control plane protocol](https://github.com/peteywee/TSAL/blob/496d099004bd825ebdede8f12dcd8d0b3542901e/interfaces/CONTROL-PLANE-PROTOCOL.md); do not create a competing F-series or alter existing schemas. R2/R3 projects classify material cases tested/N/A/deferred with rationale; deferred required evidence holds promotion. For R3 uncertain/non-idempotent external effects, simulate remote acceptance with lost ACK after recording intent, transition UNKNOWN, block blind retries, reconcile remote truth and assert truthful transition. Prove replay cannot create a second effect if relying on provider idempotency. Real privileged denial and wrong-target/alternate-adapter checks must be independently verified in approved safe environments.

## Test card and evidence

```text
Test ID / applicable contracts / TSAL failure IDs
Task / owner authorization / exact candidate and base / target environment
Risk / fixture / initial state / applicable or reason excluded
Injection / expected invariant / observed behavior / actual command
External side effect: none, confirmed, or unknown
Authoritative final state; recovery/rollback; replay or refusal
Evidence source, captured UTC, exact version, freshness, limitations
Distinct reviewer; PASS/FAIL/BLOCKED/UNKNOWN, reason, next action
```

Use the existing `schemas/evidence.schema.json` shape: evidence_id, evidence_class, subject, version, method, result, captured_at. Preserve additional scope and test-card information in linked records rather than adding unsupported fields. Evidence class (automated/local_manual/deployed_delivered/external_approval) is distinct from result and fidelity. A passing simulation does not prove actual role/tool enforcement, live distributed locking, durability across separate conversations, external effect or billing state.

## Reference rehearsal and repeatable regression

Two controlled synthetic rehearsals recorded 9/9 and 13/13 scoped criteria; the latter included ten reference-policy tests plus actual interruption of a running read-only worker and recovery by a fresh task session reading an exact saved checkpoint, followed by independent review/closure. These are historical, limited procedural outcomes; private coordination records and session identifiers are not included in this public proposal. No actual forbidden business operation was attempted. Persistent cross-conversation delivery, real credential isolation/permission enforcement, distributed fencing, full native admission and runtime production fault tolerance are not established. No claim of billing verification or measured savings.

Run the dependency-free illustrative fixture:

```sh
node scripts/agent-workflow-assurance-reference.mjs
```

The fixture asserts 57 reference cases and detects 28 deliberately weakened variants, including a combined ingress/drain regression reproducing the unsafe collision lifecycle. It preserves the original 22 cases and adds exact coverage, trusted evidence and approval binding, pending-dependency and quarantine holds, late dependency, conflict history, stale/forged resolution, ID retirement, unrelated blocker and safe recovery cases. The expected baseline is all cases PASS and every disabled variant detected. The positive cases ensure a reject-all model is not accepted; mutation checks detect weakened authority, tool allowance, resource claims, stale bases, malformed/duplicate/conflicting/out-of-order and pending messages, review/gate, recovery and unknown-effect retry. Independent review of the earlier candidate identified two high-severity gaps despite its 22/22 case and 13/13 mutation result: incomplete criterion acceptance and automatic execution of a quarantined pending ID. Historical results are not proof of corrected controls. Regression probes must fail on the earlier candidate and pass on the corrected candidate; each deliberately weakened variant must be detected. It is a synthetic single-process exercise, **not** an agent engine, a real grant system, or a test of platform/production behavior. Do not use it as an authorization boundary. The fixture uses synthetic trusted records, in-memory state and exact JSON serialization for message comparisons; production authority, canonical serialization/digest, durable state, actual side effects and concurrent safety require separate implementation and verification. Existing CI, package scripts, scoped-admission and receipt-integrity tests are unchanged; execute the fixture as an explicit review gate for this candidate, and propose any future CI integration separately after evaluating existing governed-document dependencies.

## Temporary local verification while hosted CI is unavailable

Git history and review may continue on an approved isolated draft branch; a billing or service block does not lower acceptance, authorize spending, or make missing Actions checks PASS. Before a candidate is pushed with a CI-skip instruction, independently verify the exact proposed change and execute the applicable checked-in CI commands against the complete pinned repository and required historical fixtures, with the specified runtime, dependencies, and required environment capabilities. Record each command, result and exact revision; map any environmental differences or unavailable steps to BLOCKED/UNKNOWN. Targeted reference tests alone are not equivalent to the repository's CI. Never forge checks, remove required checks, change workflow/protection settings, or represent skipped checks as passing. If required local equivalence or independent review is unavailable, hold publication under the approved policy. Keep the PR draft and promotion blocked until exact-head required hosted checks and owner authority are satisfied, or a separate governed alternative is expressly approved.

### Standing owner-approved alternative — 2026-12-21

Last updated: 2026-12-21T12:41:15Z (UTC). Canonical authority: **TOS-DEC-022**, [issue #75](https://github.com/peteywee/topshelf-operating-system/issues/75). The owner expressly approved the local-only alternative while hosted CI is unavailable or the owner directs that it remain unused. Agents must not repeatedly request authorization for this substitution alone. Proceed on an already-authorized merge scope only after all gates below pass:

1. Freeze exact repository, base, candidate head/tree and scope; capture UTC-dated work order and reviewer identity.
2. Run the complete applicable checked-in CI command set locally on the pinned toolchain, dependencies and historical fixtures. Run relevant native positive, negative, regression and recovery checks. Record exact command, version, environment, result and limitations; no missing required tests.
3. Independent read-only reviewer verifies exact-head evidence, scope, security/authority boundaries, and applicable audit freshness. Changed candidate, stale evidence, conflict or any mandatory FAIL/BLOCKED/UNKNOWN returns HOLD.
4. Verify exact PR head/base, branch/ruleset controls and review-thread resolution; preserve audit-anchor ancestry. A real required hosted status that cannot be satisfied is HOLD. Never bypass or change protections, fabricate status or call skipped checks PASS.
5. Merge only the approved work when all above pass; use UTC-dated merge receipt, authoritative main readback, tree/ancestry/freshness and applicable native post-merge verification. Fix and reverify one failure at a time.
6. Report hosted CI as NOT RUN/UNAVAILABLE; do not dispatch Actions or incur spend. The rule remains in force until the owner revokes it or explicitly re-enables hosted CI. Recheck actual repository controls per PR, not owner approval for the already-authorized alternative.
7. Standing merge alternative is not a native project-admission grant, runtime authorization, product phase release, production deployment, external commitment, or authority to enlarge work scope. Stricter applicable repository/governance requirements prevail.

This applies to TOS and owner-authorized TOS-governed repositories. A new material scope or reserved action still requires its normal authority; a merge within an authorized scope does not require another approval merely because hosted CI is unavailable.

## Closure and future work

- Freeze exact candidate and independent evidence; no claims of canonical readiness until native review and promotion succeed.
- Test actual deterministic privileges and secure write ownership before concurrent material code mutation.
- Prove cross-conversation context retrieval, missing/stale checkpoint recovery and real transport/dedup in a separately approved scope (Coordinate #28/#29, not duplicate).
- Record discovered control failures with safe reproduction, invariant, regression case and proposed reusable adoption; preserve original evidence.
- Run BVA's activation, independent readback, negative post-activation and safe replay gates where applicable. No release, production mutation, scheduler, agent role activation, or product phase promotion follows solely from this proposal.

