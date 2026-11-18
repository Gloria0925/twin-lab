import http from 'node:http';
import { modelMessages, normalizeModelPlan } from '../src/model-schema.js';

const baseUrl=process.env.LLM_BASE_URL?.replace(/\/$/,'');
const model=process.env.LLM_MODEL;
const port=Number(process.env.MODEL_ADAPTER_PORT || 4174);

const reply=(response,status,payload)=>{
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  response.end(JSON.stringify(payload));
};

const server=http.createServer(async(request,response)=>{
  if(request.url==='/api/status'&&request.method==='GET') {
    reply(response,200,{configured:Boolean(baseUrl&&model),model:model||null,message:'Configuration only; Run agent performs an actual upstream inference call.'});return;
  }
  if(request.url!=='/api/plan'||request.method!=='POST'){reply(response,404,{error:'Not found'});return;}
  if(!baseUrl||!model){reply(response,503,{error:'Set LLM_BASE_URL and LLM_MODEL before starting the adapter.'});return;}
  let body='';
  try {
    for await(const chunk of request){body+=chunk;if(Buffer.byteLength(body)>100000)throw new Error('Request too large.');}
    const {observation,memory}=JSON.parse(body);
    if(!observation?.rooms||!observation?.devices||!Number.isInteger(observation.revision)||!memory?.frequencies)throw new Error('Invalid observation or memory payload.');
    const headers={'Content-Type':'application/json'};
    if(process.env.LLM_API_KEY)headers.Authorization=`Bearer ${process.env.LLM_API_KEY}`;
    const upstream=await fetch(`${baseUrl}/chat/completions`,{method:'POST',headers,signal:AbortSignal.timeout(60000),body:JSON.stringify({model,messages:modelMessages(observation,memory),temperature:0,max_tokens:900})});
    if(!upstream.ok)throw new Error(`Model service returned HTTP ${upstream.status}`);
    const result=await upstream.json();
    const content=result.choices?.[0]?.message?.content;
    if(typeof content!=='string')throw new Error('Model response has no textual JSON content.');
    const clean=content.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
    reply(response,200,normalizeModelPlan(JSON.parse(clean),observation,memory,model));
  } catch(error){reply(response,422,{error:error.message});}
});
server.listen(port,'127.0.0.1',()=>process.stdout.write(`Model adapter: http://127.0.0.1:${server.address().port} (configured: ${Boolean(baseUrl&&model)})\n`));
