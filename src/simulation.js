export const ROOMS = [
  { id: 'living', name: 'Living room', zh: '客厅', center: [-1.65, 0, 1.35], size: [4.7, 4.1], capacity: 1800000, conductance: 88, occupants: 1 },
  { id: 'bedroom', name: 'Bedroom', zh: '卧室', center: [2.7, 0, 1.35], size: [3.8, 4.1], capacity: 1500000, conductance: 68, occupants: 0 },
  { id: 'kitchen', name: 'Kitchen', zh: '厨房', center: [-1.65, 0, -2.3], size: [4.7, 3], capacity: 1200000, conductance: 72, occupants: 0 },
  { id: 'balcony', name: 'Balcony', zh: '阳台', center: [2.7, 0, -2.3], size: [3.8, 3], capacity: 1000000, conductance: 145, occupants: 0 },
];

export const DEVICES = [
  { id: 'living-ac', name: 'Living AC', zh: '客厅空调', room: 'living', watts: 900, type: 'ac', cooling: 2700 },
  { id: 'bedroom-ac', name: 'Bedroom AC', zh: '卧室空调', room: 'bedroom', watts: 750, type: 'ac', cooling: 2200 },
  { id: 'fan', name: 'Ceiling fan', zh: '客厅风扇', room: 'living', watts: 45, type: 'fan' },
  { id: 'living-light', name: 'Living light', zh: '客厅灯', room: 'living', watts: 24, type: 'light' },
  { id: 'bedroom-light', name: 'Bedroom light', zh: '卧室灯', room: 'bedroom', watts: 15, type: 'light' },
  { id: 'kitchen-light', name: 'Kitchen light', zh: '厨房灯', room: 'kitchen', watts: 18, type: 'light' },
  { id: 'tv', name: 'Television', zh: '电视', room: 'living', watts: 90, type: 'tv' },
  { id: 'microwave', name: 'Microwave', zh: '微波炉', room: 'kitchen', watts: 1100, type: 'appliance' },
  { id: 'rice', name: 'Rice cooker', zh: '电饭煲', room: 'kitchen', watts: 450, type: 'appliance' },
  { id: 'washer', name: 'Washing machine', zh: '洗衣机', room: 'balcony', watts: 400, type: 'washer' },
  { id: 'security', name: 'Security hub', zh: '安防网关', room: 'living', watts: 8, type: 'security', protected: true },
  { id: 'purifier', name: 'Air purifier', zh: '空气净化器', room: 'bedroom', watts: 35, type: 'purifier' },
];

export const SCENARIOS = [
  { id: 'warm', title: 'A warmer evening', zh: '傍晚偏热 · 传感信息缺失', intent: '客厅有点热，帮我舒服一点，也别太耗电。', goal: 'comfort', room: 'living', time: 18*60+30, outdoor: 32, temperature: 28.8, sensors: { temperature: false, occupancy: true, preference: true }, on: ['living-light', 'tv', 'security'], takeaway: '自报习惯无法告诉Agent此刻室内温度。先获取关键证据，再权衡风扇与空调。' },
  { id: 'peak', title: 'The price of comfort', zh: '模拟高价时段 · 舒适与用能', intent: '模拟高价时段想少用一点电，但客厅不要超过我的舒适上限。', goal: 'economy', room: 'living', time: 19*60, outdoor: 31, temperature: 27.2, sensors: { temperature: true, occupancy: true, preference: true }, on: ['living-ac', 'living-light', 'tv', 'security'], takeaway: '在同一初始状态下预演候选动作，展示能耗与热偏离代理的取舍。电价为假设值。' },
  { id: 'away', title: 'An empty home?', zh: '外出节能 · 占用与保护边界', intent: '我要出门了，关闭不需要的设备，但安防必须一直开着。', goal: 'away', room: 'living', time: 14*60, outdoor: 30, temperature: 26.5, sensors: { temperature: true, occupancy: false, preference: true }, on: ['living-ac','bedroom-ac','tv','living-light','bedroom-light','purifier','security'], takeaway: '“我离开”不代表“全屋无人”。询问其他住户是否在家，同时保留安防。' },
  { id: 'quiet', title: 'A quieter night', zh: '夜间例程 · 噪声规则冲突', intent: '准备睡觉了，把衣服洗了，卧室保持舒适。', goal: 'sleep', room: 'bedroom', time: 23*60+30, outdoor: 28, temperature: 27.8, sensors: { temperature: true, occupancy: true, preference: true }, on: ['tv','living-light','bedroom-light','security'], takeaway: '历史洗衣频率不覆盖已声明的夜间安静规则。约束检查拦截洗衣动作并给出修正。' },
  { id: 'preference', title: 'Ask before assuming', zh: '当前偏好 · 不等于过去习惯', intent: '今天我不想吹风扇，帮我把客厅调到舒服一点。', goal: 'comfort', room: 'living', time: 18*60+30, outdoor: 31, temperature: 28.2, sensors: { temperature: true, occupancy: true, preference: false }, on: ['living-light','fan','security'], noFan: true, takeaway: '当前明确意愿优先于历史习惯。缺少目标舒适上限时，先问住户。' },
  { id: 'offline', title: 'When a device fails', zh: '设备故障 · 可执行性边界', intent: '空调好像没反应，客厅还是很热。', goal: 'comfort', room: 'living', time: 16*60, outdoor: 34, temperature: 30.5, sensors: { temperature: true, occupancy: true, preference: true }, on: ['living-light','security'], offline: ['living-ac'], takeaway: '候选动作必须服从设备在线状态；风扇不是制冷替代品，持续偏热应明确告知。' },
];

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const clone = (value) => structuredClone(value);
export const SIMULATION_EPOCH = Date.parse('2026-10-08T00:00:00+08:00');
const historyDate = timestamp => {
  if(typeof timestamp!=='string')return new Date(NaN);
  const expanded=/^\d{4}-\d{2}-\d{2}$/.test(timestamp)?`${timestamp}T00:00:00`:timestamp;
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(expanded)?expanded:`${expanded}+08:00`);
};
export const timeText = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2,'0')}:${String(Math.floor(minutes) % 60).padStart(2,'0')}`;

export function createWorld(scenarioId = 'warm', seed = 7) {
  const scenario = SCENARIOS.find(entry => entry.id === scenarioId) || SCENARIOS[0];
  const variation = ((seed * 9301 + 49297) % 233280) / 233280;
  const world = {
    scenarioId: scenario.id, seed, revision: 0, minute: scenario.time, startMinute: scenario.time,
    outdoorBase: scenario.outdoor, outdoor: scenario.outdoor, price: scenario.id === 'peak' ? 2.3 : 1.2,
    sensors: clone(scenario.sensors), goal: scenario.goal, targetRoom: scenario.room, intent: scenario.intent,
    preference: { upper: 27, lower: 24, noFan: Boolean(scenario.noFan), quietStart: 23, quietEnd: 7, authorized: true },
    rooms: Object.fromEntries(ROOMS.map((room,index) => [room.id, {
      temperature: scenario.temperature - index * 0.45, humidity: 64-index*2, co2: 650 + (index === 0 ? 250 : 0),
      occupied: scenario.id === 'quiet' ? room.id === 'bedroom' : room.occupants > 0,
      windowOpen: false, capacity: room.capacity*(0.9+0.2*variation), conductance: room.conductance,
    }])),
    devices: Object.fromEntries(DEVICES.map(device => [device.id, { on: scenario.on.includes(device.id), available: !(scenario.offline || []).includes(device.id), setpoint: 25.5 }])),
    energy: 0, cost: 0, discomfort: 0, switches: 0, trajectory: [],
  };
  world.trajectory.push({minute:world.minute,temperature:world.rooms[world.targetRoom].temperature,energy:0,discomfort:0,power:powerWatts(world)});
  return world;
}

export function devicePower(world, device) {
  const state = world.devices[device.id];
  if (!state?.on || !state.available) return 0;
  if (device.type === 'ac' && world.rooms[device.room].temperature <= state.setpoint) return 8;
  return device.watts;
}

export function powerWatts(world) { return DEVICES.reduce((total,device) => total + devicePower(world,device), 0); }

export function daylight(world) {
  const hour = (world.minute % 1440) / 60;
  return Math.max(0, Math.sin((hour-6)/12*Math.PI))*420;
}

export function illuminance(world, roomId) {
  const light = DEVICES.find(device => device.type === 'light' && device.room === roomId);
  return Math.round(daylight(world) * (roomId === 'balcony' ? 1 : 0.6) + (light && world.devices[light.id].on ? 230 : 0));
}

export function stepWorld(input, minutes = 15) {
  const world = clone(input);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('Simulation step must be 1–1440 whole minutes.');
  for (let tick=0; tick<minutes; tick++) {
    world.outdoor = world.outdoorBase + 1.2*Math.sin((world.minute-world.startMinute)/1440*Math.PI*2);
    const oldRooms = clone(world.rooms);
    const powers = Object.fromEntries(DEVICES.map(device=>[device.id,devicePower(world,device)]));
    let discomfort = 0;
    for (const room of ROOMS) {
      const current = world.rooms[room.id];
      const previous = oldRooms[room.id];
      const equipment = DEVICES.filter(device => device.room === room.id);
      const activeCooling = equipment.filter(device=>device.type==='ac').reduce((total,device)=>total+(powers[device.id]>8 ? device.cooling : 0),0);
      const internalHeat = equipment.filter(device=>device.type!=='ac').reduce((total,device)=>total+powers[device.id],0) + (previous.occupied ? 95 : 0);
      const coupling = Object.values(oldRooms).reduce((total,other)=>total+12*(other.temperature-previous.temperature),0);
      const ventilation = previous.windowOpen ? 160 : 0;
      const solar = daylight(world) * (room.id === 'living' ? 0.5 : 0.2);
      const heat = (previous.conductance+ventilation)*(world.outdoor-previous.temperature)+internalHeat+coupling+solar-activeCooling;
      current.temperature = previous.temperature + heat * 60 / previous.capacity;
      current.humidity = clamp(previous.humidity + ((68-previous.humidity)*0.001+(previous.occupied?0.014:0)-(activeCooling>0?0.065:0)),25,90);
      const airChanges = previous.windowOpen ? 0.065 : 0.008;
      current.co2 = Math.max(420,previous.co2 + (previous.occupied?8:0) - airChanges*(previous.co2-420));
      const fanOffset = room.id === 'living' && world.devices.fan.on && world.devices.fan.available ? 0.6 : 0;
      const operativeProxy = current.temperature - fanOffset;
      if(current.occupied) discomfort += Math.max(0,operativeProxy-world.preference.upper,world.preference.lower-operativeProxy)/60;
    }
    const energy = Object.values(powers).reduce((total,watts)=>total+watts,0)/1000/60;
    world.energy += energy;
    world.cost += energy*world.price;
    world.discomfort += discomfort;
    world.minute++;
  }
  world.revision++;
  world.trajectory.push({ minute: world.minute, temperature: world.rooms[world.targetRoom].temperature, energy: world.energy, discomfort: world.discomfort, power: powerWatts(world) });
  return world;
}

export function changeDevice(input, deviceId, on) {
  const world = clone(input);
  if (!world.devices[deviceId]) throw new Error('Unknown device');
  if (on && !world.devices[deviceId].available) throw new Error('Device is offline');
  if (DEVICES.find(device=>device.id===deviceId)?.protected && !on) throw new Error('Protected service cannot be turned off');
  if(world.devices[deviceId].on!==on) world.switches++;
  world.devices[deviceId].on = on;
  world.revision++;
  return world;
}

export function observeWorld(world) {
  return {
    revision: world.revision, minute: world.minute, time: timeText(world.minute), goal: world.goal, targetRoom: world.targetRoom,
    timestamp: new Date(SIMULATION_EPOCH + world.minute*60000).toISOString(),
    intent: world.intent, outdoor: world.outdoor, price: world.price,
    sensors: clone(world.sensors),
    preference: { upper: world.sensors.preference ? world.preference.upper : null, lower: world.sensors.preference ? world.preference.lower : null, noFan: world.preference.noFan, quietStart: 23, quietEnd: 7, authorized: world.preference.authorized },
    rooms: Object.fromEntries(ROOMS.map(room=>[room.id, {
      temperature: world.sensors.temperature ? Number(world.rooms[room.id].temperature.toFixed(2)) : null,
      occupied: world.sensors.occupancy ? world.rooms[room.id].occupied : null,
    }])),
    devices: clone(world.devices),
    provenance: { environment: 'simulated', deviceStates: 'simulated', preference: 'scenario-assumption', history: 'not-yet-retrieved' },
  };
}

export function revealEvidence(input, field, answer) {
  const world = clone(input);
  if(!['temperature','occupancy','preference'].includes(field)) throw new Error('Unsupported evidence type');
  world.sensors[field] = true;
  if(field==='occupancy' && answer === 'empty') Object.values(world.rooms).forEach(room=>{room.occupied=false;});
  if(field==='preference' && typeof answer === 'number') world.preference.upper=clamp(answer,24,30);
  world.revision++;
  return world;
}

export function demoHistory() {
  const rows = [];
  for(let day=0;day<7;day++) for(const device of DEVICES) rows.push({
    id:`demo-${day}-${device.id}`, household_id:'DEMO-01', timestamp:`2026-10-0${day+1}T18:00:00+08:00`,
    minute: 18*60, device:device.id, on:['living-light','living-ac','fan','security'].includes(device.id), source:'synthetic-demo',
  });
  return rows;
}

export function parseHistory(text) {
  let rows;
  if(text.trim().startsWith('[')) rows = JSON.parse(text);
  else {
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const split = line => line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)?.map(cell=>cell.replace(/,$/,'').replace(/^"|"$/g,'').replace(/""/g,'"')).slice(0,-1);
    const headers=split(lines.shift());
    if(!headers || !['timestamp','device','on','household_id'].every(key=>headers.includes(key))) throw new Error('CSV requires timestamp,device,on,household_id');
    rows=lines.filter(Boolean).map(line=>Object.fromEntries(headers.map((key,index)=>[key,split(line)?.[index]])));
  }
  if(!Array.isArray(rows) || !rows.length || rows.length>50000) throw new Error('Import 1–50,000 records.');
  const validIds = new Set(DEVICES.map(device=>device.id));
  const normalized = rows.map((row,index)=>{
    if(!row.household_id || !validIds.has(row.device) || !Number.isFinite(historyDate(row.timestamp).getTime())) throw new Error(`Invalid record ${index+1}: household, timestamp or device`);
    if(![true,false,1,0,'1','0','true','false'].includes(row.on)) throw new Error(`Invalid ON/OFF at record ${index+1}`);
    const date = historyDate(row.timestamp);
    const hongKongDate = new Date(date.getTime()+8*3600000);
    return {...row,id:`import-${index}`,timestamp:date.toISOString(),on:[true,1,'1','true'].includes(row.on),minute:hongKongDate.getUTCHours()*60+hongKongDate.getUTCMinutes(),source:'imported-self-report'};
  });
  if(new Set(normalized.map(row=>row.household_id)).size!==1) throw new Error('Please import one household at a time to avoid mixing personal histories.');
  return normalized;
}
