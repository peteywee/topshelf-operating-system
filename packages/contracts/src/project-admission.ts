import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import { parse as yaml } from "yaml";
import { validateProject } from "@topshelf-os/kernel";
import { evaluateIntakeFile } from "@topshelf-os/kernel/intake";
import { loadBootPacket } from "@topshelf-os/kernel/boot";
import { EXPECTED_CONTRACT_COUNT, parseContractRegister } from "./index.js";

type Dict = Record<string, unknown>;
const sections = ["contract", "definition", "obligations", "assurance", "change_and_exit", "contract_body"];
const scope = "project-controls-only";
const maxPacket = 16 * 1024 * 1024;
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const text = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0 && !/<[^<>\n]+>/.test(x);
const rec = (x: unknown): x is Dict => x !== null && typeof x === "object" && !Array.isArray(x);
const keys = (x: Dict, k: string[]) => Object.keys(x).length === k.length && k.every(v => Object.hasOwn(x, v));
const allowedKeys = (x: Dict, required: string[], optional: string[] = []) =>
  required.every(k => Object.hasOwn(x, k)) && Object.keys(x).every(k => required.includes(k) || optional.includes(k));
const assert: (v: unknown, m: string) => asserts v = (v, m) => { if (!v) throw new Error(m); };
const obj = (x: unknown, name: string): Dict => { assert(rec(x), "Invalid object: " + name); return x; };
const array = (x: unknown, name: string): unknown[] => { assert(Array.isArray(x), "Invalid array: " + name); return x; };
const str = (x: unknown, name: string): string => { assert(text(x), "Missing " + name); return x; };
const stringList = (x: unknown, name: string): string[] => {
  const a = array(x, name); assert(a.length && a.every(text), "Empty or invalid list: " + name); return a as string[];
};
const validPath = (p: string) => p.split("/").every(s => /^[a-zA-Z0-9_.-]+$/.test(s) && s !== "." && s !== "..");
const decode = (b: Buffer) => new TextDecoder("utf-8", { fatal: true }).decode(b);

// Syntax must first satisfy JSON.parse; then reject duplicate decoded object keys,
// including escaped aliases. Check nested objects without recursive parsing.
function strictJson(b: Buffer, name: string): unknown {
  const source = decode(b);
  const value: unknown = JSON.parse(source);
  const stack: (Set<string> | null)[] = [];
  let previous = "";
  for (const match of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\],:]/g)) {
    const token = match[0];
    if (token === "{") stack.push(new Set());
    else if (token === "[") stack.push(null);
    else if (token === "}" || token === "]") stack.pop();
    else if (token.startsWith('"') && (previous === "{" || previous === ",")) {
      const objectKeys = stack.at(-1);
      if (objectKeys) {
        const key: string = JSON.parse(token);
        assert(!objectKeys.has(key), "Duplicate JSON member in " + name + ": " + key);
        objectKeys.add(key);
      }
    }
    previous = token;
  }
  return value;
}

function readRegular(p: string, max = maxPacket, privateFile = false): Buffer {
  const fd = openSync(p, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = fstatSync(fd);
    assert(st.isFile() && st.size <= max, "Invalid file size or type");
    if (privateFile) assert(st.uid === process.getuid?.() && (st.mode & 0o077) === 0 && st.nlink === 1, "Grant must be owner-private");
    const b = readFileSync(fd);
    assert(b.length === st.size && b.length <= max, "File changed during read");
    return b;
  } finally { closeSync(fd); }
}
function snapshot(root: string): Map<string, Buffer> {
  let total = 0;
  const out = new Map<string, Buffer>();
  function walk(relative: string): void {
    for (const name of readdirSync(join(root, relative)).sort()) {
      if (!relative && name === ".git") continue; // Git metadata is not packet content.
      const p = relative ? relative + "/" + name : name;
      assert(validPath(p), "Unsafe packet path: " + p);
      const absolute = join(root, p);
      const st = lstatSync(absolute);
      assert(!st.isSymbolicLink() && realpathSync(absolute) === absolute, "Symlink or path escape: " + p);
      if (st.isDirectory()) walk(p);
      else {
        assert(st.isFile() && out.size < 2048, "Unsupported packet entry or count");
        const b = readRegular(absolute, maxPacket - total);
        if (p.endsWith(".json")) strictJson(b, p);
        total += b.length; out.set(p, b);
      }
    }
  }
  walk("");
  return out;
}
function digest(files: Map<string, Buffer>): string {
  return sha(JSON.stringify([...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([path, bytes]) => [path, sha(bytes)])));
}
function bytes(files: Map<string, Buffer>, p: string): Buffer {
  const b = files.get(p); assert(b, "Missing file: " + p); return b;
}
function json(files: Map<string, Buffer>, p: string): Dict { return obj(strictJson(bytes(files, p), p), p); }
function git(root: string, args: string[]): Buffer {
  return execFileSync("git", ["--no-replace-objects", "-C", root, ...args], {
    timeout: 3000, maxBuffer: maxPacket, stdio: ["ignore", "pipe", "pipe"],
    env: { PATH: "/usr/bin:/bin", LC_ALL: "C", GIT_ALLOW_PROTOCOL: "", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0" },
  });
}
function pinned(root: string, pin: string, p: string): Buffer {
  assert(validPath(p), "Unsafe template path");
  return git(root, ["show", pin + ":" + p]);
}

export interface AdmissionPacket {
  projectRoot: string; projectId: string; repository: string; owner: string; phase: string;
  sourcePin: string; packetSha256: string; required: string[]; conditional: string[]; notApplicable: string[];
  company: string; moduleDispositions: Record<string, string>;
}
export function inspectProjectControls(projectPath: string, tosPath: string): AdmissionPacket {
  const root = realpathSync(resolve(projectPath)); const tos = realpathSync(resolve(tosPath));
  assert(root !== tos, "Project and canonical TOS must be separate");
  const files = snapshot(root);
  const project = obj(obj(yaml(decode(bytes(files, ".tos/project.yaml"))), "project record").project, "project");
  const manifest = json(files, ".tos/project-manifest.json");
  assert(allowedKeys(manifest, ["admission_contract_version","project","tos","lifecycle","modules"], ["canonical_sources"]) &&
    manifest.admission_contract_version === 2, "Version 2 admission envelope required");
  const manifestProject = obj(manifest.project, "manifest project");
  const identity = ["id","name","owner","company","repository","lifecycle","status","phase"];
  assert(keys(project, identity) && keys(manifestProject, identity) && identity.every(key => text(project[key]) && manifestProject[key] === project[key]),
    "Project identity or lifecycle conflict");
  const state = obj(manifest.lifecycle, "lifecycle");
  assert(allowedKeys(state, ["phase","native_admission","phase_release","runtime_grant","promotion"], ["product_scope","phase_1"]) &&
    state.native_admission === "pending" && state.phase_release === "hold" && state.runtime_grant === "hold" &&
    state.promotion === "hold" && (!Object.hasOwn(state, "phase_1") || state.phase_1 === "hold") &&
    (!Object.hasOwn(state, "product_scope") || (state.product_scope === "approved" || state.product_scope === "pending")) &&
    project.status === "hold_pending_native_admission" && state.phase === project.phase,
    "Contradictory or missing pre-engine authority holds");
  const phase = str(state.phase, "phase");
  const projectId = str(project.id, "project ID"), repository = str(project.repository, "repository"), owner = str(project.owner, "owner"), company = str(project.company, "company");
  const modules = new Map<string,string>();
  for (const item of array(manifest.modules, "manifest modules")) {
    const m = obj(item, "module disposition"), id = str(m.id, "module ID");
    assert(keys(m, ["id","status"]) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !modules.has(id) &&
      typeof m.status === "string" && ["required","conditional","not_applicable"].includes(m.status), "Invalid or duplicate manifest module disposition");
    modules.set(id, m.status);
  }
  assert(modules.size > 0, "Missing manifest module dispositions");
  const source = json(files, ".tos/source-pin.json");
  const sourcePin = str(source.commit, "TOS source pin");
  assert(/^[0-9a-f]{40}$/.test(sourcePin) && source.governance_repo === repository, "Invalid source or project pin");
  assert(obj(manifest.tos, "manifest TOS").source_pin === sourcePin, "Manifest source pin conflict");
  assert(decode(git(tos, ["cat-file", "-t", sourcePin])).trim() === "commit", "Source pin is not a commit");
  git(tos, ["merge-base", "--is-ancestor", sourcePin, "HEAD"]);
  const registerPath = "registers/contract-register.csv";
  const canonicalRegister = pinned(tos, sourcePin, registerPath);
  assert(bytes(files, registerPath).equals(canonicalRegister), "Project catalog mirror differs from canonical source");
  const register = parseContractRegister(decode(canonicalRegister));
  const templates = new Map(register.map(r => [r.contractId, r]));
  assert(register.length === EXPECTED_CONTRACT_COUNT && templates.size === EXPECTED_CONTRACT_COUNT, "Canonical catalog coverage mismatch");
  // Intake and decision standards used by project validators must also be exact canonical mirrors.
  for (const p of ["standards/intake/questions.json","standards/intake/module-rules.json","standards/intake/tailoring.json","schemas/decision.schema.json"]) {
    assert(bytes(files, p).equals(pinned(tos, sourcePin, p)), "Canonical mirror mismatch: " + p);
  }
  const applicability = json(files, ".tos/applicability.json");
  assert(applicability.source_pin === sourcePin, "Applicability source pin conflict");
  const dispositions = array(applicability.records, "dispositions").map(x => obj(x, "disposition"));
  assert(dispositions.length === templates.size, "Incomplete applicability coverage");
  const ids = new Set<string>(), required: string[] = [], conditional: string[] = [], notApplicable: string[] = [];
  const controls = new Map<string, { value: Dict; path: string }>();
  for (const [p, b] of files) {
    if (!p.startsWith(".tos/controls/")) continue;
    assert(/^\.tos\/controls\/[a-zA-Z0-9_-]+\.json$/.test(p), "Unexpected control carrier: " + p);
    for (const raw of array(strictJson(b, p), p)) {
      const value = obj(raw, "instance");
      const id = str(obj(value.contract, "header").contract_id, "contract ID");
      assert(!controls.has(id), "Duplicate contract instance: " + id);
      controls.set(id, { value, path: p });
    }
  }
  for (const row of dispositions) {
    const id = str(row.contract_id, "disposition ID"), r = templates.get(id);
    assert(r && !ids.has(id), "Unknown or duplicate disposition: " + id); ids.add(id);
    assert(text(row.trigger) && text(row.obligation) && text(row.review_trigger), "Incomplete applicability reasoning: " + id);
    assert(row.template === r.templatePath && row.source_pin === sourcePin, "Template path or source mismatch: " + id);
    const templateBytes = pinned(tos, sourcePin, r.templatePath);
    assert(row.template_sha256 === sha(templateBytes), "Template digest mismatch: " + id);
    const template = obj(yaml(decode(templateBytes)), id + " template");
    const tHeader = obj(template.contract, "template header");
    assert(tHeader.contract_id === id, "Template identity mismatch: " + id);
    if (r.requirement === "core") assert(row.disposition === "required", "Core contract cannot be deferred: " + id);
    if (row.disposition === "conditional" || row.disposition === "not_applicable") {
      assert(row.instance_path === null && !controls.has(id) && text(row.hold), "Deferred control requires explicit hold: " + id);
      if (row.disposition === "not_applicable") {
        assert(row.authority === owner && text(row.reason), "N/A requires owner and reason: " + id);
        notApplicable.push(id);
      } else conditional.push(id);
      continue;
    }
    assert(row.disposition === "required", "Unknown disposition: " + id);
    const entry = controls.get(id);
    assert(entry && entry.path === row.instance_path, "Required instance absent or wrong carrier: " + id);
    const v = entry.value;
    assert(keys(v, sections), "Invalid instance envelope: " + id);
    for (const s of sections) obj(v[s], id + "." + s);
    const h = obj(v.contract, "instance header");
    assert(allowedKeys(h, ["contract_id","contract_type","title","version","status","applicability","owner_function","approver","source_of_truth","applies_to","effective_date","template_sha256","admission_status"], ["review_due","supersedes","template_ref"]),
      "Unknown or missing instance header field: " + id);
    if (Object.hasOwn(h,"review_due")) str(h.review_due,"review due");
    if (Object.hasOwn(h,"supersedes")) assert(Array.isArray(h.supersedes) && h.supersedes.every(text),"Invalid supersedes");
    if (Object.hasOwn(h,"template_ref")) str(h.template_ref,"template reference");
    for (const k of ["contract_id","contract_type","title","version","status","applicability","owner_function","approver","source_of_truth"]) str(h[k], id + "." + k);
    assert(h.contract_type === tHeader.contract_type && h.owner_function === r.defaultOwnerFunction && h.approver === owner && h.source_of_truth === entry.path &&
      typeof h.version === "string" && /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(h.version) && h.applicability === "required" && h.status === "draft" && h.effective_date === null && h.template_sha256 === row.template_sha256 &&
      h.admission_status === "pending_native_admission_and_owner_approval" && JSON.stringify(h.applies_to) === JSON.stringify([projectId]),
      "Premature activation or instance identity mismatch: " + id);
    const d = obj(v.definition, "definition");
    assert(allowedKeys(d, ["purpose","trigger","scope"], ["out_of_scope","terms"]), "Unknown or missing definition field: " + id);
    str(d.purpose, "purpose"); str(d.trigger, "trigger"); str(d.scope, "scope");
    if (Object.hasOwn(d,"out_of_scope")) stringList(d.out_of_scope,"out of scope");
    if (Object.hasOwn(d,"terms")) assert(Object.entries(obj(d.terms,"terms")).every(([k,v]) => text(k) && text(v)),"Invalid term definition");
    const body = obj(v.contract_body, "body"), bodyTemplate = obj(template.contract_body, "template body");
    assert(keys(body, Object.keys(bodyTemplate)) && Object.values(body).every(x => text(x) && !/^\s*</.test(x)), "Incomplete body or placeholder: " + id);
    for (const [section, fields] of Object.entries({
      obligations: ["inputs","outputs","preconditions","invariants","postconditions","permissions","prohibitions","failure_behavior"],
      assurance: ["acceptance_criteria","validation","negative_controls","required_evidence"],
    })) {
      const part = obj(v[section], section);
      assert(keys(part, fields), "Unknown or missing " + section + " field: " + id);
      for (const field of fields) stringList(part[field], id + "." + field);
    }
    assert(keys(obj(v.change_and_exit,"change"), ["change_control","compatibility","deprecation","retirement"]), "Unknown or missing change field: " + id);
    for (const field of ["change_control","compatibility","deprecation","retirement"]) str(obj(v.change_and_exit,"change")[field], id + "." + field);
    required.push(id);
  }
  assert(required.length === controls.size && required.length > 0 && required.length === applicability.required &&
    conditional.length === applicability.conditional && notApplicable.length === applicability.not_applicable, "Control coverage or declared totals mismatch");
  const packetSha256 = digest(files);
  assert(digest(snapshot(root)) === packetSha256, "Packet changed while validating");
  return { projectRoot: root, projectId, repository, owner, company, phase, sourcePin, packetSha256, moduleDispositions: Object.fromEntries(modules), required: required.sort(), conditional: conditional.sort(), notApplicable: notApplicable.sort() };
}

function privateDir(p: string): void {
  const s = lstatSync(p);
  assert(s.isDirectory() && s.uid === process.getuid?.() && (s.mode & 0o077) === 0 && realpathSync(p) === p, "Trust directory must be owner-private");
}
export async function validateAdmissionPacket(projectPath: string, tosPath: string): Promise<AdmissionPacket> {
  const packet = inspectProjectControls(projectPath, tosPath);
  const state = await validateProject(packet.projectRoot);
  const intake = await evaluateIntakeFile(".tos/intake-answers.json", packet.projectRoot);
  const boot = await loadBootPacket(packet.projectRoot);
  assert(state.valid && intake.validation.valid && intake.authorization.ready && boot.valid && boot.ready && boot.record && !boot.activeRuntimeModuleIds.length, "Project, intake or boot not ready for scoped pre-engine admission");
  assert(intake.normalizedAnswers.owner === packet.owner && intake.normalizedAnswers.company === packet.company &&
    intake.normalizedAnswers.needs_autonomous_agents === "no", "Intake identity or autonomous scope conflicts with pre-engine admission");
  assert(Object.values(boot.record.agent_roles).every(role => role === "human_assisted"),
    "Pre-engine boot roles must be human-assisted");
  const decisions = boot.record.module_decisions;
  assert(decisions.length === Object.keys(packet.moduleDispositions).length &&
    decisions.every(d => Object.hasOwn(packet.moduleDispositions,d.id) && packet.moduleDispositions[d.id] === d.decision),
    "Manifest module dispositions conflict with native boot");
  assert(intake.selectedModules.every(id => packet.moduleDispositions[id] === "required"),
    "Intake-selected module lacks required disposition");
  assert(intake.normalizedAnswers.needs_payments !== "yes" || packet.moduleDispositions.payments === "required",
    "Payment scope requires its own required module");
  assert(digest(snapshot(packet.projectRoot)) === packet.packetSha256, "Packet changed during native validation");
  return packet;
}
// This read-only evaluator assumes an owner-maintained trust directory, not a security
// boundary against a process with the same OS identity. It never creates an approval.
function verifyOwnerGrant(packet: AdmissionPacket, trustedRoot: string, now: Date) {
  // CLI does not accept a caller-provided trust directory. Operators provision it separately.
  privateDir(trustedRoot); privateDir(resolve(trustedRoot, ".."));
  const grant = obj(strictJson(readRegular(join(trustedRoot, packet.packetSha256 + ".json"), 16384, true), "owner grant"), "owner grant");
  const requiredKeys = ["projectRoot","projectId","repository","sourcePin","packetSha256","phase","scope","owner","ownerDecision","author","reviewer","reviewResult","reviewPacketSha256","reviewEvidence","issuedAt","expiresAt"];
  assert(keys(grant, requiredKeys), "Invalid approval record shape");
  for (const k of ["projectRoot","projectId","repository","sourcePin","packetSha256","phase","owner"] as const) assert(grant[k] === packet[k], "Approval is not bound to packet: " + k);
  assert(grant.scope === scope && grant.ownerDecision === "approved" && grant.reviewResult === "PASS" &&
    grant.reviewPacketSha256 === packet.packetSha256, "Grant or review is not affirmative and exact");
  const author = str(grant.author, "author"), reviewer = str(grant.reviewer, "reviewer");
  assert(new Set([author.trim().toLowerCase(), reviewer.trim().toLowerCase(), packet.owner.trim().toLowerCase()]).size === 3, "Author, reviewer and owner must be distinct");
  str(grant.reviewEvidence, "review evidence");
  const issued = utcTimestamp(grant.issuedAt, "issuedAt"), expires = utcTimestamp(grant.expiresAt, "expiresAt");
  assert(Number.isFinite(issued) && Number.isFinite(expires) && issued <= now.getTime() && now.getTime() < expires, "Grant is expired, future or invalid");
  assert(digest(snapshot(packet.projectRoot)) === packet.packetSha256, "Packet changed after validation");
  return { evidence: grant.reviewEvidence, expiresAt: grant.expiresAt };
}

function utcTimestamp(value: unknown, field: string): number {
  const s = str(value, field);
  assert(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s), "Grant timestamp must be UTC: " + field);
  const ms = Date.parse(s);
  assert(Number.isFinite(ms) && new Date(ms).toISOString() === (s.includes(".") ? s : s.replace("Z", ".000Z")), "Invalid calendar timestamp: " + field);
  return ms;
}

// Diagnostic only: even a matching external grant for an exact structurally valid
// draft is not admission. Caller-supplied paths/clock are never used by the gate.
export function inspectDraftGrant(projectPath: string, tosPath: string, trustedRoot: string, now: Date) {
  const packet = inspectProjectControls(projectPath, tosPath);
  return { status: "DRAFT_GRANT_MATCHES", packet, ...verifyOwnerGrant(packet, trustedRoot, now),
    phaseRelease: false, runtimeGrant: false, promotion: false };
}

export async function admitProjectControls(projectPath: string, tosPath: string) {
  const packet = await validateAdmissionPacket(projectPath, tosPath);
  const grant = verifyOwnerGrant(packet, join(userInfo().homedir, ".tos-execution", "project-admission"), new Date());
  return { status: "ADMITTED_FOR_REVIEWED_SCOPE", scope, packet, ...grant,
    phaseRelease: false, runtimeGrant: false, promotion: false };
}
