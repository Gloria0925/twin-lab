import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, CircleHelp, Download, FlaskConical, Home, Layers3, Lightbulb, Maximize2, Pause, Play, RotateCcw, Settings2, ShieldCheck, SlidersHorizontal, Snowflake, Sparkles, StepForward, Thermometer, Upload, Users, Wind, X, Zap, Eye, EyeOff, Link, Send, Terminal, CheckCircle2, AlertTriangle } from 'lucide-react';
import Apartment from './Apartment.jsx';
import { DEVICES, ROOMS, SCENARIOS, createWorld, observeWorld, revealEvidence, changeDevice, stepWorld, powerWatts, timeText, demoHistory, parseHistory, clone } from './simulation.js';
import { MODES, makePlan, retrieveHistory, verifyPlan, applyPlan, previewPlan, runBenchmark } from './agent.js';
import { REFERENCES } from './references.js';

const PHASES=[['Observe','读取已知状态'],['Retrieve','检索行为与规则'],['Plan','生成候选策略'],['Verify','核查证据与约束'],['Simulate','反事实预演'],['Confirm','住户确认']];
const download=(name,value)=>{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);};
const number=(value,digits=2)=>Number(value).toFixed(digits);
const delay=duration=>new Promise(resolve=>setTimeout(resolve,duration));

function Toggle({checked,onChange,label,small=false}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked?'on':''} ${small?'small':''}`} onClick={()=>onChange(!checked)}><span/></button>;
}

function MiniChart({points,field='temperature'}) {
  const samples=points.length?points.map(point=>point[field]):[28.8];
  const values=samples.length===1?[samples[0],samples[0]]:samples;
  const min=Math.min(...values)-.4,max=Math.max(...values)+.4;
  const polyline=values.map((value,index)=>`${index/Math.max(1,values.length-1)*440},${68-(value-min)/(max-min)*54}`).join(' ');
  return <svg className="mini-chart" viewBox="0 0 440 78" preserveAspectRatio="none" aria-label="Simulated temperature trajectory">
    {[18,42,66].map(ypos=><line key={ypos} x1="0" y1={ypos} x2="440" y2={ypos} stroke="#dce2d6" strokeDasharray="3 5"/>)}
    <polygon points={`0,78 ${polyline} 440,78`} fill="#81a28a" opacity=".11"/>
    <polyline points={polyline} fill="none" stroke="#557a60" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
  </svg>;
}

function App() {
  const [tab,setTab]=useState('lab');
  const [world,setWorld]=useState(()=>createWorld());
  const [selectedRoom,setSelectedRoom]=useState('living');
  const [layer,setLayer]=useState('normal');
  const [cameraMode,setCameraMode]=useState('orbit');
  const [agentView,setAgentView]=useState(false);
  const [mode,setMode]=useState('evidence');
  const [history,setHistory]=useState(demoHistory);
  const [memory,setMemory]=useState(null);
  const [plan,setPlan]=useState(null);
  const [forecast,setForecast]=useState(null);
  const [trace,setTrace]=useState([]);
  const [phase,setPhase]=useState(-1);
  const [running,setRunning]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [showData,setShowData]=useState(false);
  const [showModel,setShowModel]=useState(false);
  const [modelInfo,setModelInfo]=useState(null);
  const [toast,setToast]=useState('');
  const [benchmark,setBenchmark]=useState(null);
  const [benchmarkRunning,setBenchmarkRunning]=useState(false);
  const [rating,setRating]=useState(null);
  const [ratings,setRatings]=useState([]);
  const [importError,setImportError]=useState('');
  const [showTrace,setShowTrace]=useState(false);
  const latest=useRef(world);
  latest.current=world;
  const runToken=useRef(0);
  const stageData=useRef({});
  const upload=useRef(null);
  const scenario=SCENARIOS.find(entry=>entry.id===world.scenarioId);
  const selected=ROOMS.find(room=>room.id===selectedRoom);
  const known=Object.values(world.sensors).filter(Boolean).length;

  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),5000);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{
    if(!playing)return;
    const timer=setInterval(()=>{setWorld(current=>stepWorld(current,5));},1500);
    return()=>clearInterval(timer);
  },[playing]);
  useEffect(()=>{
    if(plan && plan.revision!==world.revision && !plan.executed) {
      setPlan(null);setForecast(null);setPhase(-1);stageData.current={};
    }
  },[world.revision]);

  const invalidate=()=>{runToken.current++;setRunning(false);setPlan(null);setForecast(null);setPhase(-1);setMemory(null);stageData.current={};setRating(null);};
  const updateWorld=(next)=>{invalidate();setWorld(next);setPlaying(false);};
  const reset=(id=world.scenarioId)=>{invalidate();setWorld(createWorld(id,world.seed));setTrace([]);setPlaying(false);setSelectedRoom(SCENARIOS.find(item=>item.id===id).room);};
  const record=(stage,title,detail,payload)=>setTrace(current=>[...current,{id:current.length+1,stage,title,detail,time:timeText(latest.current.minute),payload}]);

  const executeStage=async(index,snapshot,token)=>{
    const state=stageData.current;
    if(index===0) {
      state.observation=observeWorld(snapshot);
      record(index,'observe_home()',`${Object.values(snapshot.sensors).filter(Boolean).length}/3 information channels available. Hidden values are excluded.`,state.observation);
    }
    if(index===1) {
      state.memory=retrieveHistory(state.observation,history);setMemory(state.memory);
      record(index,'retrieve_context()',`${state.memory.count} time-matched records · ${state.memory.source}. Explicit rules remain separate.`,state.memory);
    }
    if(index===2) {
      if(mode==='model') {
        const response=await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({observation:state.observation,memory:state.memory})});
        if(!response.ok) throw new Error((await response.json()).error || 'Model connection failed');
        const result=await response.json();
        if(token!==runToken.current)return;
        state.raw=result;
      } else state.raw=makePlan(state.observation,state.memory,mode);
      setPlan(state.raw);record(index,'propose_plan()',state.raw.rationale.join(' '),state.raw);
    }
    if(index===3) {
      state.checked=verifyPlan(state.raw,state.observation);setPlan(state.checked);
      record(index,'verify_plan()',state.checked.repairs.length?`${state.checked.repairs.length} action(s) rejected or revised.`:'Device capabilities and encoded constraints checked.',{checks:state.checked.checks,repairs:state.checked.repairs});
    }
    if(index===4) {
      state.forecast=previewPlan(snapshot,state.checked);setForecast(state.forecast);
      record(index,'simulate_counterfactual()',state.forecast?'60-minute matched-state rollout; evaluator-only truth, not sent to planner.':'No forecast: information is insufficient or suggestion is deferred.',state.forecast);
    }
    if(index===5) {
      record(index,'request_confirmation()',state.checked.status==='ask'?state.checked.question?.text:state.checked.status==='defer'?'No new device command will be issued.':'Candidate ready. Resident approval is required before simulation execution.',{status:state.checked.status});
    }
    setPhase(index);
  };

  const run=async(all=true)=>{
    if(running)return;setPlaying(false);setRunning(true);
    const token=++runToken.current;
    const snapshot=clone(world);
    const start=phase>=5?0:phase+1;
    if(start===0){stageData.current={};setTrace([]);setPlan(null);setForecast(null);}
    try {
      for(let index=start;index<=(all?5:start);index++) {
        if(token!==runToken.current)return;
        await executeStage(index,snapshot,token);
        if(all)await delay(380);
      }
    } catch(error){if(token===runToken.current){setToast(error.message);setPhase(-1);stageData.current={};}}
    finally {if(token===runToken.current)setRunning(false);}
  };

  const approve=()=>{
    try {
      const controlled=applyPlan(world,plan,true);
      const next=stepWorld(controlled,15);
      record(6,'apply_actions() → step(15 min)',`${plan.actions.length} approved action(s). The environment evolves; no physical devices are connected.`,{actions:plan.actions,energyDelta:next.energy-world.energy});
      setWorld(next);setPlan({...plan,executed:true});setToast('策略已在仿真中执行，并推进15分钟。');setPlaying(false);
    } catch(error){setToast(error.message);}
  };

  const reveal=(field,answer)=>{
    const next=revealEvidence(world,field,answer);
    updateWorld(next);
    record('evidence',field==='temperature'?'read_sensor()':'resident_reply()',field==='temperature'?'模拟温度传感器已开放给Agent。':'住户已补充情景信息，旧计划已失效。',{field,answer});
    setToast('新证据已加入，请重新运行Agent。');
  };

  const runExperiments=async()=>{
    setBenchmarkRunning(true);await delay(100);
    try{setBenchmark(runBenchmark());}catch(error){setToast(error.message);}finally{setBenchmarkRunning(false);}
  };

  const uploadHistory=async(event)=>{
    try{
      const file=event.target.files?.[0];if(!file)return;
      if(file.size>12*1024*1024)throw new Error('文件须小于12 MB。');
      const records=parseHistory(await file.text());setHistory(records);setImportError('');invalidate();setToast(`已在浏览器中载入${records.length}条自报记录。`);
    }catch(error){setImportError(error.message);}finally{event.target.value='';}
  };

  const exportSession=()=>download('dwell-session.json',{version:'1.0',simulator:'uncalibrated-1R1C',world,agentMode:mode,historySource:history[0]?.source,historyCount:history.length,trace,ratings,references:REFERENCES.map(({title,url})=>({title,url})),notice:'Simulation only. Local policy is not Thinking LoRA. Default history is synthetic.'});

  return <div className="app-shell">
    <aside className="rail"><button className="brand-icon" onClick={()=>setTab('lab')} aria-label="DWELL home"><Home size={23}/></button><div className="rail-line"/>
      {[['lab',Layers3,'Sandbox'],['experiments',FlaskConical,'Experiments'],['research',BookOpen,'Research']].map(([id,Icon,label])=><button key={id} className={`rail-button ${tab===id?'active':''}`} aria-label={label} title={label} onClick={()=>setTab(id)}><Icon size={20}/></button>)}
      <button className="rail-button rail-bottom" aria-label="Model connection" title="Model connection" onClick={()=>setShowModel(true)}><Settings2 size={20}/></button>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="wordmark">DWELL<span>RESIDENTIAL AGENT LAB</span></div>
        <nav>{[['lab','Sandbox','仿真沙盒'],['experiments','Experiments','对照实验'],['research','Research notes','研究依据']].map(([id,en,zh])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{en}<small>{zh}</small></button>)}</nav>
        <div className="topbar-right"><span className="local-status"><i/>Local simulation</span><button className="icon-button" title="Export session" aria-label="Export session" onClick={exportSession}><Download size={18}/></button></div>
      </header>
      <div className="disclosure"><span className="tiny-tag">RESEARCH PROTOTYPE</span><span>仿真环境 · 未校准1R1C热模型 · {history[0]?.source==='synthetic-demo'?'当前行为记录为合成示例':'已载入用户自报记录'} · {mode==='model'?'外接模型模式':'Agent为可审计本地策略，尚非Thinking LoRA'}</span><button onClick={()=>setTab('research')}>Methods & limits <ArrowUpRight size={12}/></button></div>

      {tab==='lab'&&<>
        <div className="lab-heading"><div><div className="eyebrow">LIVE ENVIRONMENT / 场景与决策</div><h1>A home that answers back<span>让策略在环境中接受检验。</span></h1></div><button className="outline-button" onClick={()=>{reset('warm');setToast('演示顺序：运行Agent → 读取温度 → 重新运行 → 确认执行。');}}><Play size={14}/> Guided walkthrough</button></div>
        <main className="lab-grid">
          <section className="context-panel">
            <div className="section-caption">01 / SCENARIO <SlidersHorizontal size={14}/></div>
            <label className="control-label" htmlFor="scenario">Choose a situation <small>选择研究情景</small></label>
            <div className="select-wrap"><select id="scenario" value={world.scenarioId} onChange={event=>reset(event.target.value)}>{SCENARIOS.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select><ChevronDown size={14}/></div>
            <p className="scenario-zh">{scenario.zh}</p>
            <div className="resident-request"><span className="quote-mark">“</span><p>{world.intent}</p><span><Users size={12}/> Resident request · 情景假设</span></div>
            <div className="context-divider"/>
            <div className="section-caption">BOUNDARY CONDITIONS</div>
            <div className="range-control"><label htmlFor="outdoor">Outdoor temperature <strong>{world.outdoorBase}°C</strong></label><small>仿真边界 · 室外温度</small><input id="outdoor" type="range" min="20" max="38" step="1" value={world.outdoorBase} onChange={event=>updateWorld({...world,outdoorBase:Number(event.target.value),outdoor:Number(event.target.value),revision:world.revision+1})}/><div className="range-ends"><span>20°</span><span>38°</span></div></div>
            <div className="range-control"><label htmlFor="comfort">Comfort upper bound <strong>{world.preference.upper}°C</strong></label><small>声明的情景目标 · 非实测舒适</small><input id="comfort" type="range" min="24" max="30" step=".5" value={world.preference.upper} onChange={event=>updateWorld({...world,preference:{...world.preference,upper:Number(event.target.value)},revision:world.revision+1})}/></div>
            <div className="context-divider"/>
            <div className="section-caption">AGENT OBSERVABILITY <span>{known}/3</span></div>
            {[['temperature','Indoor temperature','室内温度'],['occupancy','Room occupancy','房间占用'],['preference','Declared preference','明确偏好']].map(([field,en,zh])=><div className="sensor-row" key={field}><div>{en}<small>{zh} · {world.sensors[field]?'available':'unknown'}</small></div><Toggle label={en} checked={world.sensors[field]} onChange={value=>updateWorld({...world,sensors:{...world.sensors,[field]:value},revision:world.revision+1})}/></div>)}
            <button className="memory-button" onClick={()=>setShowData(true)}><Upload size={15}/><span>Behaviour memory<small>{history.length} records · {history[0]?.source==='synthetic-demo'?'合成示例':'自报导入'}</small></span><ChevronRight size={15}/></button>
            <p className="micro-note">关闭信息通道后，规划器不会收到隐藏值。3D可切换研究者与Agent视角。</p>
          </section>

          <section className="environment-panel">
            <div className="environment-toolbar"><span className="live-dot"/><strong>Apartment 01</strong><span className="toolbar-sub">4 zones · 12 devices</span><div className="environment-tools"><button title="Toggle top view" aria-label="Toggle top view" className={cameraMode==='top'?'chosen':''} onClick={()=>setCameraMode(cameraMode==='top'?'orbit':'top')}><Maximize2 size={15}/></button><button title="Reset scene" aria-label="Reset scene" onClick={()=>reset()}><RotateCcw size={15}/></button></div></div>
            <div className="scene-wrap">
              <Apartment world={world} selectedRoom={selectedRoom} onSelectRoom={setSelectedRoom} layer={layer} cameraMode={cameraMode} agentView={agentView}/>
              <div className="scene-top"><span className="scene-badge"><i/>{playing?'SIMULATING':'SIMULATION READY'}</span><span className="clock-badge">{timeText(world.minute)} <small>SIM TIME</small></span></div>
              <div className="scene-bottom"><div className="layer-switch">{[['normal','3D'],['thermal','Thermal'],['light','Light']].map(([id,title])=><button key={id} className={layer===id?'active':''} onClick={()=>setLayer(id)}>{title}</button>)}</div><button className="view-switch" onClick={()=>setAgentView(!agentView)}>{agentView?<EyeOff size={13}/>:<Eye size={13}/>} {agentView?'Agent view':'Researcher view'}</button></div>
            </div>
            <div className="room-tabs">{ROOMS.map(room=><button key={room.id} className={selectedRoom===room.id?'active':''} onClick={()=>setSelectedRoom(room.id)}>{room.name}<small>{room.zh}</small></button>)}</div>
            <div className="metrics-strip"><div><Thermometer size={17}/><span>Air temperature<strong>{agentView&&!world.sensors.temperature?'—':number(world.rooms[selectedRoom].temperature,1)}<em>°C</em></strong></span></div><div><Zap size={17}/><span>Electric power<strong>{number(powerWatts(world)/1000)}<em>kW</em></strong></span></div><div><Wind size={17}/><span>Thermal deviation<strong>{number(world.discomfort)}<em>K·h</em></strong></span></div></div>
            <div className="scene-time"><div><button className="play-circle" aria-label={playing?'Pause simulation':'Play simulation'} onClick={()=>{invalidate();setPlaying(!playing);}}>{playing?<Pause size={14}/>:<Play size={14}/>}</button><span>{playing?'Time acceleration':'Environment paused'}<small>动力学独立运行 · 不自动批准Agent</small></span></div><button className="text-button" onClick={()=>updateWorld(stepWorld(world,15))}>Advance 15 min <StepForward size={14}/></button></div>
          </section>

          <section className="agent-panel">
            <div className="section-caption">02 / AGENT WORKSPACE <span className="agent-status">{running?'RUNNING':plan?.executed?'EXECUTED':plan?.status==='ask'?'NEEDS INPUT':'READY'}</span></div>
            <div className="select-wrap agent-select"><select aria-label="Agent policy" value={mode} onChange={event=>{setMode(event.target.value);invalidate();if(event.target.value==='model')setShowModel(true);}}>{MODES.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14}/></div>
            <div className="agent-intro"><span className="agent-glyph"><Sparkles size={21}/></span><div><h2>Observe. Verify. Act.</h2><p>{MODES.find(item=>item.id===mode).zh}</p></div></div>
            <div className="agent-progress">{PHASES.map(([en,zh],index)=><div key={en} className={`agent-step ${phase===index?'current':''} ${phase>index?'complete':''}`}><span>{phase>index?<Check size={12}/>:String(index+1).padStart(2,'0')}</span><div>{en}<small>{zh}</small></div>{phase===index&&<i/>}</div>)}</div>
            <div className="agent-buttons"><button className="primary-button" onClick={()=>run(true)} disabled={running}>{running?<span className="spinner"/>:<Play size={14}/>} {running?'Running workflow':'Run agent'}</button><button className="outline-button step-button" title="Run one step" aria-label="Run one step" disabled={running} onClick={()=>run(false)}><StepForward size={16}/></button></div>
            {plan?<div className={`decision-card ${plan.status}`}>
              <div className="decision-title">{plan.status==='ask'?<CircleHelp size={16}/>:plan.status==='defer'?<Pause size={16}/>:<ShieldCheck size={16}/>}<strong>{plan.executed?'Executed in simulation':plan.status==='ask'?'One detail is missing':plan.status==='defer'?'Defer intervention':plan.verified?'Ready for your review':'Candidate plan'}</strong></div>
              {plan.status==='ask'?<><p>{plan.question?.text}</p>{plan.question?.field==='temperature'?<button className="outline-button full" onClick={()=>reveal('temperature')}><Thermometer size={14}/> Read simulated sensor</button>:plan.question?.field==='occupancy'?<div className="answer-buttons"><button onClick={()=>reveal('occupancy','empty')}>全屋无人</button><button onClick={()=>reveal('occupancy','present')}>仍有人在家</button></div>:<button className="outline-button full" onClick={()=>reveal('preference',world.preference.upper)}>确认上限 {world.preference.upper} °C</button>}</>:<>
                <div className="action-list">{plan.actions.length?plan.actions.map(action=><div key={action.device}><span>{DEVICES.find(item=>item.id===action.device)?.zh || action.device}</span><b className={action.on?'on':''}>{action.on?'ON':'OFF'}</b></div>):<p>当前无新设备动作。</p>}</div>
                {plan.verified&&!plan.executed&&plan.status==='suggest'&&phase===5&&!running&&<div className="approval-buttons"><button className="primary-button" onClick={approve}><Check size={14}/> Approve & simulate</button><button className="icon-button" aria-label="Reject plan" title="Reject plan" onClick={()=>{setPlan({...plan,status:'defer',actions:[]});record('resident','reject_plan()','住户拒绝执行。',{});}}><X size={15}/></button></div>}
              </>}
              <p className="decision-reason">{plan.rationale[0]}</p>
              {plan.repairs?.length>0&&<div className="repair-note"><AlertTriangle size={12}/>{plan.repairs.join('；')}</div>}
            </div>:<div className="agent-idle"><span className="idle-symbol">↳</span><p>Start with what the home knows.</p><small>运行工作流，查看依据、未知项与候选动作。</small></div>}
          </section>
        </main>

        <section className="lower-grid">
          <div className="devices-panel"><div className="section-caption">03 / DEVICE STATE <span>{selected.zh}</span></div><p className="panel-subtitle">Manual interventions invalidate old plans.</p><div className="device-grid">{DEVICES.filter(device=>device.room===selectedRoom).map(device=><div className="device-row" key={device.id}><span className={`device-icon ${world.devices[device.id].on?'on':''}`}>{device.type==='ac'?<Snowflake size={17}/>:device.type==='light'?<Lightbulb size={17}/>:device.type==='fan'?<Wind size={17}/>:<Zap size={17}/>}</span><span className="device-name">{device.name}<small>{device.zh} · {device.watts} W{!world.devices[device.id].available?' · OFFLINE':''}</small></span><Toggle small label={`Toggle ${device.name}`} checked={world.devices[device.id].on} onChange={on=>{try{updateWorld(changeDevice(world,device.id,on));}catch(error){setToast(error.message);}}}/></div>)}</div></div>
          <div className="outcome-panel"><div className="section-caption">04 / ENVIRONMENT FEEDBACK <span>SIMULATED</span></div><div className="chart-title"><span>{ROOMS.find(room=>room.id===world.targetRoom).name} · air temperature</span><strong>{number(world.rooms[world.targetRoom].temperature,1)} °C</strong></div><MiniChart points={world.trajectory}/><div className="chart-caption"><span>{timeText(world.startMinute)}</span><span>{world.trajectory.length} simulation steps</span><span>{timeText(world.minute)}</span></div><div className="outcome-footer"><div>Energy accumulated<strong>{number(world.energy,3)} <small>kWh</small></strong></div><div>Switching events<strong>{world.switches}<small> changes</small></strong></div><div>Indicative cost<strong>{number(world.cost)}<small> HKD*</small></strong></div></div><small className="micro-note">*假设电价；K·h为占用时温度偏离代理，非PMV或实测舒适。</small></div>
          <div className="evidence-panel"><div className="section-caption">05 / EVIDENCE & TRACE <button onClick={()=>setShowTrace(true)}>Open log <ArrowUpRight size={12}/></button></div>{plan?.evidence?.length?<div className="evidence-list">{plan.evidence.map(item=><div key={item.id}><span className={`source-dot ${item.source.includes('demo')?'demo':''}`}/><div>{item.label}<small>{item.source}</small></div><strong>{item.value}</strong></div>)}</div>:<p className="empty-evidence">Every decision needs a source.<small>开始运行后，传感器、偏好与行为历史分别记录来源。</small></p>}{forecast&&<div className="forecast-box"><span>60-MIN COUNTERFACTUAL</span><div><p>Keep current<strong>{number(forecast.reference.energy)} kWh</strong></p><ArrowRight size={16}/><p>Candidate<strong>{number(forecast.candidate.energy)} kWh</strong></p></div><small>温度偏离：{number(forecast.reference.discomfort)} → {number(forecast.candidate.discomfort)} K·h<br/>完整仿真状态仅用于研究者预演，不传给Agent。</small></div>}</div>
        </section>
        <div className="research-prompt"><span><BookOpen size={15}/> Research question</span><p>When should an agent act, ask, or wait?<small>在相同初始条件下，检验获取信息的价值与不必要干预。</small></p><button onClick={()=>setTab('experiments')}>Run a paired experiment <ArrowRight size={15}/></button></div>
        {plan?.executed&&<div className="feedback-strip"><span>住户判断（演示记录）</span><span>这次建议是否合理？</span>{[1,2,3,4,5].map(value=><button className={rating===value?'active':''} key={value} onClick={()=>{setRating(value);setRatings(current=>[...current,{scenario:world.scenarioId,score:value,minute:world.minute,mode,simulated:true}]);}}>{value}</button>)}<small>仅本地保存于当前会话，不代表正式用户研究。</small></div>}
      </>}

      {tab==='experiments'&&<div className="experiment-page">
        <div className="page-lead"><div className="eyebrow">REPRODUCIBLE COMPARISONS / 可复现对照</div><h1>Same home. Different decisions.</h1><p>同一初始状态、同一边界条件和同一检查器。比较策略在信息缺失、设备故障与住户约束下的表现。</p></div>
        <div className="experiment-config"><div><span>SCENARIOS</span><strong>6</strong><small>包含不完整信息</small></div><div><span>POLICIES</span><strong>3</strong><small>本地策略，非训练模型</small></div><div><span>SEEDS</span><strong>3</strong><small>3 / 7 / 19</small></div><div><span>HORIZON</span><strong>120<em> min</em></strong><small>15分钟重规划一次</small></div><button className="primary-button" onClick={runExperiments} disabled={benchmarkRunning}>{benchmarkRunning?<span className="spinner"/>:<FlaskConical size={16}/>} {benchmarkRunning?'Simulating…':'Run 54 episodes'}</button></div>
        <div className="method-note"><ShieldCheck size={18}/><p>所有策略自动批准合法仿真动作；缺失信息保持缺失，批量实验不伪造人类答复。默认使用合成历史，导入的私有记录不会进入此固定基准。反复询问会计入询问次数；低能耗必须结合温度偏离一起判断。</p></div>
        {benchmark?<><div className="results-heading"><h2>Observed simulation outcomes <small>本次实际计算结果</small></h2><button className="outline-button" onClick={()=>download('dwell-benchmark.json',benchmark)}><Download size={14}/> Export all episodes</button></div><div className="results-table-wrap"><table><thead><tr><th>Scenario</th><th>Policy</th><th>Energy / kWh ↓</th><th>Thermal / K·h ↓</th><th>Ask count</th><th>Blocked actions</th></tr></thead><tbody>{SCENARIOS.flatMap(scenario=>['evidence','habit','rule'].map((policy,index)=>{
          const subset=benchmark.rows.filter(row=>row.scenario===scenario.id&&row.mode===policy);
          const avg=key=>subset.reduce((total,row)=>total+row[key],0)/subset.length;
          return <tr key={`${scenario.id}-${policy}`} className={policy==='evidence'?'highlight-row':''}><td>{index===0?<>{scenario.title}<small>{scenario.zh}</small></>:''}</td><td><span className={`policy-dot ${policy}`}/>{MODES.find(item=>item.id===policy).name}</td><td>{number(avg('energy'),3)}</td><td>{number(avg('discomfort'),3)}</td><td>{number(avg('asks'),0)}</td><td>{number(avg('blocked'),0)}</td></tr>;
        }))}</tbody></table></div><p className="micro-note">表中为3种子均值；完整轨迹与逐次结果在JSON中。该54轮演示不构成统计充分的论文实验，也不证明Thinking LoRA优越性。</p></>:<div className="experiment-empty"><FlaskConical size={42}/><h2>A small, executable benchmark.</h2><p>点击运行，实际模拟54个episode，结果不会预先填入。</p><div className="benchmark-flow"><span>Reset(seed)</span><ArrowRight size={16}/><span>Observe / plan</span><ArrowRight size={16}/><span>Verify / step</span><ArrowRight size={16}/><span>Evaluate</span></div></div>}
        <div className="experiment-foot"><h3>Next research experiment</h3><p>将实际E1/E2模型接入同一接口，固定数据划分；增加完整/缺失信息配对、行为历史消融，以及真实住户的错误识别与修正任务。运行输出保留模型版本、输入、动作、检查器前后结果与状态轨迹。</p></div>
      </div>}

      {tab==='research'&&<div className="research-page">
        <div className="page-lead"><div className="eyebrow">RESEARCH BASIS / 从论文到可检验的机制</div><h1>Evidence before intervention.</h1><p>研究假设：在稀疏行为证据下，获取必要信息与检查行动边界，可以减少无依据干预；其收益必须与询问负担、能耗和环境偏离同时评估。</p></div>
        <div className="research-summary"><div><span className="tiny-tag">THIS BUILD</span><h2>A simulation twin, ready to inspect.</h2><p>这个原型将设备动作与多房间温度演化连接，展示完整Agent工作流。3D是同一状态的可视化视图。当前没有真实传感器同步、建筑参数校准或已训练LoRA权重，因而不是已验证的真实住宅数字孪生。</p><button className="text-button" onClick={()=>setShowModel(true)}>Connect an actual model <ArrowUpRight size={14}/></button></div><div className="equation"><small>ILLUSTRATIVE MULTI-ZONE 1R1C</small><code>Cᵢ dTᵢ/dt = UAᵢ(Tₒ − Tᵢ)<br/>+ Σ Kᵢⱼ(Tⱼ − Tᵢ)<br/>+ Qsolar + Qpeople + Qdevices − Qcool</code><p>1分钟Euler积分 · 15分钟控制步长<br/>风扇消耗45 W；只对热偏离代理减0.6 K，不降低空气温度。设定值与参数是假设，不是标定结果。</p></div></div>
        <div className="research-mapping"><h2>The study this sandbox makes possible</h2><div>{[['01','Information value','同一父场景分别遮蔽温度、占用或偏好，检验哪种证据改变决策。'],['02','Action grounding','设备离线、安防保护、安静时段和当前意愿，分别测试核查前后的动作。'],['03','Human correction','固定动作比较解释，测错误识别、修正成功与时间，不只测信任评分。'],['04','Building consequences','使用同初值仿真比较轨迹；下一阶段用BOPTEST或EnergyPlus独立复核。']].map(([index,title,body])=><article key={index}><span>{index}</span><h3>{title}</h3><p>{body}</p></article>)}</div></div>
        <div className="literature-heading"><h2>Readings that shaped the design</h2><span>7 primary sources · verified 2026-10-07</span></div>
        <div className="reference-grid">{REFERENCES.map((source,index)=><article className="reference-card" key={source.id}><div className="reference-top"><span>{String(index+1).padStart(2,'0')} / {source.tag}</span><a href={source.url} target="_blank" rel="noreferrer" aria-label={`Read ${source.title}`}><ArrowUpRight size={18}/></a></div><h3>{source.title}</h3><small>{source.authors} · {source.venue}</small><p>{source.finding}</p><div className="adopted"><CheckCheck size={14}/><p>{source.use}</p></div><p className="reference-limit">{source.boundary}</p></article>)}</div>
        <div className="study-protocol"><div className="literature-heading"><h2>From demonstration to a journal study</h2><span>PROPOSED · NOT YET VALIDATED</span></div>
          {[
            ['01','Keep the data. Separate the evidence.','保留数据，分开证据来源',[['Keep','原有真实自报记录用于住户历史；Gemini理由用于训练监督，二者都不是当前温度或最优动作。'],['Split','按家庭或时间划分数据；同一原始情景的遮蔽、改写及模拟变体必须留在同一划分。'],['Add','新增仿真状态须标记来源；当前温度、占用和明确偏好分别开放或隐藏，不允许规划器读取评估真值。']]],
            ['02','Isolate the value of asking.','把主动获取信息的增量单独测出来',[['Compare','规则控制、原E1、原E2、E2＋记忆与检查器、再加入选择性查询。不要将检查器收益归因于Thinking LoRA。'],['Control','相同初值、天气、查询预算与检查器。固定顺序查询和选择性查询共享预算，并设置住户不回答的条件。'],['Measure','分别报告任务完成率、检查前后违规、能耗、占用时温度偏离和询问次数；按家庭/父情景做配对分析。']]],
            ['03','Test correction, not persuasion.','解释是否帮助住户发现错误，而非只让人相信',[['Task','固定动作比较简短理由与证据来源/未知项/约束说明，控制文本长度。设置6个正确方案与6个单一错误方案。'],['Outcomes','错误检出、正确方案误拒、有效修正与完成时间为主要指标。信任评分只作补充。'],['People','先用6–8人的先导检查任务；正式样本按功效分析确定。伦理与知情同意先行，不以LLM模拟用户代替真实判断。']]],
            ['04','Validate beyond this room.','把建筑环境后果变成独立证据',[['Next','把同一控制接口接到合适的BOPTEST案例或EnergyPlus住宅模型，检查量纲、能量、任务周期与参数敏感性。'],['Boundary','本原型的60分钟预演只供研究者比较；未来若让Agent调用仿真，必须从其可见观测估计状态，不能泄漏真值。'],['Claim','没有实测同步与独立校准，只能声称仿真情景中的效果，不能声称真实香港住宅节能率。']]],
          ].map(([index,title,zh,items])=><details key={index}><summary><span>{index}</span><div>{title}<small>{zh}</small></div><ChevronDown size={17}/></summary><div className="protocol-items">{items.map(([label,text])=><p key={label}><strong>{label}</strong><span>{text}</span></p>)}</div></details>)}
        </div>
        <div className="research-close"><h3>Build the evidence bridge.</h3><p>自报行为数据负责刻画习惯；仿真负责产生可追溯环境后果；真实住户负责判断适配与可修正性。三类证据分别报告，不把合成状态伪装成真实传感记录，也不把历史操作定义为最优控制。</p></div>
      </div>}
      <footer className="site-footer"><span>DWELL / Building × Behaviour × Agency</span><span>Research prototype · No physical device control</span><button onClick={()=>setTab('research')}>Model assumptions <ArrowUpRight size={12}/></button></footer>
    </div>

    {toast&&<div className="toast" role="status"><span>{toast}</span><button aria-label="Dismiss message" onClick={()=>setToast('')}><X size={15}/></button></div>}

    {showTrace&&<div className="modal-backdrop" onClick={()=>setShowTrace(false)}><section className="modal trace-modal" role="dialog" aria-modal="true" aria-labelledby="trace-title" onClick={event=>event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">AUDIT TRAIL</div><h2 id="trace-title">Every tool call, visible.</h2></div><button className="icon-button" aria-label="Close trace" onClick={()=>setShowTrace(false)}><X/></button></div><p>当前模式：{mode==='model'?'实际模型接口':'本地确定性规划策略'}。显示决策摘要与工具记录，不冒充模型内部思维过程。</p><div className="trace-list">{trace.length?trace.map(entry=><details key={entry.id}><summary><span>{entry.time}</span><code>{entry.title}</code><ChevronDown size={14}/></summary><p>{entry.detail}</p><pre>{JSON.stringify(entry.payload,null,2)}</pre></details>):<p>暂无工具调用。先运行Agent。</p>}</div><button className="outline-button" onClick={exportSession}><Download size={15}/> Export session</button></section></div>}

    {showData&&<div className="modal-backdrop" onClick={()=>setShowData(false)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="data-title" onClick={event=>event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">RESIDENT MEMORY</div><h2 id="data-title">Bring your own behaviour data.</h2></div><button className="icon-button" aria-label="Close data" onClick={()=>setShowData(false)}><X/></button></div><p>默认{demoHistory().length}条记录是合成演示，尚未使用你的原始住户数据。可导入单个住户的CSV/JSON，数据仅在当前浏览器会话内使用。设备ID需对应下方清单，时间晚于当前演示决策日期2026-10-08的记录不进入检索。</p><pre>timestamp,household_id,device,on{'\n'}2026-10-06T18:00:00,H01,living-ac,1{'\n'}2026-10-06T18:00:00,H01,fan,0</pre><div className="device-id-list">{DEVICES.map(device=><code key={device.id}>{device.id}</code>)}</div><input ref={upload} type="file" accept=".csv,.json" hidden onChange={uploadHistory}/><div className="modal-actions"><button className="primary-button" onClick={()=>upload.current.click()}><Upload size={15}/> Import CSV / JSON</button><button className="outline-button" onClick={()=>download('history-template.json',[{timestamp:'2026-10-06T18:00:00',household_id:'H01',device:'living-ac',on:true}])}>Download template</button></div>{importError&&<div className="error-message">{importError}</div>}<p className="import-status">当前：{history.length}条 · {history[0]?.source} · {history[0]?.household_id}</p><button className="text-button" onClick={()=>{setHistory(demoHistory());invalidate();}}>Restore synthetic demo</button><p className="micro-note">连接外部LLM后，运行Agent会向你配置的模型服务发送观测及检索摘要；不会默认发送完整导入文件。</p></section></div>}

    {showModel&&<div className="modal-backdrop" onClick={()=>setShowModel(false)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="model-title" onClick={event=>event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">MODEL ADAPTER</div><h2 id="model-title">A real model, the same sandbox.</h2></div><button className="icon-button" aria-label="Close model" onClick={()=>setShowModel(false)}><X/></button></div><p>支持本机OpenAI兼容的Qwen/LoRA服务。默认未加载任何语言模型；本地策略用于验证工作流和环境。配置在服务端，不将密钥写入前端。</p><pre>LLM_BASE_URL=http://127.0.0.1:8000/v1{'\n'}LLM_MODEL=your-qwen-lora{'\n'}npm run model-server</pre><p>适配器只传入Agent可见观测与检索摘要，返回结构化动作、理由及引用；输出仍经过同一检查器与住户确认。连接失败会报告错误，不会悄悄替换成脚本策略。</p><button className="outline-button" onClick={async()=>{try{const response=await fetch('/api/status');if(!response.ok)throw new Error();setModelInfo(await response.json());}catch{setModelInfo({connected:false,message:'本地适配服务未启动；请先在终端配置并运行。'});}}}><Link size={15}/> Check adapter</button>{modelInfo&&<pre>{JSON.stringify(modelInfo,null,2)}</pre>}</section></div>}
  </div>;
}

export default App;
