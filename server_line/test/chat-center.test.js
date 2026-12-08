const { test } = require('node:test');
const assert = require('node:assert/strict');
const center = require('../src/services/chat-center.service');
test('LINE adapter archives inbound IDs, replies and queued pushes without contacting real LINE', async () => {
  const original={fetch:global.fetch, env:{...process.env}};
  Object.assign(process.env,{CHAT_CENTER_ENABLED:'true',CHAT_CENTER_URL:'http://center.test',CHAT_CENTER_LINE_TOKEN:'line-token'});
  const calls=[];
  global.fetch=async(url,options)=>{
    const body=JSON.parse(options.body);calls.push({url:String(url),body,headers:options.headers});
    return {ok:true,json:async()=>String(url).endsWith('line-message-lookup')?{exists:false}:{message:{id:'saved'}}};
  };
  try{
    const event={type:'message',webhookEventId:'event-id',replyToken:'reply-token',source:{userId:'line-customer'},message:{id:'message-id',type:'text',text:'hello'}};
    await center.incoming(event);
    const inbound=calls.find(call=>call.url.endsWith('/messages'));
    assert.equal(inbound.body.channel,'LINE');assert.equal(inbound.body.clientMessageId,'event-id');
    assert.equal(inbound.body.sender.role,'customer');
    assert.equal(inbound.headers['x-chat-center-token'],'line-token');
    await center.outgoing({replyToken:'reply-token',messages:[{type:'text',text:'reply'}],direct:true});
    assert.equal(calls.at(-1).body.deliveryStatus,'DIRECT');
    assert.equal(calls.at(-1).body.externalUserId,'line-customer');
    await center.outgoing({lineUserId:'line-customer',messages:[{type:'text',text:'queued'}]});
    assert.equal(calls.at(-1).body.deliveryStatus,'PENDING');
    assert.equal(calls.every(call=>call.url.startsWith('http://center.test/')),true);
  }finally{
    global.fetch=original.fetch;
    for(const key of ['CHAT_CENTER_ENABLED','CHAT_CENTER_URL','CHAT_CENTER_LINE_TOKEN']){
      if(original.env[key]===undefined)delete process.env[key];else process.env[key]=original.env[key];
    }
  }
});
test('LINE worker sends all file batches with retry keys and recognizes an already accepted request',async()=>{
  const original={fetch:global.fetch,env:{...process.env}};
  Object.assign(process.env,{CHAT_CENTER_ENABLED:'true',CHAT_CENTER_URL:'http://center.test',CHAT_CENTER_LINE_TOKEN:'line-token'});
  const batches=[];let claimed=false,finish;
  const completed=new Promise(resolve=>{finish=resolve;});
  global.fetch=async(url,options)=>{
    const path=String(url),body=JSON.parse(options.body);
    if(path.endsWith('/line-events/claim'))return{ok:true,json:async()=>({item:null})};
    if(path.endsWith('/deliveries/claim')){if(claimed)return{ok:true,json:async()=>({delivery:null})};claimed=true;return{ok:true,json:async()=>({delivery:{id:'job',target:'customer',body:'hello',retryKey:'11111111-1111-4111-8111-111111111111',lease:'lease',attachments:Array.from({length:7},(_,i)=>({filename:`${i}.pdf`,url:`https://files.test/${i}`}))}})};}
    if(path.includes('api.line.me')){batches.push({body,key:options.headers['X-Line-Retry-Key']});return{ok:batches.length>1,status:batches.length===1?409:200,headers:new Headers({'x-line-accepted-request-id':'accepted'})};}
    if(path.endsWith('/deliveries/job/result')){finish(body);return{ok:true,json:async()=>({ok:true})};}
    throw new Error('Unexpected worker request');
  };
  const stop=center.startWorker(async()=>{});
  let timeout;
  try{
    const result=await Promise.race([completed,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Worker timeout')),4000);})]);
    assert.equal(result.ok,true);assert.equal(batches.length,2);assert.equal(batches[0].body.messages.length,5);assert.equal(batches[1].body.messages.length,3);assert.notEqual(batches[0].key,batches[1].key);
  }finally{
    clearTimeout(timeout);stop();global.fetch=original.fetch;
    for(const key of ['CHAT_CENTER_ENABLED','CHAT_CENTER_URL','CHAT_CENTER_LINE_TOKEN']){if(original.env[key]===undefined)delete process.env[key];else process.env[key]=original.env[key];}
  }
});
