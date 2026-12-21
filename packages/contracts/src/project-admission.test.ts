import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse as yaml } from "yaml";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as kernel from "@topshelf-os/kernel";
import * as intake from "@topshelf-os/kernel/intake";
import * as boot from "@topshelf-os/kernel/boot";
import { parseContractRegister } from "./index.js";
import * as admissionSurface from "./project-admission.js";
import { inspectProjectControls, inspectDraftGrant, admitProjectControls, validateAdmissionPacket } from "./project-admission.js";
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {encoding:"utf8"}).trim();
const pin = execFileSync("git", ["rev-parse", "HEAD"], {cwd:root, encoding:"utf8"}).trim();
const dir = mkdtempSync(join(tmpdir(),"tos-admission-"));
const base = join(dir,"packet");
const carrier = ".tos/controls/fixture.json";
const setJson = (r: string,p: string,v: unknown) => writeFileSync(join(r,p),JSON.stringify(v));
const getJson = (r: string,p: string) => JSON.parse(readFileSync(join(r,p),"utf8"));
const hash = (v: Buffer) => createHash("sha256").update(v).digest("hex");
const now = new Date("2026-12-21T12:00:00Z");
let valid: ReturnType<typeof inspectProjectControls>;
const cases = new Map<string,string>();
function copy(name: string): string { const dest = join(dir,name); cpSync(base,dest,{recursive:true}); cases.set(name,dest); return dest; }
function mutate(name:string,p:string,edit:(v:any)=>void) {const r=copy(name);const v=getJson(r,p);edit(v);setJson(r,p,v);return r;}
beforeAll(() => {
  mkdirSync(join(base,".tos/controls"),{recursive:true});
  for(const p of ["registers/contract-register.csv","standards/intake/questions.json","standards/intake/module-rules.json","standards/intake/tailoring.json","schemas/decision.schema.json"]){
    mkdirSync(resolve(base,p,".."),{recursive:true}); cpSync(join(root,p),join(base,p));
  }
  const project = {id:"sample",name:"Fixture project",company:"Fixture company",repository:"example/sample",owner:"Fixture Owner",lifecycle:"discovery",status:"hold_pending_native_admission",phase:"prep"};
  writeFileSync(join(base,".tos/project.yaml"),JSON.stringify({project}));
  setJson(base,".tos/project-manifest.json",{admission_contract_version:2,project,tos:{source_pin:pin},lifecycle:{phase:"prep",native_admission:"pending",phase_release:"hold",runtime_grant:"hold",promotion:"hold"},modules:[{id:"agent-workflow",status:"required"},{id:"payments",status:"conditional"}]});
  setJson(base,".tos/source-pin.json",{commit:pin,governance_repo:project.repository});
  const records:any[]=[]; const instances:any[]=[];
  for(const row of parseContractRegister(readFileSync(join(base,"registers/contract-register.csv"),"utf8"))){
    const t=readFileSync(join(root,row.templatePath));
    const template=yaml(t.toString()); const required=row.requirement==="core";
    records.push({contract_id:row.contractId,disposition:required?"required":"conditional",template:row.templatePath,
      template_sha256:hash(t),source_pin:pin,trigger:"Synthetic scoped trigger",obligation:"Fixture",review_trigger:"Scope change",instance_path:required?carrier:null,
      ...(!required?{hold:"Not activated; reassess trigger"}:{})});
    if(required) instances.push({contract:{contract_id:row.contractId,contract_type:template.contract.contract_type,title:"Fixture",version:"0.1.0",status:"draft",
      applicability:"required",owner_function:row.defaultOwnerFunction,approver:project.owner,source_of_truth:carrier,applies_to:[project.id],effective_date:null,
      template_sha256:hash(t),admission_status:"pending_native_admission_and_owner_approval"},
      definition:{purpose:"Scoped example",trigger:"Fixture",scope:"Fixture"},
      obligations:Object.fromEntries(["inputs","outputs","preconditions","invariants","postconditions","permissions","prohibitions","failure_behavior"].map(k=>[k,["Fixture"]])),
      assurance:Object.fromEntries(["acceptance_criteria","validation","negative_controls","required_evidence"].map(k=>[k,["Fixture"]])),
      change_and_exit:Object.fromEntries(["change_control","compatibility","deprecation","retirement"].map(k=>[k,"Fixture"])),
      contract_body:Object.fromEntries(Object.keys(template.contract_body).map(k=>[k,"Synthetic value"]))});
  }
  setJson(base,".tos/applicability.json",{source_pin:pin,records,required:instances.length,conditional:records.length-instances.length,not_applicable:0});
  setJson(base,carrier,instances);
  valid=inspectProjectControls(base,root);
}, 15000);
afterAll(()=>rmSync(dir,{recursive:true,force:true}));
describe("native project-control admission",()=>{
  it("validates a full exact draft without making it active",()=>{
    expect(valid.required.length+valid.conditional.length).toBe(105);
    expect(valid.packetSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(valid.required).toContain("TOS-CTR-004");
  });
  for(const [name,p,edit] of [
    ["missing required instance",carrier,(v:any[])=>v.pop()],
    ["duplicate instance",carrier,(v:any[])=>v.push(v[0])],
    ["premature activation",carrier,(v:any[])=>v[0].contract.status="active"],
    ["placeholder definition",carrier,(v:any[])=>v[0].definition.scope="<scope>"],
    ["placeholder assurance",carrier,(v:any[])=>v[0].assurance.acceptance_criteria=["Confirm <criterion>"]],
    ["placeholder conditional reason",".tos/applicability.json",(v:any)=>v.records.find((r:any)=>r.disposition==="conditional").hold="<hold>"],
    ["empty body",carrier,(v:any[])=>delete v[0].contract_body[Object.keys(v[0].contract_body)[0]!]],
    ["wrong template digest",".tos/applicability.json",(v:any)=>v.records[0].template_sha256="0".repeat(64)],
    ["missing disposition",".tos/applicability.json",(v:any)=>v.records.pop()],
    ["core deferred",".tos/applicability.json",(v:any)=>v.records[0].disposition="conditional"],
    ["unbound identity",".tos/project-manifest.json",(v:any)=>v.project.id="wrong"],
    ["invalid N/A",".tos/applicability.json",(v:any)=>v.records.find((r:any)=>r.disposition==="conditional").disposition="not_applicable"],
    ["legacy manifest envelope",".tos/project-manifest.json",(v:any)=>delete v.admission_contract_version],
    ["contradictory native admission",".tos/project-manifest.json",(v:any)=>v.lifecycle.native_admission="admitted"],
    ["contradictory phase release",".tos/project-manifest.json",(v:any)=>v.lifecycle.phase_release="released"],
    ["contradictory historical phase one release",".tos/project-manifest.json",(v:any)=>v.lifecycle.phase_1="released"],
    ["contradictory runtime grant",".tos/project-manifest.json",(v:any)=>v.lifecycle.runtime_grant="granted"],
    ["contradictory promotion",".tos/project-manifest.json",(v:any)=>v.lifecycle.promotion="approved"],
    ["project status conflict",".tos/project-manifest.json",(v:any)=>v.project.status="active"],
    ["phase conflict",".tos/project-manifest.json",(v:any)=>v.lifecycle.phase="production"],
    ["missing module dispositions",".tos/project-manifest.json",(v:any)=>v.modules=[]],
    ["active manifest module",".tos/project-manifest.json",(v:any)=>v.modules[0].status="active"],
    ["duplicate manifest module",".tos/project-manifest.json",(v:any)=>v.modules.push(v.modules[0])],
    ["unknown authority field",carrier,(v:any[])=>v[0].contract.runtimeGrant=true],
    ["ambiguous project binding",carrier,(v:any[])=>v[0].contract.applies_to.push("other-project")],
    ["unexpected assurance authority",carrier,(v:any[])=>v[0].assurance.phaseRelease=true],
  ] as const) it("rejects "+name,()=>expect(()=>inspectProjectControls(mutate(name,p,edit),root)).toThrow(),10000);
  it("rejects contradictory and escaped duplicate JSON keys in the packet",()=>{
    const r=copy("duplicate-json");
    const p=join(r,".tos/project-manifest.json");
    const original=readFileSync(p,"utf8");
    for(const replacement of ['"id":"wrong","id":"sample"','"\\u0069d":"wrong","id":"sample"']){
      writeFileSync(p,original.replace('"id":"sample"',replacement));
      expect(()=>inspectProjectControls(r,root)).toThrow(/Duplicate JSON member/);
    }
    writeFileSync(p,original);
    writeFileSync(join(r,"other.json"),'{"nested":[{"status":"pending","status":"approved"}]}');
    expect(()=>inspectProjectControls(r,root)).toThrow(/Duplicate JSON member/);
    writeFileSync(join(r,"other.json"),'{"nested":[{"status":"pending"},{"status":"approved"}],"text":"{, \\"status\\": true}"}');
    expect(inspectProjectControls(r,root).required).toEqual(valid.required);
  },10000);
  // Exercise the native reconciliation path with controlled native-provider results;
  // a separate actual native packet integration run is also required before release.
  it("reconciles manifest, validated boot and recomputed intake without granting release",async()=>{
    const state = vi.spyOn(kernel,"validateProject").mockResolvedValue({valid:true,issues:[]} as any);
    const intakeResult = {validation:{valid:true},authorization:{ready:true},normalizedAnswers:{owner:"Fixture Owner",company:"Fixture company",needs_autonomous_agents:"no",needs_payments:"no"},selectedModules:["agent-workflow"]};
    const intakeSpy=vi.spyOn(intake,"evaluateIntakeFile").mockResolvedValue(intakeResult as any);
    const bootResult={valid:true,ready:true,activeRuntimeModuleIds:[],record:{agent_roles:{planner:"human_assisted",worker:"human_assisted",verifier:"human_assisted",promoter:"human_assisted"},module_decisions:[{id:"agent-workflow",decision:"required"},{id:"payments",decision:"conditional"}]}};
    const bootSpy=vi.spyOn(boot,"loadBootPacket").mockResolvedValue(bootResult as any);
    try {
      expect(await validateAdmissionPacket(base,root)).toEqual(valid);
      for(const change of [
        {normalizedAnswers:{...intakeResult.normalizedAnswers,owner:"Other owner"}},
        {normalizedAnswers:{...intakeResult.normalizedAnswers,needs_autonomous_agents:"yes"}},
        {normalizedAnswers:{...intakeResult.normalizedAnswers,needs_payments:"yes"}},
        {selectedModules:["agent-workflow","payments"]},
        {validation:{valid:false}},
      ]){
        intakeSpy.mockResolvedValue({...intakeResult,...change} as any);
        await expect(validateAdmissionPacket(base,root)).rejects.toThrow();
      }
      intakeSpy.mockResolvedValue(intakeResult as any);
      bootSpy.mockResolvedValue({...bootResult,record:{...bootResult.record,module_decisions:[{id:"agent-workflow",decision:"required"}]}} as any);
      await expect(validateAdmissionPacket(base,root)).rejects.toThrow(/module dispositions/);
      bootSpy.mockResolvedValue({...bootResult,record:{...bootResult.record,module_decisions:[{id:"agent-workflow",decision:"required"},{id:"payments",decision:"required"}]}} as any);
      await expect(validateAdmissionPacket(base,root)).rejects.toThrow(/module dispositions/);
      bootSpy.mockResolvedValue({...bootResult,record:{...bootResult.record,agent_roles:{...bootResult.record.agent_roles,worker:"autonomous"}}} as any);
      await expect(validateAdmissionPacket(base,root)).rejects.toThrow(/human-assisted/);
    } finally {state.mockRestore();intakeSpy.mockRestore();bootSpy.mockRestore();}
  },15000);
  it("rejects symlink carrier",()=>{const r=copy("symlink");rmSync(join(r,carrier));symlinkSync(join(base,carrier),join(r,carrier));expect(()=>inspectProjectControls(r,root)).toThrow(/Symlink/);});
  it("rejects modified mirrored standard",()=>{const r=copy("mirror");writeFileSync(join(r,"standards/intake/questions.json"),"{}");expect(()=>inspectProjectControls(r,root)).toThrow(/mirror mismatch/);});
  it("checks owner-maintained grant, review separation, expiry, revocation and exact snapshot",()=>{
    const parent=join(dir,"trusted"); const trust=join(parent,"project-admission");mkdirSync(trust,{recursive:true,mode:0o700});chmodSync(parent,0o700);
    const path=join(trust,valid.packetSha256+".json");
    const grant={projectRoot:valid.projectRoot,projectId:valid.projectId,repository:valid.repository,owner:valid.owner,phase:valid.phase,
      sourcePin:valid.sourcePin,packetSha256:valid.packetSha256,scope:"project-controls-only",ownerDecision:"approved",
      author:"Fixture Author",reviewer:"Fixture Reviewer",reviewResult:"PASS",reviewPacketSha256:valid.packetSha256,reviewEvidence:"synthetic://review",
      issuedAt:"2026-12-21T11:00:00Z",expiresAt:"2026-12-21T13:00:00Z"};
    const write=(v:unknown)=>{writeFileSync(path,JSON.stringify(v),{mode:0o600});chmodSync(path,0o600);};
    expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow();
    write(grant); const receipt=inspectDraftGrant(base,root,trust,now);
    expect(receipt).toMatchObject({status:"DRAFT_GRANT_MATCHES",phaseRelease:false,runtimeGrant:false,promotion:false});
    expect(inspectDraftGrant(base,root,trust,now)).toEqual(receipt);
    for(const changed of [{reviewer:grant.author},{reviewer:grant.owner},{reviewPacketSha256:"0".repeat(64)},{reviewResult:"UNKNOWN"},{ownerDecision:"pending"},{phase:"other"},{scope:"production"},{expiresAt:"2026-12-21T11:30:00Z"},{issuedAt:"2026-12-22T00:00:00Z"},{repository:"wrong"},{issuedAt:"2026",expiresAt:"2027"},{issuedAt:"2026-02-30T11:00:00Z"},{issuedAt:"2026-12-21T11:00:00+00:00"}]){
      write({...grant,...changed});expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow();
    }
    writeFileSync(path,JSON.stringify(grant).replace('"ownerDecision":"approved"','"ownerDecision":"pending","ownerDecision":"approved"'));
    expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow(/Duplicate JSON member/);
    write(grant);chmodSync(path,0o644);expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow(/owner-private/);
    write(grant);writeFileSync(join(base,"extra.txt"),"altered");expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow();rmSync(join(base,"extra.txt"));
    rmSync(path);expect(()=>inspectDraftGrant(base,root,trust,now)).toThrow();
  },25000);
  it("does not export a caller-packet admission evaluator; native gate rejects an incomplete draft",async()=>{
    expect(Object.hasOwn(admissionSurface,"evaluateTrustedAdmission")).toBe(false);
    await expect(admitProjectControls(base,root)).rejects.toThrow();
  });
  it("aligns five specified roles with their specs while engine stays absent",()=>{
    const registry=yaml(readFileSync(join(root,"agents/registry.yaml"),"utf8"));
    expect(registry.engine_status).toBe("not_implemented");
    const specified=registry.agents.filter((a:any)=>a.status==="specified");
    expect(specified.map((a:any)=>a.id).sort()).toEqual(["contract-auditor","contract-steward","evidence-steward","release-promotion-steward","truth-steward"]);
    for(const a of specified){expect(a.execution).toBe("human_assisted");const spec=yaml(readFileSync(join(root,a.specification),"utf8"));expect(spec.agent.id).toBe(a.id);expect(readFileSync(join(root,a.skill),"utf8")).not.toBe("");}
    expect(registry.agents.filter((a:any)=>a.status==="planned").every((a:any)=>a.execution==="unavailable")).toBe(true);
  });
});
