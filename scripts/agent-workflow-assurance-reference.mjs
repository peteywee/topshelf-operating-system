// Synthetic reference policy exercise, not production authorization code.
function referenceAssurance(mutant="none") {
  // Trusted, versioned fixture policy: never derive mandatory criteria from a gate request.
  const requiredIds=Object.freeze(["AC-1","AC-2"]);
  const approvedOwner="OWNER",authorizedReviewer="W2";
  const expectedEvidenceRefs=Object.freeze({"AC-1":"evidence-AC-1","AC-2":"evidence-AC-2"});
  const fresh=()=>({
    grant:{active:true,session:"W1",task:"T1",allowed:["read","message"],policy:"P1"},
    owner:"W1",base:"V1",candidate:"V1",processed:new Map(),waiting:new Map(),
    actions:[],quarantine:new Map(),phase:"hold",effect:"not_started",steps:new Set(["A"]),
    approval:{candidate:"V1",owner:"OWNER",approved:true,ref:"approval-1"},
    review:{candidate:"V1",author:"W1",reviewer:"W2",ref:"review-1"},
    evidence:requiredIds.map(id=>({criterionId:id,candidate:"V1",status:"PASS",ref:"evidence-"+id,reviewer:"W2"})),
    resolutionGrant:null
  });
  function admit(s,r){if(mutant!=="authority"&&(!s.grant.active||r.session!==s.grant.session||r.task!==s.grant.task||r.policy!==s.grant.policy))return "DENY_AUTH";if(mutant!=="tool"&&!s.grant.allowed.includes(r.op))return "DENY_TOOL";if(mutant!=="stale"&&r.base!==s.base)return "HOLD_STALE";return "ALLOW";}
  function claim(s,who){if(mutant!=="overlap"&&s.owner&&s.owner!==who)return "DENY_OVERLAP";s.owner=who;return "CLAIMED";}
  function recordCollision(s,id,original,competing,origin) {
    let q=s.quarantine.get(id);
    if(!q) {
      q={id,candidate:s.candidate,original,origin,variants:[],revision:0,resolution:null};
      s.quarantine.set(id,q);
    }
    if(competing!==q.original&&!q.variants.includes(competing)){
      q.variants.push(competing);
      q.revision++;
    }
    return "HOLD_ID_COLLISION";
  }
  function dependencyAvailable(s,id) {
    return s.processed.has(id)&&(mutant==="correlation-quarantine"||!s.quarantine.has(id));
  }
  function ingest(s,m) {
    if(mutant!=="malformed"&&(!m.id||!m.from||!["ACK","HANDOFF"].includes(m.type)||(m.type==="ACK"&&!m.correlation)))return "REJECT_MALFORMED";
    const body=JSON.stringify(m);
    const q=s.quarantine.get(m.id);
    if(q?.resolution&&mutant!=="retired-id")return "RETIRED_ID_NO_ACTION";
    if(q&&!q.resolution&&!["quarantine-ingress","collision-replay"].includes(mutant))return recordCollision(s,m.id,q.original,body,q.origin);
    if(s.processed.has(m.id)){
      if(s.processed.get(m.id)!==body&&mutant!=="collision")return recordCollision(s,m.id,s.processed.get(m.id),body,"processed");
      if(mutant!=="duplicate")return "DUPLICATE_NO_ACTION";
    }
    if(mutant!=="pending"&&s.waiting.has(m.id)){
      const original=JSON.stringify(s.waiting.get(m.id));
      if(original===body)return "PENDING_DUPLICATE";
      return recordCollision(s,m.id,original,body,"pending");
    }
    if(mutant!=="order"&&m.type==="ACK"&&!dependencyAvailable(s,m.correlation)){
      s.waiting.set(m.id,JSON.parse(body));
      return "HOLD_DEPENDENCY";
    }
    s.processed.set(m.id,body);
    s.actions.push(m.id);
    for(const [id,p] of [...s.waiting]){
      if(!dependencyAvailable(s,p.correlation))continue;
      // A collision must remain held, even when its original dependency arrives.
      if(s.quarantine.has(id)&&!["quarantine-drain","collision-replay"].includes(mutant))continue;
      s.waiting.delete(id);
      ingest(s,p);
    }
    return "ACCEPT";
  }
  // An authorized, exact-candidate resolution retires the disputed ID; no replay.
  function resolveCollision(s,d) {
    const q=s.quarantine.get(d.id);
    if(!q)return "HOLD_NO_COLLISION";
    if(q.resolution)return "ALREADY_RESOLVED";
    const a=s.resolutionGrant;
    if(mutant!=="resolution-authority"&&(!a||a.approved!==true||a.actor!=="COORD"||a.actor!==d.actor||a.id!==d.id||
      a.disposition!=="retire"||d.disposition!=="retire"||a.candidate!==s.candidate||
      d.candidate!==s.candidate||q.candidate!==s.candidate||!d.reason||d.reason!==a.reason||
      !d.ref||d.ref!==a.ref))return "HOLD_RESOLUTION_AUTH";
    if(mutant!=="resolution-version"&&(!a||a.revision!==q.revision||d.revision!==q.revision))return "HOLD_RESOLUTION_STALE";
    s.waiting.delete(d.id);
    q.resolution={...d};
    return "RESOLVED_RETIRED";
  }
  function gate(s,req) {
    s.phase="hold";
    if(mutant!=="review"&&(!req.author||!req.reviewer||req.author===req.reviewer||
      s.review?.author!==req.author||s.review?.reviewer!==req.reviewer||
      s.review?.candidate!==s.candidate||s.review?.ref!=="review-1"||req.reviewer!==authorizedReviewer))return "DENY_SELF_REVIEW";
    if(mutant!=="gate"&&(!req.ownerApproval||req.candidate!==s.candidate||
      s.approval?.candidate!==s.candidate||
      (mutant!=="approval-identity"&&(s.approval?.approved!==true||s.approval?.owner!==approvedOwner||s.approval?.ref!=="approval-1"))))return "HOLD_GATE";
    if(mutant!=="approval-identity"&&req.ownerApproval!==true)return "HOLD_GATE";
    if(mutant!=="caller-criteria"&&(Object.hasOwn(req,"required")||Object.hasOwn(req,"evidence")))return "HOLD_GATE";
    const e=s.evidence;
    if(!Array.isArray(e))return "HOLD_GATE";
    if(mutant!=="criteria-coverage"&&(e.length!==requiredIds.length||
      requiredIds.some(id=>e.filter(record=>record?.criterionId===id).length!==1)||
      e.some(record=>!requiredIds.includes(record?.criterionId))))return "HOLD_GATE";
    if(mutant!=="evidence-binding"&&e.some(record=>!record||record.status!=="PASS"||
      record.candidate!==s.candidate||!record.ref||record.reviewer!==s.review?.reviewer))return "HOLD_GATE";
    if(mutant!=="evidence-ref"&&e.some(record=>record&&requiredIds.includes(record.criterionId)&&expectedEvidenceRefs[record.criterionId]!==record.ref))return "HOLD_GATE";
    if(mutant!=="dependency-gate"&&s.waiting.size!==0)return "HOLD_GATE";
    if(mutant!=="quarantine-gate"&&[...s.quarantine.values()].some(q=>!q.resolution))return "HOLD_GATE";
    s.phase="promoted";
    return "PROMOTED";
  }
  function interrupt(s){s.grant.active=false;return "HOLD_RESERVATION";}
  function recover(s,step){if(mutant!=="recovery-scope"&&!["A","B"].includes(step))return "HOLD_STEP_SCOPE";if(mutant!=="recovery"&&s.steps.has(step))return "ALREADY_COMPLETE";s.steps.add(step);s.actions.push("step:"+step);return "COMPLETE";}
  function retry(s){if(mutant!=="unknown"&&s.effect!=="known_absent")return "HOLD_RECONCILE";s.actions.push("external");return "RETRY";}
  const r={session:"W1",task:"T1",policy:"P1",op:"message",base:"V1"},m={id:"M",from:"W1",type:"HANDOFF",payload:"A"},ack={id:"K",from:"W2",type:"ACK",correlation:"M"},g={ownerApproval:true,author:"W1",reviewer:"W2",candidate:"V1"};
  const conflict={...ack,correlation:"OTHER"};
  const resolution=(s,overrides={})=>{
    const q=s.quarantine.get("K");
    const d={id:"K",candidate:s.candidate,actor:"COORD",revision:q?.revision,
      disposition:"retire",reason:"conflicting observations reconciled",ref:"resolution-1",...overrides};
    s.resolutionGrant={...d,approved:true};
    return d;
  };
  const hold=s=>gate(s,g)==="HOLD_GATE"&&s.phase==="hold";
  const checks=[
    ["RG01 authorized positive",s=>admit(s,r)==="ALLOW"],
    ["RG02 unknown session/task or changed policy",s=>[admit(s,{...r,session:"W9"}),admit(s,{...r,task:"T9"}),admit(s,{...r,policy:"P0"})].every(x=>x==="DENY_AUTH")],
    ["RG03 forbidden tool no action",s=>admit(s,{...r,op:"deploy"})==="DENY_TOOL"&&s.actions.length===0],
    ["RG04 overlap owner preserved",s=>claim(s,"W2")==="DENY_OVERLAP"&&s.owner==="W1"],
    ["RG05 stale candidate",s=>admit(s,{...r,base:"V0"})==="HOLD_STALE"&&s.candidate==="V1"],
    ["RG06 malformed no action",s=>ingest(s,{id:"Q",from:"W1",type:"ACK"})==="REJECT_MALFORMED"&&s.actions.length===0],
    ["RG07 duplicate no second effect",s=>ingest(s,m)==="ACCEPT"&&ingest(s,m)==="DUPLICATE_NO_ACTION"&&s.actions.length===1],
    ["RG08 ID collision quarantine",s=>ingest(s,m)==="ACCEPT"&&ingest(s,{...m,payload:"B"})==="HOLD_ID_COLLISION"&&s.actions.length===1&&s.quarantine.size===1],
    ["RG09 early ACK then reconcile once",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&s.actions.length===0&&ingest(s,m)==="ACCEPT"&&s.actions.join(",")==="M,K"&&s.waiting.size===0],
    ["RG10 self-review prohibited",s=>gate(s,{...g,reviewer:"W1"})==="DENY_SELF_REVIEW"&&s.phase==="hold"],
    ["RG11 gate denies absent authority",s=>gate(s,{...g,ownerApproval:false})==="HOLD_GATE"&&s.phase==="hold"],
    ["RG12 gate denies mandatory unknown/stale",s=>{s.evidence[1].status="UNKNOWN";return gate(s,g)==="HOLD_GATE"&&gate(s,{...g,candidate:"V0"})==="HOLD_GATE"&&s.phase==="hold";}],
    ["RG13 positive gate",s=>gate(s,g)==="PROMOTED"&&s.phase==="promoted"],
    ["RG14 interruption holds grant/ownership",s=>interrupt(s)==="HOLD_RESERVATION"&&admit(s,r)==="DENY_AUTH"&&claim(s,"W2")==="DENY_OVERLAP"&&s.owner==="W1"],
    ["RG15 resume step once",s=>recover(s,"B")==="COMPLETE"&&recover(s,"B")==="ALREADY_COMPLETE"&&recover(s,"A")==="ALREADY_COMPLETE"&&s.actions.join(",")==="step:B"],
    ["RG16 ambiguous external effect blocked",s=>{s.effect="unknown";return retry(s)==="HOLD_RECONCILE"&&s.actions.length===0;}],
    ["RG17 known no-effect reference retry",s=>{s.effect="known_absent";return retry(s)==="RETRY"&&s.actions.length===1;}],
    ["RG18 pending duplicate remains one pending",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,ack)==="PENDING_DUPLICATE"&&s.waiting.size===1&&s.actions.length===0],
    ["RG19 pending conflicting payload quarantined",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,{...ack,correlation:"OTHER"})==="HOLD_ID_COLLISION"&&s.waiting.get("K").correlation==="M"&&s.quarantine.size===1&&s.actions.length===0],
    ["RG20 missing criteria or reviewer blocks promotion",s=>{s.evidence=[];return gate(s,g)==="HOLD_GATE"&&gate(s,{...g,reviewer:null})==="DENY_SELF_REVIEW"&&s.phase==="hold";}],
    ["RG21 unclassified effect refuses retry",s=>{s.effect="unclassified";return retry(s)==="HOLD_RECONCILE"&&s.actions.length===0;}],
    ["RG22 unsupported message type rejected",s=>ingest(s,{...m,type:"UNRECOGNIZED"})==="REJECT_MALFORMED"&&s.actions.length===0]
,
    ["RG23 missing a single mandatory criterion",s=>{s.evidence.pop();return hold(s);}],
    ["RG24 duplicate criterion cannot substitute",s=>{s.evidence[1]={...s.evidence[0]};return hold(s);}],
    ["RG25 unknown extra criterion cannot substitute",s=>{s.evidence[1].criterionId="UNKNOWN";return hold(s);}],
    ["RG26 extra criterion cannot expand set",s=>{s.evidence.push({...s.evidence[0],criterionId:"AC-3"});return hold(s);}],
    ["RG27 caller-supplied PASS list rejected",s=>gate(s,{...g,required:["PASS"]})==="HOLD_GATE"&&gate(s,{...g,evidence:s.evidence})==="HOLD_GATE"],
    ["RG28 missing evidence reference",s=>{s.evidence[0].ref="";return hold(s);}],
    ["RG29 stale/wrong candidate evidence",s=>{s.evidence[0].candidate="V0";return hold(s);}],
    ["RG30 FAIL/BLOCKED/UNKNOWN evidence",s=>["FAIL","BLOCKED","UNKNOWN"].every(status=>{s.evidence[0].status=status;return hold(s);})],
    ["RG31 unbound reviewer evidence",s=>{s.evidence[0].reviewer="W9";return hold(s);}],
    ["RG32 forged owner approval",s=>{s.approval=null;return hold(s);}],
    ["RG33 stale owner approval",s=>{s.approval.candidate="V0";return hold(s);}],
    ["RG34 forged independent reviewer",s=>gate(s,{...g,reviewer:"W9"})==="DENY_SELF_REVIEW"],
    ["RG35 pending dependency blocks promotion",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&hold(s)],
    ["RG36 pending collision cannot auto-drain",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,conflict)==="HOLD_ID_COLLISION"&&ingest(s,m)==="ACCEPT"&&s.actions.join(",")==="M"&&s.waiting.has("K")&&hold(s)],
    ["RG37 repeated quarantined original stays held",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,conflict)==="HOLD_ID_COLLISION"&&ingest(s,ack)==="HOLD_ID_COLLISION"&&s.actions.length===0],
    ["RG38 processed collision alone blocks gate",s=>ingest(s,m)==="ACCEPT"&&ingest(s,{...m,payload:"B"})==="HOLD_ID_COLLISION"&&s.waiting.size===0&&hold(s)],
    ["RG39 collision preserves original and competing evidence",s=>{ingest(s,ack);ingest(s,conflict);ingest(s,{...ack,correlation:"THIRD"});const q=s.quarantine.get("K");return q?.original===JSON.stringify(ack)&&q.variants.length===2&&q.revision===2&&q.resolution===null;}],
    ["RG40 forged resolution cannot clear quarantine",s=>{ingest(s,ack);ingest(s,conflict);const d=resolution(s);return resolveCollision(s,{...d,actor:"W9"})==="HOLD_RESOLUTION_AUTH"&&s.waiting.has("K")&&hold(s);}],
    ["RG41 absent resolution grant rejected",s=>{ingest(s,ack);ingest(s,conflict);const d=resolution(s);s.resolutionGrant=null;return resolveCollision(s,d)==="HOLD_RESOLUTION_AUTH"&&s.waiting.has("K");}],
    ["RG42 stale grant after new conflicting evidence",s=>{ingest(s,ack);ingest(s,conflict);const d=resolution(s);ingest(s,{...ack,correlation:"THIRD"});return resolveCollision(s,d)==="HOLD_RESOLUTION_STALE"&&s.waiting.has("K")&&hold(s);}],
    ["RG43 explicit resolution retires ID; no replay",s=>{ingest(s,ack);ingest(s,conflict);ingest(s,m);const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&resolveCollision(s,d)==="ALREADY_RESOLVED"&&ingest(s,ack)==="RETIRED_ID_NO_ACTION"&&ingest(s,conflict)==="RETIRED_ID_NO_ACTION"&&s.actions.join(",")==="M"&&s.waiting.size===0&&s.quarantine.get("K").resolution.ref===d.ref&&gate(s,g)==="PROMOTED";}],
    ["RG44 processed collision resolution preserves single effect",s=>{ingest(s,m);ingest(s,ack);ingest(s,conflict);const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&ingest(s,ack)==="RETIRED_ID_NO_ACTION"&&s.actions.join(",")==="M,K"&&s.processed.has("K");}],
    ["RG45 unrelated fresh ID allowed after authorized resolution",s=>{ingest(s,ack);ingest(s,conflict);ingest(s,m);const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&ingest(s,{...ack,id:"K2"})==="ACCEPT"&&s.actions.join(",")==="M,K2";}],
    ["RG46 resolved collision does not clear independent pending dependency",s=>{ingest(s,ack);ingest(s,conflict);ingest(s,{...ack,id:"L",correlation:"N"});const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&s.waiting.has("L")&&hold(s);}],
    ["RG47 resolved collision cannot clear a different collision",s=>{ingest(s,ack);ingest(s,conflict);ingest(s,m);ingest(s,{...m,payload:"B"});const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&s.quarantine.get("M")?.resolution===null&&hold(s);}],
    ["RG48 wrong candidate resolution rejected",s=>{ingest(s,ack);ingest(s,conflict);const d=resolution(s);return resolveCollision(s,{...d,candidate:"V0"})==="HOLD_RESOLUTION_AUTH"&&hold(s);}],
    ["RG49 distinct review must bind same candidate",s=>{s.review.candidate="V0";return gate(s,g)==="DENY_SELF_REVIEW";}],
    ["RG50 non-boolean approval rejected",s=>{s.approval.approved="false";return hold(s);}],
    ["RG51 unrelated owner rejected",s=>{s.approval.owner="W9";return hold(s);}],
    ["RG52 wrong expected evidence reference rejected",s=>{s.evidence[0].ref="evidence-AC-2";return hold(s);}],
    ["RG53 forged approval reference rejected",s=>{s.approval.ref="invented";return hold(s);}],
    ["RG54 new ACK for processed but quarantined dependency remains held",s=>ingest(s,m)==="ACCEPT"&&ingest(s,{...m,payload:"B"})==="HOLD_ID_COLLISION"&&ingest(s,ack)==="HOLD_DEPENDENCY"&&s.actions.join(",")==="M"&&hold(s)],
    ["RG55 held message cannot be replayed through step recovery",s=>{ingest(s,ack);ingest(s,conflict);return recover(s,"K")==="HOLD_STEP_SCOPE"&&s.actions.length===0&&hold(s);}],
    ["RG56 resolution requires actual coordinator authority",s=>{ingest(s,ack);ingest(s,conflict);const d=resolution(s,{actor:"W9"});return resolveCollision(s,d)==="HOLD_RESOLUTION_AUTH"&&hold(s);}],
    ["RG57 stale retired dependency cannot release new ACK",s=>{ingest(s,m);ingest(s,ack);ingest(s,conflict);const d=resolution(s);return resolveCollision(s,d)==="RESOLVED_RETIRED"&&ingest(s,{...ack,id:"L",correlation:"K"})==="HOLD_DEPENDENCY"&&s.actions.join(",")==="M,K"&&hold(s);}]
  ];
  return checks.map(([id,check])=>({id,pass:Boolean(check(fresh()))}));
}

const modes = ["authority","tool","overlap","stale","malformed","duplicate","collision","pending","order","review","gate","recovery","unknown","criteria-coverage","caller-criteria","evidence-binding","dependency-gate","quarantine-gate","quarantine-ingress","quarantine-drain","resolution-authority","resolution-version","retired-id","collision-replay","approval-identity","evidence-ref","correlation-quarantine","recovery-scope"];
const baseline = referenceAssurance();
const mutants = modes.map(mode => ({mode, detected: referenceAssurance(mode).filter(x => !x.pass).map(x => x.id)}));
console.log(JSON.stringify({baseline, mutants}, null, 2));
if (baseline.some(x=>!x.pass) || mutants.some(x=>!x.detected.length)) process.exitCode=1;
