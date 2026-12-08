const { test }=require('node:test');
const assert=require('node:assert/strict');
const {proxyLineWebhook}=require('../services/line-webhook-proxy');
test('LINE webhook proxy preserves signed bytes and fails closed when adapter is unavailable',async()=>{
  const oldFetch=global.fetch,oldFlag=process.env.CHAT_CENTER_ENABLED;
  process.env.CHAT_CENTER_ENABLED='true';
  const raw=Buffer.from('{"events":[]}');let status,payload;
  const req={body:raw,get:()=> 'signature'};
  const res={status(code){status=code;return this;},json(body){payload=body;return this;}};
  try{
    global.fetch=async(url,options)=>{assert.equal(options.body,raw);assert.equal(options.headers['x-line-signature'],'signature');return{status:200,json:async()=>({ok:true})};};
    await proxyLineWebhook(req,res,()=>assert.fail('Must not invoke legacy webhook'));
    assert.equal(status,200);assert.equal(payload.ok,true);
    global.fetch=async()=>{throw new Error('offline');};await proxyLineWebhook(req,res,()=>assert.fail());assert.equal(status,502);
  }finally{global.fetch=oldFetch;if(oldFlag===undefined)delete process.env.CHAT_CENTER_ENABLED;else process.env.CHAT_CENTER_ENABLED=oldFlag;}
});
