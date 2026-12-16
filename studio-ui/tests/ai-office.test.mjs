import assert from 'node:assert/strict';
import test from 'node:test';
import {newOffice,createProject,demoBrief,staff,rooms,advance,approvalGate,canAdvance,
  decide,addTask,recordError,retry,stats} from '../ai-office/model.mjs';
import {liveReady,probeAdapters} from '../ai-office/adapters.mjs';

function create() {
  const office=newOffice();
  const project=createProject(office,{title:'Tak Bisa Melupakanmu',brief:demoBrief});
  return {office,project};
}
function untilGate(office,project) {
  for(let i=0;i<60&&canAdvance(project);i++)advance(office,project);
  return approvalGate(project);
}

test('demo briefs map to outputs, roles, and an acyclic dependency graph',()=>{
  const {office,project}=create();
  assert.equal(rooms.length,12);
  assert.equal(new Set(staff.map(person=>person.id)).size,18);
  assert.equal(project.request.shorts,3);
  assert.equal(project.request.singer,'M01');
  assert.deepEqual(stats(office),{active:1,total:20,done:0,review:0,failed:0});
  for(const task of project.tasks)for(const dependency of task.dependencies){
    assert.ok(project.tasks.findIndex(item=>item.id===dependency)<project.tasks.indexOf(task));
  }
});

test('both CEO gates block work and a completed project preserves decisions',()=>{
  const {office,project}=create();
  const gate=untilGate(office,project);
  assert.equal(gate.id,'music-gate');
  assert.equal(advance(office,project),false);
  assert.equal(project.tasks.find(task=>task.id==='film').state,'planned');
  decide(office,project,gate.id,'approve');
  assert.equal(project.tasks.find(task=>task.id==='film').state,'queued');
  const final=untilGate(office,project);
  assert.equal(final.id,'final-gate');
  decide(office,project,final.id,'approve');
  assert.equal(untilGate(office,project),undefined);
  assert.equal(project.tasks.every(task=>task.state==='done'),true);
  assert.equal(stats(office).active,0);
  assert.equal(project.approvals.length,2);
});

test('revisions preserve notes, require another review and reject missing input',()=>{
  const {office,project}=create();
  const gate=untilGate(office,project);
  assert.throws(()=>decide(office,project,gate.id,'revision'));
  decide(office,project,gate.id,'revision','Periksa penutup.');
  assert.equal(project.tasks.find(task=>task.id==='music-qc').notes.at(-1).text,'Periksa penutup.');
  untilGate(office,project);
  decide(office,project,gate.id,'reject','QC belum selesai.');
  assert.equal(canAdvance(project),false);
  retry(office,project,gate.id);
  assert.equal(untilGate(office,project).id,gate.id);
});

test('custom work cannot be appended after final QC or introduce a cycle',()=>{
  const {office,project}=create();
  assert.throws(()=>addTask(office,project,{name:'QA',owner:'engineering',after:'archive'}));
  const task=addTask(office,project,{name:'QA',owner:'engineering',after:'plan'});
  assert.ok(project.tasks.find(item=>item.id==='final-qc').dependencies.includes(task.id));
  const gate=untilGate(office,project);
  decide(office,project,gate.id,'approve');
  untilGate(office,project);
  assert.throws(()=>addTask(office,project,{name:'Other',owner:'engineering'}));
});

test('errors and retry are attributed to the actual task and explicit CEO event',()=>{
  const {office,project}=create();
  advance(office,project);
  recordError(office,project,'plan','Periksa konfigurasi.');
  assert.equal(stats(office).failed,1);
  assert.equal(office.events.at(-1).simulated,false);
  assert.equal(office.events.at(-1).taskId,'plan');
  retry(office,project,'plan');
  assert.equal(project.tasks[0].state,'queued');
});

test('public Office never probes private services or turns on Live',async()=>{
  assert.equal(liveReady(),false);
  const result=await probeAdapters('studio.sidaps.online',()=>{throw Error('No network permitted');});
  assert.deepEqual(result,{});
});

test('loopback probe uses only the three existing status routes',async()=>{
  const calls=[];
  const result=await probeAdapters('127.0.0.1',async(path,options)=>{
    calls.push([path,options.method]);
    return new Response(JSON.stringify({ready:true,ok:true,mp4RemuxSupported:true,exportFormat:{ready:true}}),
      {headers:{'content-type':'application/json'}});
  });
  assert.equal(calls.length,3);
  assert.ok(calls.every(([,method])=>method===undefined));
  assert.deepEqual(Object.keys(result),['music','video','shorts']);
  assert.equal(liveReady(),false);
});
