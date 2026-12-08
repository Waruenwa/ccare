"use client";
import { Badge, Box, Button, Center, Flex, HStack, Input, Spinner, Text, Textarea, VStack } from '@chakra-ui/react';
import { MessageCircle, Paperclip, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import AppShell from '@/components/AppShell';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { isCallCenterAgent } from '@/lib/roles';

const topicLabel = value => ({ PAYMENT: 'ชำระเงิน', DOCUMENT: 'ขอเอกสาร', GENERAL: 'สอบถามทั่วไป' }[value] || value || '');
const time = value => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('th-TH', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(value)) : '';
const merge = (old, items) => Array.from(new Map([...old, ...items].map(m => [m.id, m])).values()).sort((a,b) => Date.parse(a.createdAt)-Date.parse(b.createdAt) || a.id.localeCompare(b.id));
function Message({ message: m }) {
  return <Flex justify={m.direction==='OUTBOUND'?'flex-end':'flex-start'}><Box maxW="85%">
    <Box p="3" rounded="lg" bg={m.direction==='OUTBOUND'?'green.50':'white'} borderWidth="1px" borderColor="gray.200">
      <Text whiteSpace="pre-wrap" overflowWrap="anywhere">{m.body}</Text>
      {(m.attachments||[]).map((file,i) => <Box key={i} mt="2">{file.url ? <a href={file.url} target="_blank" rel="noopener noreferrer">
        {/\.(png|jpe?g)$/i.test(file.storageKey||file.filename||'')
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={file.url} alt={file.filename||'รูปภาพ'} loading="lazy" style={{maxWidth:'100%',maxHeight:280,objectFit:'contain'}}/>
          : <Text color="blue.700">📎 {file.filename||'ไฟล์แนบ'}</Text>}
      </a> : <Text>{file.filename||'ไฟล์แนบ'}</Text>}</Box>)}
    </Box><Text fontSize="xs" color="gray.500" mt="1">{m.senderName} · {time(m.createdAt)}{m.source==='legacy'?' · ประวัติเดิม':''}{m.deliveryStatus && m.deliveryStatus!=='SENT'?` · ${m.deliveryStatus==='FAILED'?'ส่งไม่สำเร็จ':m.deliveryStatus==='UNKNOWN'?'ยังไม่ทราบผล':'รอส่ง'}`:''}</Text>
  </Box></Flex>;
}
export default function ChatCenterInbox({channel}) { return <AuthGuard><Inbox channel={channel}/></AuthGuard>; }
function Inbox({channel}) {
  const {user,logout,handleUnauthorized}=useAuth();
  const [tab,setTab]=useState('unassigned'),[page,setPage]=useState(1),[rows,setRows]=useState([]),[more,setMore]=useState(false);
  const [selected,setSelected]=useState(null),[messages,setMessages]=useState([]),[legacy,setLegacy]=useState([]);
  const [cursor,setCursor]=useState(null),[legacyCursor,setLegacyCursor]=useState(null),[draft,setDraft]=useState(''),[files,setFiles]=useState([]);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[legacyError,setLegacyError]=useState('');
  const current=useRef(null),version=useRef(0),listVersion=useRef(0),sendRequest=useRef(null);
  const requestedId=useRef(null);
  useEffect(()=>{const id=new URLSearchParams(window.location.search).get('conversationId');if(id){requestedId.current=id;setTab('me');}},[]);
  const access=isCallCenterAgent(user),canReply=selected?.identityMapped!==false&&selected?.status==='OPEN'&&selected.assignedUserId===user?.id;
  const options=useCallback(()=>({onUnauthorized:handleUnauthorized}),[handleUnauthorized]);
  const refresh=useCallback(async()=>{
    if(!access)return;
    const rev=++listVersion.current;
    try{
      const result=tab==='legacy'?await api.chatLegacyThreads(page,options()):await api.chatConversations({channel,page:String(page),assigned:tab==='closed'?'me':tab,status:tab==='closed'?'CLOSED':'OPEN'},options());
      if(rev!==listVersion.current)return;
      setRows(result.conversations);setMore(result.hasMore);
      const updated=result.conversations.find(c=>c.id===current.current?.id);
      if(updated){current.current=updated;setSelected(updated);}
      if(!current.current&&requestedId.current){const requested=result.conversations.find(c=>c.id===requestedId.current);if(requested)select(requested);}
    }catch(e){if(rev===listVersion.current)setError(e.message);}
  },[access,channel,page,tab,options]);
  useEffect(()=>{refresh();const timer=setInterval(refresh,5000);return()=>{clearInterval(timer);listVersion.current++;};},[refresh]);
  async function load(conv,before=null,initial=false){
    const rev=version.current;setLoading(true);
    try{const result=await api.chatMessages(conv.id,before,options());if(rev!==version.current)return;
      setMessages(old=>merge(initial?[]:old,result.messages));if(initial||before)setCursor(result.nextCursor);
      if(document.visibilityState==='visible')await api.chatAction(conv.id,'read',{},options());
    }catch(e){if(rev===version.current)setError(e.message);}finally{if(rev===version.current)setLoading(false);}
  }
  async function loadLegacy(conv,before=null){
    if(channel!=='ARMA')return;
    const rev=version.current;
    try{const result=conv.source==='legacy'?await api.chatLegacyThreadMessages(conv.id,before,options()):await api.chatLegacy(conv.id,before,options());if(rev!==version.current)return;
      setLegacy(old=>merge(before?old:[],result.messages));setLegacyCursor(result.nextCursor);setLegacyError('');
    }catch(e){if(rev===version.current)setLegacyError(e.message);}
  }
  useEffect(()=>{if(!selected?.id||selected.source==='legacy')return;const timer=setInterval(()=>load(current.current),3000);return()=>clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selected?.id]);
  useEffect(()=>()=>{version.current++;listVersion.current++;},[]);
  function select(conv){if(busy)return;version.current++;current.current=conv;setSelected(conv);setLoading(false);setMessages([]);setLegacy([]);setCursor(null);setLegacyCursor(null);setDraft('');setFiles([]);setError('');setLegacyError('');sendRequest.current=null;if(conv.source!=='legacy')load(conv,null,true);loadLegacy(conv);}
  async function action(name){
    if(busy||!selected)return;setBusy(true);setError('');
    try{const result=await api.chatAction(selected.id,name,{},options());
      const updated=result.conversation?.id?result.conversation:{...selected,...(name==='close'?{status:'CLOSED'}:{assignedUserId:user.id,assignedUserName:user.displayName})};
      current.current=updated;setSelected(updated);await refresh();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function upload(event){
    const picked=Array.from(event.target.files||[]);event.target.value='';if(!picked.length||!canReply||busy)return;
    if(picked.length+files.length>10||picked.some(f=>f.size>30*1024*1024||!/\.(jpe?g|png|pdf)$/i.test(f.name))){setError('JPEG/PNG/PDF สูงสุด 10 ไฟล์ ไม่เกิน 30 MB ต่อไฟล์');return;}
    setBusy(true);setError('');try{const result=await api.chatUpload(selected.id,picked,options());setFiles(old=>[...old,...result.attachments]);}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function send(){
    if(busy||!canReply||(!draft.trim()&&!files.length))return;
    const body={text:draft,attachmentNames:files.map(f=>f.storageKey)},signature=JSON.stringify([selected.id,body]);
    if(sendRequest.current?.signature!==signature)sendRequest.current={signature,id:crypto.randomUUID()};
    setBusy(true);setError('');try{
      await api.chatAction(selected.id,'messages',{...body,clientMessageId:sendRequest.current.id},options());
      setDraft('');setFiles([]);sendRequest.current=null;await load(selected);await refresh();
    }catch(e){setError(`${e.message} — กรุณาตรวจประวัติก่อนส่งซ้ำ ข้อความและรหัสส่งเดิมยังอยู่`);}finally{setBusy(false);}
  }
  return <AppShell user={user} onLogout={logout} contentProps={{overflow:'hidden'}}>{!access?<Center minH="70vh">สำหรับ Call Center เท่านั้น</Center>:<Flex h={{base:'calc(100dvh - 56px)',lg:'100dvh'}} direction={{base:'column',xl:'row'}}>
    <Flex direction="column" w={{base:'100%',xl:'340px'}} h={{base:'35%',xl:'100%'}} minH="200px" flexShrink="0" bg="white" borderRightWidth="1px" borderColor="gray.200">
      <HStack p="4" justify="space-between"><Text fontWeight="800">{channel} Inbox</Text><Button size="sm" variant="ghost" aria-label="รีเฟรช" onClick={refresh}><RefreshCw size={17}/></Button></HStack>
      <HStack p="2">{[['unassigned','รอรับ'],['me','ของฉัน'],['closed','ปิดแล้ว'],...(channel==='ARMA'?[['legacy','ประวัติเก่า']]:[])].map(([value,label])=><Button key={value} size="xs" variant={tab===value?'solid':'ghost'} colorPalette="green" onClick={()=>{version.current++;current.current=null;setSelected(null);setTab(value);setPage(1);}}>{label}</Button>)}</HStack>
      <Box overflowY="auto" flex="1">{rows.length?rows.map(conv=><Box as="button" key={conv.id} w="100%" textAlign="left" p="4" borderTopWidth="1px" borderColor="gray.100" bg={selected?.id===conv.id?'green.50':'white'} onClick={()=>select(conv)}>
        <HStack justify="space-between"><Text fontWeight="700" truncate>{conv.displayName}</Text><Badge colorPalette="green">{channel}</Badge></HStack>{conv.topic?<Text fontSize="xs" color="green.700">เรื่อง: {topicLabel(conv.topic)}</Text>:null}{conv.handoffReason?<Text fontSize="sm" fontWeight="600" truncate>{conv.handoffReason}</Text>:null}<Text fontSize="sm" color="gray.600" truncate>{conv.preview}</Text><Text fontSize="xs" color="gray.500">{time(conv.lastMessageAt)}</Text>
      </Box>):<Center p="8"><Text color="gray.500">ยังไม่มีรายการในหมวดนี้</Text></Center>}</Box>
      <HStack p="3" justify="space-between"><Button size="xs" disabled={page<=1} onClick={()=>setPage(page-1)}>ก่อนหน้า</Button><Text fontSize="xs">หน้า {page}</Text><Button size="xs" disabled={!more} onClick={()=>setPage(page+1)}>ถัดไป</Button></HStack>
    </Flex>
    <Flex direction="column" flex="1" minW="0" minH="0" bg="gray.50">
      {error?<Box role="alert" p="3" bg="red.50" color="red.700">{error}<Button size="xs" ml="2" onClick={refresh}>ลองใหม่</Button></Box>:null}
      {selected?<><HStack px="5" py="3" bg="white" justify="space-between"><Box><Text fontWeight="700">{selected.displayName}</Text>{selected.topic?<Text fontSize="xs" color="green.700">เรื่อง: {topicLabel(selected.topic)}</Text>:null}<Text fontSize="xs" color="gray.500">{selected.source==='legacy'?'ประวัติเก่า · อ่านอย่างเดียว':selected.assignedUserName||'ยังไม่มีเจ้าของงาน'} · {selected.status}</Text></Box>
        {selected.status==='OPEN'?canReply?<Button size="sm" disabled={busy} onClick={()=>action('close')}>ปิดเคส</Button>:<Button size="sm" colorPalette="green" disabled={busy||selected.identityMapped===false||Boolean(selected.assignedUserId)||selected.conversationMode!=='HUMAN'} onClick={()=>action('assign')}>รับเรื่อง</Button>:null}</HStack>
        {selected.handoffReason?<Box px="5" py="3" bg="green.50"><Text fontSize="xs" color="green.700">เรื่องที่ลูกค้าต้องการให้ช่วย</Text><Text fontSize="sm">{selected.handoffReason}</Text></Box>:null}
        <Box flex="1" overflowY="auto" p="5"><VStack align="stretch" gap="4">
          {legacyError?<Box color="red.600">{legacyError}<Button size="xs" onClick={()=>loadLegacy(selected)}>โหลดประวัติเดิมใหม่</Button></Box>:null}
          {legacyCursor?<Button size="sm" onClick={()=>loadLegacy(selected,legacyCursor)}>ประวัติเดิมก่อนหน้า</Button>:null}
          {legacy.map(m=><Message key={m.id} message={m}/>)}{legacy.length&&selected.source!=='legacy'?<Text textAlign="center" fontSize="xs" color="gray.500">ข้อความในระบบใหม่</Text>:null}
          {cursor?<Button size="sm" disabled={loading} onClick={()=>load(selected,cursor)}>โหลดข้อความก่อนหน้า</Button>:null}
          {loading&&!messages.length?<Center><Spinner size="sm"/></Center>:null}{messages.map(m=><Message key={m.id} message={m}/>)}</VStack></Box>
        {canReply?<Box p="4" bg="white">{files.map((f,i)=><HStack key={f.storageKey}><Text fontSize="sm">{f.originalFilename||f.filename}</Text><Button size="xs" disabled={busy} onClick={()=>setFiles(files.filter((_,j)=>i!==j))}>นำออก</Button></HStack>)}
          <Textarea aria-label="ข้อความตอบลูกค้า" placeholder="พิมพ์ข้อความตอบลูกค้า" value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/>
          <HStack mt="2" justify="space-between"><Box as="label" cursor="pointer"><HStack><Paperclip size={17}/><Text fontSize="sm">แนบรูป / PDF</Text></HStack><Input hidden type="file" multiple accept=".jpg,.jpeg,.png,.pdf" disabled={busy} onChange={upload}/></Box><Button colorPalette="green" loading={busy} disabled={!draft.trim()&&!files.length} onClick={send}>ส่งข้อความ</Button></HStack>
        </Box>:<Box p="4" bg="white"><Text fontSize="sm" color="gray.500">{selected.source==='legacy'?'ประวัติเก่าอ่านอย่างเดียว เมื่อลูกค้าส่งข้อความใหม่จากแอป ให้รับงานและตอบในแท็บรอรับ':selected.identityMapped===false?'ข้อมูลนี้ยังไม่ผูกกับบัญชีช่องทาง จึงยังตอบกลับไม่ได้':selected.status==='CLOSED'?'เคสนี้ปิดแล้ว':selected.conversationMode==='AI'?'บอทกำลังดูแล ลูกค้ายังไม่ได้ขอติดต่อเจ้าหน้าที่':'รับงานก่อนตอบลูกค้า'}</Text></Box>}</>:<Center flex="1"><VStack color="gray.500"><MessageCircle size={40}/><Text>เลือกรายการสนทนา {channel}</Text></VStack></Center>}
    </Flex>
  </Flex>}</AppShell>;
}
