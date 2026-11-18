import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWorld, observeWorld } from '../src/simulation.js';
import { retrieveHistory } from '../src/agent.js';

test('HTTP adapter calls a real endpoint, preserves masking and rejects invalid model outputs',async context=>{
  const requests=[];
  const upstream=http.createServer(async(request,response)=>{
    let body='';for await(const chunk of request)body+=chunk;
    requests.push(JSON.parse(body));
    if(requests.length===3){response.writeHead(503);response.end();return;}
    const result=requests.length===1?{status:'ask',actions:[],rationale:['需要温度证据'],evidence_ids:['inventory'],question:{field:'temperature',text:'请读取温度。'}}:{status:'suggest',actions:[{device:'fan',on:true}],rationale:['缺失温度不能被引用'],evidence_ids:['temperature']};
    response.writeHead(200,{'Content-Type':'application/json'});
    response.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
  const adapter=spawn(process.execPath,['server/model-server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,MODEL_ADAPTER_PORT:'0',LLM_BASE_URL:`http://127.0.0.1:${upstream.address().port}/v1`,LLM_MODEL:'mock-integration-test'},stdio:['ignore','pipe','pipe']});
  context.after(async()=>{adapter.kill();upstream.closeAllConnections();await new Promise(resolve=>upstream.close(resolve));});
  const endpoint=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Adapter startup timed out')),5000);
    adapter.stdout.on('data',chunk=>{const match=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});
    adapter.once('error',reject);
  });
  const status=await(await fetch(`${endpoint}/api/status`)).json();assert.equal(status.configured,true);
  const observation=observeWorld(createWorld('warm'));
  const options={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({observation,memory:retrieveHistory(observation)})};
  const first=await fetch(`${endpoint}/api/plan`,options);assert.equal(first.status,200);
  const plan=await first.json();assert.equal(plan.generatedBy,'mock-integration-test');assert.equal(plan.status,'ask');
  const payload=JSON.parse(requests[0].messages[1].content);assert.equal(payload.observation.rooms.living.temperature,null);
  const second=await fetch(`${endpoint}/api/plan`,options);assert.equal(second.status,422);assert.match((await second.json()).error,/unavailable/);
  const third=await fetch(`${endpoint}/api/plan`,options);assert.equal(third.status,422);assert.match((await third.json()).error,/HTTP 503/);
});
