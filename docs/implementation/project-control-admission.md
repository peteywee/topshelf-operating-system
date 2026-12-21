# Project-control admission (pre-engine)

Issue #73. The catalog describes templates; a project packet instantiates a complete applicable set. Neither schema validation nor boot readiness grants approval. This mechanism is a read-only, owner-assisted admission gate, not a project writer, enterprise identity provider, distributed lock, production ACL, agent engine, phase release, or merge permission.

## Workflow

1. Prepare a dedicated, frozen governance packet rooted at its own directory. The native project, manifest, facts, requirements, boot, decisions, intake answers, source pin, 105-row applicability record, and JSON arrays in `.tos/controls/` are required. Use exact catalog/intake/decision mirrors from the pinned canonical TOS commit. Do not copy private project records into TOS.
2. From the packet root, using an approved exact-version TOS checkout with the source pin in its history, run `tos admission inspect /absolute/path/to/tos`. A validated draft records exact coverage, project identity, phase, source commit, and a SHA-256 commitment over all sorted packet file paths and file digests (except root Git metadata). Empty or missing required records, wrong ownership, placeholders, duplicate IDs, wrong template content, omitted core controls, or deferred records without an explicit hold fail closed. Project, native intake, and boot must pass; active runtime modules are excluded.
3. Obtain independent semantic review of the complete packet, actual applicability/risks, and HOLD fields. The human owner controls a private OS trust directory `~/.tos-execution/project-admission/` (both directory and parent mode 0700). The operator must provision the grant independently of the candidate author; **the CLI does not create or approve grants**. An owner-private regular file named `<packetSha256>.json` (0600) contains the following fields, with actual values and actual evidence:
   - projectRoot, projectId, repository, sourcePin, packetSha256, phase, owner: exactly as emitted by inspect;
   - scope: project-controls-only; ownerDecision: approved;
   - author, reviewer: distinct named actors, different from the owner; reviewResult: PASS; reviewPacketSha256: exact packet digest; reviewEvidence: owner-verified locator;
   - issuedAt, expiresAt: actual ISO UTC timestamps with current validity (seconds, optional three-digit milliseconds, and Z suffix; date-only values and invalid calendar dates are rejected).
4. Run `tos admission gate /absolute/path/to/tos`. It recomputes packet and readiness, checks the private record and snapshot again, and returns ADMITTED_FOR_REVIEWED_SCOPE only for the exact reviewed packet. Missing, malformed, revoked, expired, contradictory, changed, or unapproved records return HOLD with nonzero exit. The gate is repeatable and does not mutate contracts; effective admission is a derived, revocable result, never a rewrite of draft evidence. Re-run immediately before any dependent use.
5. A scope approval admits the reviewed governance controls as governing that precise preparation scope, not all work described inside them. Unresolved body fields stay HOLD. Phase release, task authorizations, contract activation for other phases, legal/financial commitments, runtime grants, and production promotion need their own approval and evidence.

The optional programmatic `inspectDraftGrant` diagnostic recomputes the full structural draft from source paths and can return DRAFT_GRANT_MATCHES, **not** admission. It is useful for synthetic fixtures; only `admitProjectControls` performs native validation and uses the actual OS trust location and clock. The gate has no caller-provided validated packet or trust-directory parameter.

## Trust and limitations

Trust in the approved canonical checkout and in the OS operator's owner-maintained directory is a prerequisite. This design does not cryptographically authenticate human identity, dereference external review evidence, or protect against another process with the same UID. Owner provisioning and verification of the actual review evidence are external to the candidate; do not treat a caller assertion, test fixture, or repository file as authority. Never use this as an ACL or claim actual host enforcement. Concurrent packet writers must be excluded; digest rereads detect observed changes but are not fencing. Prefer immutable isolated snapshots. Grant removal revokes future evaluations. No new contract IDs or canonical contract changes.

## Version 2 recurrence-prevention acceptance contract

This tighter admission format implements existing TOS-CTR-004 (authority), TOS-CTR-006
(manifest), TOS-CTR-012 (change control), TOS-CTR-015 (acceptance criteria),
TOS-CTR-069 (evidence), and TOS-CTR-070 (validation), not a change to canonical
template identities. Reject a version 1 packet by default; migrate only an isolated
copy, preserve the old digest and review, independently review the new digest,
and obtain a separate current owner grant.

- Manifest `admission_contract_version: 2`. Both native project record and
  manifest project contain exactly id, name, owner, company, repository, lifecycle,
  status, phase; all agree. Status is `hold_pending_native_admission`.
  The explicit phase must match the lifecycle record; phase names are opaque,
  not a grant. Lifecycle requires `native_admission: pending`,
  `phase_release: hold`, `runtime_grant: hold`, `promotion: hold`.
  Any retained `phase_1` flag must remain hold. Unknown authority fields fail closed.
- Nonempty unique manifest module dispositions use required, conditional, or
  not_applicable; native validated boot decisions must match exactly. Every
  recomputed intake-selected module is required. Intake owner/company match
  the packet, autonomous agents must explicitly be no, boot roles are human-assisted, and payment scope needs
  a required payment module. Neither a boot recommendation nor intake selection
  activates a runtime module.
- Exact singleton `applies_to: [projectId]`; put human scope qualifiers in the
  definition's scope, not the identity list. Forbid unknown contract header,
  definition, obligation, assurance and change/exit fields. Validate optional
  metadata but never let it grant authority. Required body keys remain pinned
  to the canonical template.
- Preserve every previously reproduced authority, duplicate-key, placeholder,
  time-validity, coverage and review-separation failure as a negative regression.
  Positive tests must demonstrate a real valid draft; a reject-all gate is not
  success. Tests may simulate native-provider agreement, but actual native
  packet validation and an independent reviewer are separate release evidence.
- Any material change to this gate demands a versioned change record, an exact
  before/after repro, bounded positive and negative checks, an independent
  exact-candidate review, and fresh ancestry-valid audit verification before
  promotion. Missing/ambiguous evidence is HOLD, not PASS. No grant creation,
  phase release, runtime activation, or production promotion follows.

Run the existing CI-included Vitest suite for the contracts package. Check the actual
native packet via `tos admission inspect`; `tos admission gate` must HOLD unless
the separately managed current, exact-digest owner grant exists. Keep results
bound to the exact source commit and packet digest; do not reuse old grant evidence
for any migrated packet.
