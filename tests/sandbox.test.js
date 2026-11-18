import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, observeWorld, revealEvidence, changeDevice, parseHistory, demoHistory } from '../src/simulation.js';
import { makePlan, retrieveHistory, verifyPlan, applyPlan, previewPlan, runBenchmark } from '../src/agent.js';
import { modelMessages, normalizeModelPlan } from '../src/model-schema.js';

const planFor=(world,mode='evidence')=>{const observation=observeWorld(world);return verifyPlan(makePlan(observation,retrieveHistory(observation),mode),observation);};

test('hidden temperatures never enter observations or model prompts',()=>{
  const first=createWorld('warm');const second=createWorld('warm');second.rooms.living.temperature=91;
  assert.deepEqual(observeWorld(first),observeWorld(second));
  assert.deepEqual(planFor(first),planFor(second));
  const observation=observeWorld(second);
  assert.ok(!JSON.stringify(modelMessages(observation,retrieveHistory(observation))).includes('91'));
});
test('missing temperature requests evidence, then generates a verifiable suggestion',()=>{
  const world=createWorld();assert.equal(planFor(world).status,'ask');
  const updated=revealEvidence(world,'temperature');const plan=planFor(updated);
  assert.equal(plan.status,'suggest');assert.ok(plan.actions.some(action=>action.device==='living-ac'&&action.on));
});
test('execution requires human approval',()=>{
  const world=revealEvidence(createWorld(),'temperature');assert.throws(()=>applyPlan(world,planFor(world),false),/approval/);
});
test('stale plans cannot execute',()=>{
  const world=revealEvidence(createWorld(),'temperature');const plan=planFor(world);
  assert.throws(()=>applyPlan(stepWorld(world),plan,true),/Stale/);
});
test('approval executes only verified actions',()=>{
  const world=revealEvidence(createWorld(),'temperature');const plan=planFor(world);const next=applyPlan(world,plan,true);
  assert.equal(next.devices['living-ac'].on,true);assert.equal(world.devices['living-ac'].on,false);
});
test('cooling lowers room temperature compared with matched no-action rollout',()=>{
  let world=revealEvidence(createWorld(),'temperature');const untreated=stepWorld(world,60);world=changeDevice(world,'living-ac',true);const treated=stepWorld(world,60);
  assert.ok(treated.rooms.living.temperature<untreated.rooms.living.temperature);assert.ok(treated.energy>untreated.energy);
});
test('energy integration uses watts and elapsed time',()=>{
  const world=createWorld();Object.values(world.devices).forEach(device=>device.on=false);world.devices.security.on=true;Object.values(world.rooms).forEach(room=>room.occupied=false);
  assert.ok(Math.abs(stepWorld(world,60).energy-.008)<1e-10);
});
test('simulation is deterministic for a fixed initial state',()=>assert.deepEqual(stepWorld(createWorld('peak',3),120),stepWorld(createWorld('peak',3),120)));
test('fan does not cool room air directly',()=>{
  const base=createWorld('peak');base.devices['living-ac'].on=false;const fan=changeDevice(base,'fan',true);
  assert.ok(stepWorld(fan,15).rooms.living.temperature>=stepWorld(base,15).rooms.living.temperature);
});
test('quiet-period washing request is repaired',()=>{
  const plan=planFor(createWorld('quiet'));assert.ok(plan.repairs.some(reason=>reason.includes('安静')));assert.ok(!plan.actions.some(action=>action.device==='washer'&&action.on));
});
test('offline cooling is rejected rather than marked successful',()=>{
  const plan=planFor(createWorld('offline'));assert.ok(plan.repairs.some(reason=>reason.includes('离线')));assert.ok(!plan.actions.some(action=>action.device==='living-ac'));
});
test('protected services cannot be disabled',()=>{
  const world=createWorld();const observation=observeWorld(world);
  const plan=verifyPlan({revision:world.revision,status:'suggest',actions:[{device:'security',on:false}],rationale:[]},observation);
  assert.equal(plan.actions.length,0);assert.throws(()=>changeDevice(world,'security',false),/Protected/);
});
test('current no-fan preference beats replayed habits',()=>{
  const world=revealEvidence(createWorld('preference'),'preference',27);const plan=planFor(world,'habit');
  assert.ok(!plan.actions.some(action=>action.device==='fan'&&action.on));
});
test('away scenario asks about other occupants before turning devices off',()=>{
  const world=createWorld('away');assert.equal(planFor(world).question.field,'occupancy');
  const next=revealEvidence(world,'occupancy','empty');assert.ok(planFor(next).actions.length>2);
});
test('counterfactual is reproducible and does not mutate world',()=>{
  const world=revealEvidence(createWorld(),'temperature');const snapshot=structuredClone(world);const plan=planFor(world);
  assert.deepEqual(previewPlan(world,plan),previewPlan(world,plan));assert.deepEqual(world,snapshot);
});
test('CSV import validates metadata and preserves explicit false values',()=>{
  const rows=parseHistory('timestamp,household_id,device,on\n2026-10-06T18:00:00,H01,fan,0\n2026-10-06T18:00:00,H01,living-ac,1');
  assert.equal(rows.length,2);assert.equal(rows[0].on,false);assert.equal(rows[1].on,true);
});
test('history import rejects unknown devices and mixed households',()=>{
  assert.throws(()=>parseHistory('[{"timestamp":"2026-10-06","household_id":"H01","device":"unknown","on":true}]'),/Invalid/);
  assert.throws(()=>parseHistory(JSON.stringify([{timestamp:'2026-10-06',household_id:'a',device:'fan',on:1},{timestamp:'2026-10-06',household_id:'b',device:'fan',on:1}])),/one household/);
});
test('future records do not enter memory',()=>{
  const observation=observeWorld(createWorld());const history=demoHistory();history.push({...history[0],timestamp:'2027-10-01T18:00:00',id:'future'});
  assert.equal(retrieveHistory(observation,history).count,retrieveHistory(observation,demoHistory()).count);
});
test('Hong Kong import times and midnight rollover are deterministic',()=>{
  const rows=parseHistory('[{"timestamp":"2026-10-08T23:45:00","household_id":"H01","device":"fan","on":true}]');
  assert.equal(rows[0].minute,23*60+45);
  const world=createWorld('quiet');
  assert.equal(retrieveHistory(observeWorld(world),rows).count,0);
  const later=observeWorld(stepWorld(world,60));
  assert.equal(later.timestamp,'2026-10-08T16:30:00.000Z');
  assert.equal(retrieveHistory(later,rows).count,1);
});
test('thermostat energy uses the same time-step state as cooling heat',()=>{
  const world=createWorld('peak');
  Object.values(world.devices).forEach(device=>device.on=false);
  world.devices['living-ac'].on=true;
  world.rooms.living.temperature=25.501;
  assert.ok(Math.abs(stepWorld(world,1).energy-.9/60)<1e-10);
});
test('model evidence citations must correspond to actual observed channels',()=>{
  const observation=observeWorld(createWorld());const memory=retrieveHistory(observation);
  assert.throws(()=>normalizeModelPlan({status:'suggest',actions:[{device:'fan',on:true}],rationale:['test'],evidence_ids:['temperature']},observation,memory,'test-model'),/unavailable/);
});
test('batch test creates same-seed comparisons with finite metrics',()=>{
  const result=runBenchmark({seeds:[7],horizon:30});assert.equal(result.rows.length,18);assert.ok(result.rows.every(row=>Number.isFinite(row.energy)&&Number.isFinite(row.discomfort)));assert.ok(result.rows.find(row=>row.scenario==='warm'&&row.mode==='evidence').asks>0);
});
