const {test}=require('node:test');
const assert=require('node:assert/strict');
test('competing LINE case claims cannot overwrite the first owner',async()=>{
  const db=require('../config/db'),original=db.getPrisma;
  const path=require.resolve('../model/conversation.model'),cached=require.cache[path];
  const row={id:1n,status:'OPEN',assignedUserId:null,lineContact:{lineUserId:'line-test',displayName:'Test'},messages:[],createdAt:new Date(),lastMessageAt:new Date()};
  db.getPrisma=()=>({conversation:{
    findFirst:async()=>({...row}),
    updateMany:async({where,data})=>{assert.equal(where.status,'OPEN');assert.ok(where.OR);if(row.status!=='OPEN'||(row.assignedUserId&&row.assignedUserId!==data.assignedUserId))return{count:0};Object.assign(row,data);return{count:1};},
    findUnique:async()=>({...row}),
  }});
  delete require.cache[path];
  try{
    const model=require('../model/conversation.model');
    const results=await Promise.allSettled([
      model.assignOpenConversationToUser('line-test',{id:'agent-1',displayName:'One'}),
      model.assignOpenConversationToUser('line-test',{id:'agent-2',displayName:'Two'}),
    ]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected').reason.statusCode,409);
  }finally{db.getPrisma=original;if(cached)require.cache[path]=cached;else delete require.cache[path];}
});
