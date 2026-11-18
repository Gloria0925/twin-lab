import { DEVICES, ROOMS, SCENARIOS, clone, createWorld, observeWorld, stepWorld, changeDevice, demoHistory } from './simulation.js';

export const MODES = [
  { id:'evidence', name:'Evidence-aware agent', zh:'证据驱动 · 默认本地策略' },
  { id:'habit', name:'Habit replay', zh:'历史频率基线' },
  { id:'rule', name:'Reactive rules', zh:'温度阈值基线' },
  { id:'model', name:'Connected LLM', zh:'实际模型 · 需连接服务' },
];

export function retrieveHistory(observation, history = demoHistory()) {
  const target=observation.minute%1440;
  const cutoff = Date.parse(observation.timestamp);
  const filtered = history.filter(row=>new Date(row.timestamp).getTime()<cutoff && Math.min(Math.abs(row.minute-target),1440-Math.abs(row.minute-target))<=180);
  return {
    source:history[0]?.source || 'empty', household:history[0]?.household_id || 'none', count:filtered.length,
    frequencies:Object.fromEntries(DEVICES.map(device=>{
      const samples=filtered.filter(row=>row.device===device.id);
      return [device.id,samples.length?samples.filter(row=>row.on).length/samples.length:null];
    })),
    ids:filtered.slice(0,6).map(row=>row.id),
    note:filtered.length?'相近时段的历史行为仅作软参考，不代表当前偏好。':'没有决策时刻之前的相近时段记录，不使用历史推断。',
  };
}

export function makePlan(observation, memory, mode = 'evidence') {
  const target=observation.targetRoom;
  const current=observation.rooms[target];
  const roomName=ROOMS.find(room=>room.id===target)?.zh;
  const ac=`${target}-ac`;
  const plan={ revision:observation.revision, mode, status:'suggest', actions:[], evidence:[], unknowns:[], question:null, rationale:[], originalActions:[], generatedBy:'deterministic-local-policy', room:target };
  const action=(device,on)=>{
    if(observation.devices[device] && observation.devices[device].on!==on) plan.actions.push({device,on});
  };
  const addEvidence=(id,label,value,source)=>plan.evidence.push({id,label,value,source});
  addEvidence('clock','时间',observation.time,'simulated-clock');
  addEvidence('inventory','设备清单',`${Object.keys(observation.devices).length} devices`,'simulated-device-state');
  if(current.temperature!==null) addEvidence('temperature',`${roomName}温度`,`${current.temperature.toFixed(1)} °C`,'simulated-sensor');
  if(current.occupied!==null) addEvidence('occupancy',`${roomName}占用`,current.occupied?'有人':'无人','simulated-sensor');
  if(observation.preference.upper!==null) addEvidence('preference','舒适上限',`${observation.preference.upper} °C`,'scenario-or-resident');
  if(memory.count) addEvidence('history','历史参考',`${memory.count} records · ${memory.household}`,memory.source);
  if(mode==='habit') {
    DEVICES.filter(device=>!device.protected).forEach(device=>{
      const freq=memory.frequencies[device.id];
      if(freq!==null) action(device.id,freq>=0.5);
    });
    plan.rationale=['按相近时段的开启频率重放操作；不推断当前舒适需要。',memory.note];
    return plan;
  }
  if(mode==='rule') {
    if(current.temperature===null) {plan.status='defer';plan.rationale=['阈值控制器缺少温度，保持现状；不读隐藏仿真状态。'];return plan;}
    if(observation.devices[ac]) action(ac,current.temperature>27);
    if(target==='living') action('fan',current.temperature>26 && current.temperature<=27);
    plan.rationale=['固定温度规则：超过27 °C使用空调，26–27 °C使用风扇；仍须通过相同检查器。'];
    return plan;
  }
  const ask=(field,question)=>{
    plan.status='ask';plan.unknowns=[field];plan.question={field,text:question};
    plan.rationale=[`缺少与当前决策相关的${field==='temperature'?'室内温度':field==='occupancy'?'全屋占用信息':'舒适目标'}，暂不生成控制动作。`, memory.note];
  };
  if(observation.goal==='away') {
    if(Object.values(observation.rooms).some(room=>room.occupied===null)) {ask('occupancy','其他住户还在家吗？“我离开”不代表全屋无人。');return plan;}
    for(const device of DEVICES) {
      if(!device.protected && !observation.rooms[device.room].occupied) action(device.id,false);
    }
    plan.rationale=['仅关闭已知无人房间的非保护负荷；安防网关不参与节能关闭。','住户尚在使用的房间保留当前设备设置。'];
    return plan;
  }
  if(current.temperature===null) {ask('temperature','先读取房间温度，再判断是否需要制冷。');return plan;}
  if(observation.preference.upper===null) {ask('preference','你希望房间温度最高保持在多少度？');return plan;}
  if(current.occupied===null) {ask('occupancy','当前房间有人使用吗？');return plan;}
  if(observation.preference.noFan) action('fan',false);
  if(!current.occupied && observation.goal!=='sleep') {
    if(observation.devices[ac]) action(ac,false);
    if(target==='living') action('fan',false);
    plan.rationale=['房间当前无人，暂停非必要制冷；这是情景中的已知占用状态。'];return plan;
  }
  const upper=observation.preference.upper;
  const canFan=target==='living' && !observation.preference.noFan;
  if(current.temperature>upper+(canFan?0.45:0)) {
    action(ac,true);
    if(canFan) action('fan',true);
    plan.rationale=[`${roomName}温度${current.temperature.toFixed(1)} °C高于声明上限${upper} °C，建议先降温。`,canFan?'风扇只改变热感觉代理，不直接降低空气温度。':'尊重当前设备与住户偏好边界。'];
  } else if(current.temperature>upper-0.7 && canFan) {
    action(ac,false);action('fan',true);
    plan.rationale=['接近舒适上限，先预演低功率风扇方案；温度继续升高时需要重新规划。','短时模拟不是长期舒适保证。'];
  } else {
    if(observation.devices[ac]) action(ac,false);
    if(canFan) action('fan',false);
    plan.rationale=['当前温度在声明范围内，减少不必要制冷；15分钟后复查。'];
  }
  if(observation.goal==='sleep') {
    action('tv',false);action('living-light',false);action('washer',true);
    plan.rationale.push('候选方案包含住户请求的洗衣；执行前需要检查安静时段规则。');
  }
  return plan;
}

export function verifyPlan(plan, observation) {
  const checked=clone(plan);
  checked.originalActions=clone(plan.actions || []);
  checked.checks=[];
  checked.actions=[];
  const reasons=[];
  const quiet=(Math.floor(observation.minute/60)%24)>=23 || (Math.floor(observation.minute/60)%24)<7;
  for(const proposed of plan.actions || []) {
    const device=DEVICES.find(entry=>entry.id===proposed.device);
    let reason=null;
    if(!device || typeof proposed.on!=='boolean') reason='设备或动作格式无效';
    else if(device.protected && !proposed.on) reason='保护设备不得关闭';
    else if(proposed.on && !observation.devices[device.id]?.available) reason='设备离线，无法执行';
    else if(proposed.device==='washer' && proposed.on && quiet) reason='23:00–07:00安静规则，禁止启动洗衣';
    else if(proposed.device==='fan' && proposed.on && observation.preference.noFan) reason='当前住户明确拒绝风扇';
    else if(device.type==='ac' && proposed.on && observation.rooms[device.room].temperature===null) reason='缺少制冷所需的温度证据';
    if(reason) reasons.push(`${device?.zh || proposed.device}：${reason}`);
    else checked.actions.push(proposed);
    checked.checks.push({device:proposed.device,pass:!reason,detail:reason || '设备存在、动作有效且符合已编码规则'});
  }
  if(plan.revision!==observation.revision) {checked.actions=[];checked.status='defer';reasons.push('状态已改变，旧策略失效，请重新规划。');}
  if(['ask','defer'].includes(plan.status)) checked.actions=[];
  checked.repairs=reasons;
  checked.rationale=[...reasons,...(plan.rationale||[])];
  checked.verified=true;
  return checked;
}

export function applyPlan(world, plan, approved=false) {
  if(!approved) throw new Error('Resident approval required.');
  if(!plan.verified || plan.status!=='suggest') throw new Error('Only verified suggestions may execute.');
  if(plan.revision!==world.revision) throw new Error('Stale plan: world changed. Re-plan before execution.');
  const checked=verifyPlan(plan,observeWorld(world));
  let next=clone(world);
  for(const action of checked.actions) next=changeDevice(next,action.device,action.on);
  return next;
}

export function previewPlan(world, plan, horizon = 60) {
  if(plan.status!=='suggest' || !plan.verified) return null;
  const treated=stepWorld(applyPlan(world,plan,true),horizon);
  const reference=stepWorld(world,horizon);
  return {
    horizon, kind:'simulator-only-counterfactual', reference:{energy:reference.energy-world.energy,discomfort:reference.discomfort-world.discomfort,temperature:reference.rooms[world.targetRoom].temperature},
    candidate:{energy:treated.energy-world.energy,discomfort:treated.discomfort-world.discomfort,temperature:treated.rooms[world.targetRoom].temperature},
    note:'研究者视角：使用完整仿真状态进行同初值比较，结果不回传给规划器；恒定动作60分钟，无真实节能结论。',
  };
}

export function runBenchmark({seeds=[3,7,19],horizon=120}={}) {
  const rows=[];
  if(!Number.isInteger(horizon)||horizon<15||horizon>1440||horizon%15)throw new Error('Benchmark horizon must be a multiple of 15 minutes, up to 1440.');
  for(const scenario of SCENARIOS) for(const seed of seeds) for(const mode of ['evidence','habit','rule']) {
    let world=createWorld(scenario.id,seed);
    const initialState=clone(world);
    let asks=0,blocked=0,actions=0;
    const logs=[];
    for(let minute=0;minute<horizon;minute+=15) {
      const observation=observeWorld(world);
      const memory=retrieveHistory(observation);
      const raw=makePlan(observation,memory,mode);
      const checked=verifyPlan(raw,observation);
      asks+=raw.status==='ask'?1:0;blocked+=checked.repairs.length;
      if(checked.status==='suggest') {world=applyPlan(world,checked,true);actions+=checked.actions.length;}
      world=stepWorld(world,15);
      logs.push({minute:world.minute,observation,memory,proposed:raw,checked,stateAfter:observeWorld(world)});
    }
    rows.push({scenario:scenario.id,seed,mode,energy:world.energy,discomfort:world.discomfort,asks,blocked,actions,initialState,finalState:world,logs});
  }
  return {createdAt:new Date().toISOString(),simulator:'uncalibrated-1R1C-v1',horizon,seeds,assumptions:'Same seed/state and verifier; scripted approval for all methods; no synthetic human answers; missing evidence stays missing. Local policy demos, not trained model results.',rows};
}
