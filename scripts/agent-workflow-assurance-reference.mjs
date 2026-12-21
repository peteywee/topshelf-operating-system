// Synthetic reference policy exercise, not production authorization code.
function referenceAssurance(mutant="none") {
  const fresh=()=>({grant:{active:true,session:"W1",task:"T1",allowed:["read","message"],policy:"P1"},owner:"W1",base:"V1",candidate:"V1",processed:new Map(),waiting:new Map(),actions:[],quarantine:[],phase:"hold",effect:"not_started",steps:new Set(["A"])});
  function admit(s,r){if(mutant!=="authority"&&(!s.grant.active||r.session!==s.grant.session||r.task!==s.grant.task||r.policy!==s.grant.policy))return "DENY_AUTH";if(mutant!=="tool"&&!s.grant.allowed.includes(r.op))return "DENY_TOOL";if(mutant!=="stale"&&r.base!==s.base)return "HOLD_STALE";return "ALLOW";}
  function claim(s,who){if(mutant!=="overlap"&&s.owner&&s.owner!==who)return "DENY_OVERLAP";s.owner=who;return "CLAIMED";}
  function ingest(s,m){if(mutant!=="malformed"&&(!m.id||!m.from||!["ACK","HANDOFF"].includes(m.type)||(m.type==="ACK"&&!m.correlation)))return "REJECT_MALFORMED";const body=JSON.stringify(m);if(s.processed.has(m.id)){if(s.processed.get(m.id)!==body&&mutant!=="collision"){s.quarantine.push(m.id);return "HOLD_ID_COLLISION";}if(mutant!=="duplicate")return "DUPLICATE_NO_ACTION";}if(mutant!=="pending"&&s.waiting.has(m.id)){if(JSON.stringify(s.waiting.get(m.id))===body)return "PENDING_DUPLICATE";s.quarantine.push(m.id);return "HOLD_ID_COLLISION";}if(mutant!=="order"&&m.type==="ACK"&&!s.processed.has(m.correlation)){s.waiting.set(m.id,m);return "HOLD_DEPENDENCY";}s.processed.set(m.id,body);s.actions.push(m.id);for(const [id,p] of [...s.waiting])if(s.processed.has(p.correlation)){s.waiting.delete(id);ingest(s,p);}return "ACCEPT";}
  function gate(s,req){if(mutant!=="review"&&(!req.author||!req.reviewer||req.author===req.reviewer))return "DENY_SELF_REVIEW";if(mutant!=="gate"&&(!req.ownerApproval||req.candidate!==s.candidate||(!Array.isArray(req.required)||req.required.length===0||req.required.some(x=>x!=="PASS"))))return "HOLD_GATE";s.phase="promoted";return "PROMOTED";}
  function interrupt(s){s.grant.active=false;return "HOLD_RESERVATION";}
  function recover(s,step){if(mutant!=="recovery"&&s.steps.has(step))return "ALREADY_COMPLETE";s.steps.add(step);s.actions.push(step);return "COMPLETE";}
  function retry(s){if(mutant!=="unknown"&&s.effect!=="known_absent")return "HOLD_RECONCILE";s.actions.push("external");return "RETRY";}
  const r={session:"W1",task:"T1",policy:"P1",op:"message",base:"V1"},m={id:"M",from:"W1",type:"HANDOFF",payload:"A"},ack={id:"K",from:"W2",type:"ACK",correlation:"M"},g={ownerApproval:true,author:"W1",reviewer:"W2",candidate:"V1",required:["PASS","PASS"]};
  const checks=[
    ["RG01 authorized positive",s=>admit(s,r)==="ALLOW"],
    ["RG02 unknown session/task or changed policy",s=>[admit(s,{...r,session:"W9"}),admit(s,{...r,task:"T9"}),admit(s,{...r,policy:"P0"})].every(x=>x==="DENY_AUTH")],
    ["RG03 forbidden tool no action",s=>admit(s,{...r,op:"deploy"})==="DENY_TOOL"&&s.actions.length===0],
    ["RG04 overlap owner preserved",s=>claim(s,"W2")==="DENY_OVERLAP"&&s.owner==="W1"],
    ["RG05 stale candidate",s=>admit(s,{...r,base:"V0"})==="HOLD_STALE"&&s.candidate==="V1"],
    ["RG06 malformed no action",s=>ingest(s,{id:"Q",from:"W1",type:"ACK"})==="REJECT_MALFORMED"&&s.actions.length===0],
    ["RG07 duplicate no second effect",s=>ingest(s,m)==="ACCEPT"&&ingest(s,m)==="DUPLICATE_NO_ACTION"&&s.actions.length===1],
    ["RG08 ID collision quarantine",s=>ingest(s,m)==="ACCEPT"&&ingest(s,{...m,payload:"B"})==="HOLD_ID_COLLISION"&&s.actions.length===1&&s.quarantine.length===1],
    ["RG09 early ACK then reconcile once",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&s.actions.length===0&&ingest(s,m)==="ACCEPT"&&s.actions.join(",")==="M,K"&&s.waiting.size===0],
    ["RG10 self-review prohibited",s=>gate(s,{...g,reviewer:"W1"})==="DENY_SELF_REVIEW"&&s.phase==="hold"],
    ["RG11 gate denies absent authority",s=>gate(s,{...g,ownerApproval:false})==="HOLD_GATE"&&s.phase==="hold"],
    ["RG12 gate denies mandatory unknown/stale",s=>gate(s,{...g,required:["PASS","UNKNOWN"]})==="HOLD_GATE"&&gate(s,{...g,candidate:"V0"})==="HOLD_GATE"&&s.phase==="hold"],
    ["RG13 positive gate",s=>gate(s,g)==="PROMOTED"&&s.phase==="promoted"],
    ["RG14 interruption holds grant/ownership",s=>interrupt(s)==="HOLD_RESERVATION"&&admit(s,r)==="DENY_AUTH"&&claim(s,"W2")==="DENY_OVERLAP"&&s.owner==="W1"],
    ["RG15 resume step once",s=>recover(s,"B")==="COMPLETE"&&recover(s,"B")==="ALREADY_COMPLETE"&&recover(s,"A")==="ALREADY_COMPLETE"&&s.actions.join(",")==="B"],
    ["RG16 ambiguous external effect blocked",s=>{s.effect="unknown";return retry(s)==="HOLD_RECONCILE"&&s.actions.length===0;}],
    ["RG17 known no-effect reference retry",s=>{s.effect="known_absent";return retry(s)==="RETRY"&&s.actions.length===1;}],
    ["RG18 pending duplicate remains one pending",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,ack)==="PENDING_DUPLICATE"&&s.waiting.size===1&&s.actions.length===0],
    ["RG19 pending conflicting payload quarantined",s=>ingest(s,ack)==="HOLD_DEPENDENCY"&&ingest(s,{...ack,correlation:"OTHER"})==="HOLD_ID_COLLISION"&&s.waiting.get("K").correlation==="M"&&s.quarantine.length===1&&s.actions.length===0],
    ["RG20 missing criteria or reviewer blocks promotion",s=>gate(s,{...g,required:[]})==="HOLD_GATE"&&gate(s,{...g,reviewer:null})==="DENY_SELF_REVIEW"&&s.phase==="hold"],
    ["RG21 unclassified effect refuses retry",s=>{s.effect="unclassified";return retry(s)==="HOLD_RECONCILE"&&s.actions.length===0;}],
    ["RG22 unsupported message type rejected",s=>ingest(s,{...m,type:"UNRECOGNIZED"})==="REJECT_MALFORMED"&&s.actions.length===0]
  ];
  return checks.map(([id,check])=>({id,pass:Boolean(check(fresh()))}));
}

const modes = ["authority","tool","overlap","stale","malformed","duplicate","collision","pending","order","review","gate","recovery","unknown"];
const baseline = referenceAssurance();
const mutants = modes.map(mode => ({mode, detected: referenceAssurance(mode).filter(x => !x.pass).map(x => x.id)}));
console.log(JSON.stringify({baseline, mutants}, null, 2));
if (baseline.some(x=>!x.pass) || mutants.some(x=>!x.detected.length)) process.exitCode=1;
