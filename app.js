'use strict';
const C=StudentCore,$=id=>document.getElementById(id),main=$('main');
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const btn=(id,label,cls='secondary')=>'<button class="button '+cls+'" id="'+id+'">'+esc(label)+'</button>';
const listen=(id,event,fn)=>$(id)?.addEventListener(event,fn);
const date=s=>s?new Date(s).toLocaleString():'Not imported';
const openStore=()=>new Promise((resolve,reject)=>{const q=indexedDB.open('StudentSchedulePWA',1);q.onupgradeneeded=()=>{q.result.createObjectStore('data');q.result.createObjectStore('photos')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
let db,students=[],grades=null,photocount=0,meta={},page='home',activeStudent=null,tab='Schedule',searchText='',moduleName='',previous=null,selected=null,working=false,scanToken=0,stream=null,photoUrls=[],toastTimer,mode='local',demoLog=[],settingsData={},swRegistration=null;
let googleSession=null,googleReady=false,pickerReady=false,tokenClient=null;
function tx(store,method,...args){return new Promise((resolve,reject)=>{const t=db.transaction(store,method==='get'||method==='getAllKeys'||method==='getAll'?'readonly':'readwrite'),q=t.objectStore(store)[method](...args);let result;q.onsuccess=()=>result=q.result;t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error||q.error);t.onabort=()=>reject(t.error||Error('Storage operation cancelled'))})}
const get=k=>tx('data','get',k),put=(k,v)=>tx('data','put',v,k);
function showToast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),6000)}
function notice(message,type=''){return '<div class="notice '+type+'" role="status">'+esc(message)+'</div>'}
function setHTML(html){for(const url of photoUrls)URL.revokeObjectURL(url);photoUrls=[];main.innerHTML=html;wirePhotos()}
function updateNet(){$('network').textContent=navigator.onLine?'Online':'Offline';$('network').classList.toggle('online',navigator.onLine)}
window.addEventListener('online',updateNet);window.addEventListener('offline',updateNet);
function stopScan(){scanToken++;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}const video=$('camera');if(video)video.srcObject=null}
function navigate(p){stopScan();page=p;window.scrollTo(0,0);render()}
function render(){if(page==='home')home();else if(page==='detail')detail();else if(page==='module')modulePage();else if(page==='settings')settings()}
function safeInitials(s){return s.name.split(/[ ,]+/).filter(Boolean).slice(0,2).map(v=>v[0]).join('')}
function avatar(s){return '<span class="avatar" data-photo="'+esc(s.studentCode)+'">'+esc(safeInitials(s))+'</span>'}
async function wirePhotos(){if(mode==='demo')return;for(const el of main.querySelectorAll('[data-photo]')){if(el.dataset.loading)continue;el.dataset.loading='1';const id=el.dataset.photo;try{const blob=await tx('photos','get',id);if(!blob||!el.isConnected)continue;const url=URL.createObjectURL(blob);photoUrls.push(url);const img=document.createElement('img');img.src=url;img.alt='Student photograph';img.className='avatar';el.replaceWith(img)}catch{}}}
function resultRows(items){if(!items.length)return '<div class="empty"><strong>No matching students</strong>Try another name or student ID.</div>';return items.map(s=>'<button class="result" data-student="'+esc(s.studentCode)+'">'+avatar(s)+'<div class="grow"><b>'+esc(s.name)+'</b><p class="subtle">Grade '+esc(s.grade)+' · '+esc(s.studentCode)+'</p></div><span class="chevron">›</span></button>').join('')}
function studentByID(id){return students.find(s=>C.code(s.studentCode)===C.code(id))}
function wireResults(container,onSelect){container.querySelectorAll('[data-student]').forEach(el=>el.addEventListener('click',()=>{const s=studentByID(el.dataset.student);if(s)onSelect(s)}));wirePhotos()}
function demoBanner(){return mode==='demo'?'<div class="demo"><b>Demo workspace:</b> fictional students and simulated entries only. Real records are not changed.</div>':''}
function home(){
 const gradeCount=grades?Object.keys(grades.records).length:0;
 setHTML('<section class="hero"><p class="eyebrow">Student services</p><h1>Find a student.</h1><p>Access schedules, contacts and marks, or record a tardy or check-out.</p><div class="metrics"><div class="metric"><strong>'+students.length+'</strong><span>Students</span></div><div class="metric"><strong>'+gradeCount+'</strong><span>With grades</span></div><div class="metric"><strong>'+photocount+'</strong><span>Photos</span></div></div></section>'+demoBanner()+'<section class="card"><h2>Student lookup</h2><div class="inputwrap"><span class="searchicon" aria-hidden="true">⌕</span><input id="search" type="search" placeholder="Search name or student ID" autocomplete="off" value="'+esc(searchText)+'" aria-label="Search students"></div><div id="results" class="results"></div>'+(!students.length?notice('No roster yet. Import the Emergency Roster Report in Settings.','warn')+'<div class="actions">'+btn('quickImport','Import roster','primary')+btn('tryDemo','Try a fictional demo')+'</div>':'')+'</section><h2 class="sectiontitle">Student entry</h2><div class="tiles"><button class="tile" id="tardy"><span class="tileicon">◷</span><span><b>Tardy Sweep</b><small>Scan or search and record a tardy.</small></span><span class="chevron">›</span></button><button class="tile" id="checkout"><span class="tileicon">⇥</span><span><b>Student Check-Out</b><small>Verify exclusions before recording departure.</small></span><span class="chevron">›</span></button></div><section class="card" style="margin-top:16px"><div class="settingrow"><div><b>Google Sheets</b><span class="subtle">'+esc(mode==='demo'?'Simulated connection':googleSession?.sheetId?'Connected · '+googleSession.email:'Not connected')+'</span></div>'+btn('goConnect','Settings')+'</div></section>');
 const field=$('search'),results=$('results');
 function update(){searchText=field.value;results.innerHTML=searchText.trim()?resultRows(C.search(students,searchText)):'<p class="subtle">Search by name or district ID.</p>';wireResults(results,s=>{activeStudent=s;tab='Schedule';navigate('detail')})}
 field.addEventListener('input',update);update();
 listen('quickImport','click',()=>$('rosterFile').click());listen('tryDemo','click',startDemo);listen('goConnect','click',()=>navigate('settings'));
 for(const [id,name] of [['tardy','tardy'],['checkout','checkOut']])listen(id,'click',()=>{moduleName=name;selected=null;previous=null;working=false;moduleStatus='';moduleStatusType='';autoScan=false;recordUncertain=false;moduleQuery='';navigate('module')});
}
function info(label,value){return '<div class="info"><label>'+esc(label)+'</label>'+esc(value||'Not listed')+'</div>'}
function contactRows(contacts){return contacts.length?contacts.map(c=>'<div class="rowitem"><div class="grow"><b>'+esc(c.name)+'</b><div class="subtle">'+esc(c.relationship)+'</div>'+String(c.phone||'').split(',').map(p=>{const n=p.replace(/[^\d+]/g,'');return /^(\+?\d{7,15})$/.test(n)?'<a class="call" href="tel:'+n+'">'+esc(p.trim())+'</a>':esc(p.trim())}).join('')+'</div></div>').join(''):'<p class="muted">No contacts listed.</p>'}
function detail(){
 const s=activeStudent;if(!s){navigate('home');return}
 let content='';
 if(tab==='Schedule')content='<section class="card"><h2>Schedule</h2>'+ (s.schedule.length?s.schedule.map(r=>'<div class="rowitem"><span class="period">'+esc(r.period)+'</span><div class="grow"><b>'+esc(r.course)+'</b><div class="subtle">'+esc(r.teacher)+(r.room?' · '+esc(r.room):'')+'</div></div></div>').join(''):'<p class="muted">No schedule found.</p>')+'</section>';
 if(tab==='Contacts')content='<section class="card"><h2>Parents / guardians</h2>'+contactRows(s.parents)+'</section><section class="card"><h2>Emergency contacts</h2>'+contactRows(s.emergencyContacts)+'</section><section class="card"><h2>Student information</h2><div class="info-grid">'+[info('Address',s.address),info('Language',s.language),info('Bus',s.bus),info('Health alert',s.healthAlert)].join('')+'</div></section>';
 if(tab==='Grades'){const records=grades?.records[s.studentCode]||[];content='<section class="card"><h2>Grades</h2>'+ (grades?'<p class="subtle">'+[grades.gradingPeriod,grades.dateRange,grades.attendanceThrough?'Attendance through '+grades.attendanceThrough:''].filter(Boolean).map(esc).join(' · ')+'</p>':'')+(records.length?records.map(r=>'<div class="rowitem"><span class="period">'+esc(r.period)+'</span><div class="grow"><b>'+esc(r.course)+'</b><div class="subtle">'+esc(r.teacher)+(r.room?' · '+esc(r.room):'')+(r.withdrawn?' · Withdrawn':'')+'</div><div class="subtle">Absences: '+esc(r.absences||'—')+' · Tardies: '+esc(r.tardies||'—')+'</div>'+(r.comment?'<p class="subtle">'+esc(r.comment)+'</p>':'')+'</div><span class="mark '+(/^[FAD]$/.test(r.mark)?r.mark:'')+'">'+esc((r.mark+r.workHabits+r.cooperation)||'—')+'</span></div>').join(''):'<p class="muted">No grades found for this student.</p>')+'<p class="footnote" style="margin-top:12px">Marks display grade, work habits and cooperation. ? = not recorded.</p></section>'}
 setHTML('<button class="back" id="back">‹ Back to search</button>'+demoBanner()+'<section class="card studenthead"><button id="photoZoom" class="photo-button" aria-label="View student photograph">'+avatar(s)+'</button><div class="grow"><h1>'+esc(s.name)+'</h1><div class="muted">Grade '+esc(s.grade)+' · '+esc(s.studentCode)+'</div>'+(s.healthAlert&&s.healthAlert.toUpperCase()!=='N'?'<p style="color:#ad3333;font-weight:700;margin:7px 0 0">Health alert: '+esc(s.healthAlert)+'</p>':'')+'</div></section><nav class="tabs" aria-label="Student sections">'+['Schedule','Contacts','Grades'].map(x=>'<button class="'+(x===tab?'active':'')+'" data-tab="'+x+'" aria-pressed="'+(x===tab)+'">'+x+'</button>').join('')+'</nav>'+content);
 listen('back','click',()=>navigate('home'));main.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;detail()});
 listen('photoZoom','click',async()=>{const blob=mode==='demo'?null:await tx('photos','get',s.studentCode);if(!blob){showToast('No photo imported for this student.');return}const url=URL.createObjectURL(blob);$('fullPhoto').src=url;$('photoDialog').showModal();$('photoDialog').addEventListener('close',()=>{URL.revokeObjectURL(url);$('fullPhoto').removeAttribute('src')},{once:true})});
}
$('closePhoto').onclick=()=>$('photoDialog').close();
let moduleStatus='',moduleStatusType='',autoScan=false,moduleQuery='',recordUncertain=false;
const header=['timestamp','StudentName','Grade','StudentID','StaffMember','Reason'];
function modulePage(){
 const title=moduleName==='tardy'?'Tardy Sweep':'Student Check-Out',connected=mode==='demo'||(googleSession?.sheetId&&sessionValid());
 const canScan=!selected&&!working;
 setHTML('<button class="back" id="back" '+(working?'disabled':'')+'>‹ Home</button>'+demoBanner()+'<h1>'+title+'</h1><p class="muted">'+(moduleName==='tardy'?'Select a student to automatically record a tardy.':'Select a student to verify live exclusions and record check-out only if cleared.')+'</p>'+(!connected?notice('Connect and authorize Google Sheets before recording. No entry will be saved without a confirmed connection.','warn')+'<div class="actions">'+btn('connectNow','Connect Google Sheets','primary')+'</div>':'<p class="subtle">Destination: '+esc(mode==='demo'?'Demo sheet':googleSession.email+' · '+googleSession.sheetId.slice(-10))+'</p>')+(moduleStatus?notice(moduleStatus,moduleStatusType):'')+
 (canScan?'<section class="card"><h2>Scan student ID</h2><div id="scanner" class="scanner"><video id="camera" playsinline muted autoplay></video><div class="scanbox barcode"><span>BARCODE</span></div><div class="scanbox qr"><span>QR CODE</span></div><div class="scanoff" id="scanoff"><span>Camera is off<br>Start scanning when ready.</span></div></div><p class="subtle">Center Code 39 or Code 128 in the upper rectangle, or a QR code in the lower square.</p><div class="actions">'+btn('startCamera',autoScan?'Restart camera':'Start camera','primary')+btn('stopCamera','Stop camera')+(previous?btn('allowPrevious','Allow previous ID again'):'')+'</div><p id="scanNote" class="subtle" aria-live="polite"></p></section><section class="card"><h2>Find a student</h2><div class="inputwrap"><span class="searchicon">⌕</span><input type="search" id="moduleSearch" autocomplete="off" placeholder="Enter name or student ID" value="'+esc(moduleQuery)+'"></div><div id="moduleResults" class="results"></div></section>':'<section class="card"><div class="studenthead">'+avatar(selected)+'<div class="grow"><h2>'+esc(selected.name)+'</h2><p class="muted">Grade '+esc(selected.grade)+' · '+esc(selected.studentCode)+'</p></div></div>'+(working?'<p><span class="spinner"></span> '+(moduleName==='checkOut'?'Checking and recording…':'Recording tardy…')+'</p>': '<div class="actions">'+(!recordUncertain&&connected?btn('retryEntry','Check / try again','primary'):'')+btn('nextStudent','Choose a different student')+'</div>')+'</section>'));
 listen('back','click',()=>{if(!working){autoScan=false;moduleQuery='';navigate('home')}});listen('connectNow','click',()=>navigate('settings'));
 if(canScan){
  const field=$('moduleSearch'),results=$('moduleResults');function update(){moduleQuery=field.value;results.innerHTML=moduleQuery.trim()?resultRows(C.search(students,moduleQuery,30)):'<p class="subtle">Matching students will appear here.</p>';wireResults(results,s=>chooseStudent(s))}
  field.addEventListener('input',update);update();
  listen('startCamera','click',()=>{autoScan=true;startCamera()});listen('stopCamera','click',()=>{autoScan=false;stopScan();$('scanoff')?.classList.remove('hidden');$('scanNote').textContent='Camera stopped.'});
  listen('allowPrevious','click',()=>{previous=null;stopScan();modulePage();if(autoScan)startCamera()});
 }else{listen('nextStudent','click',()=>{selected=null;moduleStatus='';moduleStatusType='';recordUncertain=false;moduleQuery='';modulePage();if(autoScan)startCamera()});listen('retryEntry','click',recordEntry)}
}
async function startCamera(){
 stopScan();const t=scanToken,video=$('camera'),note=$('scanNote');if(!video)return;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires HTTPS or localhost. Use manual search below.');
  let local=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
  if(t!==scanToken||page!=='module'||selected){local.getTracks().forEach(x=>x.stop());return}
  stream=local;video.srcObject=local;await video.play();if(t!==scanToken)return;$('scanoff').classList.add('hidden');note.textContent='Scanning…';
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const qrHints=new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.QR_CODE]]]);
  const linearHints=new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.CODE_39,ZXing.BarcodeFormat.CODE_128]],[ZXing.DecodeHintType.TRY_HARDER,true]]);
  const linear=new ZXing.MultiFormatReader(),qr=new ZXing.MultiFormatReader();linear.setHints(linearHints);qr.setHints(qrHints);
  function decode(reader,rect){const w=video.videoWidth,h=video.videoHeight;if(!w||!h)return null;const v=video.getBoundingClientRect();const x=(rect.left-v.left)/v.width*w,y=(rect.top-v.top)/v.height*h,rw=rect.width/v.width*w,rh=rect.height/v.height*h;
   canvas.width=Math.min(950,Math.round(rw));canvas.height=Math.max(1,Math.round(rh*(canvas.width/rw)));if(!canvas.width)return null;
   ctx.drawImage(video,x,y,rw,rh,0,0,canvas.width,canvas.height);
   try{return reader.decodeWithState(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(canvas)))).getText()}catch{return null}
  }
  function loop(){if(t!==scanToken||page!=='module'||!stream)return;const targets=[[$('scanner').querySelector('.barcode'),linear],[$('scanner').querySelector('.qr'),qr]];
   for(const [el,reader] of targets){const raw=decode(reader,el.getBoundingClientRect()),id=C.code(raw);if(!id||id===previous)continue;const matches=students.filter(s=>C.code(s.studentCode)===id);if(matches.length===1){chooseStudent(matches[0]);return}note.textContent='Scanned ID not found or ambiguous. Try another ID or manual search.'}
   setTimeout(loop,160);
  }loop();
 }catch(err){if(t===scanToken){stopScan();$('scanoff')?.classList.remove('hidden');if(note.isConnected)note.textContent='Camera unavailable: '+err.message+' Manual search remains available.'}}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopScan();if($('scanoff'))$('scanoff').classList.remove('hidden')}});
function chooseStudent(s){if(working||selected)return;if(s.studentCode===previous){moduleStatus='This student was just recorded. Use “Allow previous ID again” if another entry is intentional.';moduleStatusType='warn';stopScan();modulePage();return}stopScan();selected=s;moduleStatus='';moduleStatusType='';recordUncertain=false;modulePage();recordEntry()}
async function recordEntry(){
 if(working||!selected||recordUncertain)return;
 if(mode!=='demo'&&!navigator.onLine){moduleStatus=moduleName==='checkOut'?'Offline: cannot verify exclusions. Check-out blocked.':'Offline: tardy not recorded. Reconnect and try again.';moduleStatusType='error';modulePage();return}
 if(mode!=='demo'&&(!sessionValid()||!googleSession.sheetId)){moduleStatus='No authorized spreadsheet connection. Entry not recorded.';moduleStatusType='error';modulePage();return}
 const student=selected,dest=googleSession;working=true;moduleStatus='';modulePage();let appendStarted=false;
 try{
  if(mode==='demo'){await new Promise(r=>setTimeout(r,350));if(moduleName==='checkOut'&&student.studentCode==='DEMO-002')throw Error('Student is flagged to stay — Demo exclusion. Do not check out.');demoLog.push({module:moduleName,student:student.studentCode,time:new Date().toISOString()})}
  else{
   await validateSheet(dest.sheetId,dest.token);
   if(moduleName==='checkOut'){
    let rows;try{rows=await sheetValues(dest.sheetId,"'Exclusions'!A:B",dest.token);if(!rows.length||C.code(rows[0][0])!=='STUDENTCODE'||C.code(rows[0][1])!=='REASON')throw Error('Exclusions header must be StudentCode and Reason.')}catch(e){throw Error('Cannot verify Exclusions. Check-out blocked. '+e.message)}
    const reasons=rows.slice(1).filter(r=>C.code(r[0])===C.code(student.studentCode)).map(r=>C.clean(r[1])||'No reason provided');
    if(reasons.length)throw Error('Student flagged to stay. Do not check out. '+reasons.join('; '));
   }
   if(googleSession!==dest||!sessionValid())throw Error('Google account or spreadsheet changed. Entry not recorded.');
   appendStarted=true;
   const sheet=moduleName==='tardy'?'Tardies':'Check-Outs',path=encodeURIComponent("'"+sheet+"'!A:E");
   const result=await googleFetch('https://sheets.googleapis.com/v4/spreadsheets/'+dest.sheetId+'/values/'+path+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',dest.token,{method:'POST',body:JSON.stringify({values:[[new Date().toISOString(),student.name,student.grade,student.studentCode,dest.email]]})});
   if(result.updates?.updatedRows!==1||result.updates?.updatedColumns!==5)throw Error('Google did not confirm all five fields.');
  }
  previous=student.studentCode;selected=null;moduleQuery='';moduleStatus=(mode==='demo'?'Demo: ':'')+(moduleName==='tardy'?'Tardy recorded.':'Check-out recorded.');moduleStatusType='ok';
 }catch(e){recordUncertain=appendStarted;moduleStatus=appendStarted?'Could not confirm the save. Check the sheet before trying again to avoid duplicates. '+e.message:e.message;moduleStatusType='error'}
 finally{working=false;modulePage();if(!selected&&autoScan)startCamera()}
}
function sessionValid(){return !!googleSession?.token&&Date.now()<googleSession.expiresAt-10000}
async function googleFetch(url,token,opts={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{const response=await fetch(url,{...opts,signal:controller.signal,headers:{Authorization:'Bearer '+token,...(opts.body?{'Content-Type':'application/json'}:{})}});const data=await response.json();if(!response.ok)throw Error(data.error?.message||'Google API error '+response.status);return data}finally{clearTimeout(timer)}
}
async function sheetValues(id,range,token){const data=await googleFetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent(range),token);return data.values||[]}
async function validateSheet(id,token){const base='https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values:batchGet?';const data=await googleFetch(base+new URLSearchParams([['ranges',"'Tardies'!A1:F1"],['ranges',"'Check-Outs'!A1:F1"]]),token);
 if(data.valueRanges?.length!==2||!data.valueRanges.every(r=>JSON.stringify(r.values?.[0])===JSON.stringify(header)))throw Error('Both Tardies and Check-Outs must have the original six headers in correct order.') }
function sheetID(text){const url=new URL(text.trim());if(url.protocol!=='https:'||url.hostname!=='docs.google.com'||url.username||url.password||url.port)throw Error('Paste a valid Google Sheets URL.');const m=url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{15,})(?:\/|$)/);if(!m)throw Error('Invalid spreadsheet link.');return m[1]}
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.async=true;s.onload=res;s.onerror=()=>rej(Error('Could not load Google software. Check your network.'));document.head.appendChild(s)})}
async function prepareGoogle(){
 const client=$('clientId').value.trim(),key=$('apiKey').value.trim(),project=$('projectNo').value.trim();if(!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client)){showToast('Enter a Google Web application OAuth client ID.');return}
 settingsData={...settingsData,clientId:client,apiKey:key,projectNo:project};await put('settings',settingsData);googleSession=null;
 try{if(!window.google?.accounts?.oauth2)await loadScript('https://accounts.google.com/gsi/client');googleReady=true;settings();showToast('Google sign-in is ready. Select Authorize Google.')}catch(e){showToast(e.message)}
}
function authorizeGoogle(){
 if(!googleReady||!settingsData.clientId)return;
 try{tokenClient=google.accounts.oauth2.initTokenClient({client_id:settingsData.clientId,scope:'openid email https://www.googleapis.com/auth/drive.file',callback:async result=>{
  if(result.error){showToast('Google authorization: '+result.error);return}
  try{if(!google.accounts.oauth2.hasGrantedAllScopes(result,'https://www.googleapis.com/auth/drive.file'))throw Error('Google Drive file access was not granted.');
   const who=await googleFetch('https://www.googleapis.com/oauth2/v3/userinfo',result.access_token);
   if(!who.email||!who.email_verified)throw Error('Google did not confirm a verified account email.');
   googleSession={email:who.email,token:result.access_token,expiresAt:Date.now()+Number(result.expires_in)*1000,sheetId:null};
   if(page==='settings')settings();showToast('Google authorized. Connect or create a spreadsheet.');
  }catch(e){showToast(e.message)}
 },error_callback:e=>showToast('Google authorization interrupted: '+(e.type||'popup closed'))});tokenClient.requestAccessToken({prompt:'select_account'})}catch(e){showToast(e.message)}
}
async function connectSheet(id){if(!sessionValid())throw Error('Authorize Google again.');const dest=googleSession;await validateSheet(id,dest.token);if(googleSession!==dest||!sessionValid())throw Error('Authorization changed.');googleSession={...dest,sheetId:id};settingsData.lastSheet='https://docs.google.com/spreadsheets/d/'+id+'/edit';await put('settings',settingsData);settings();showToast('Spreadsheet connected and headers validated.')}
async function createSheet(){
 if(!sessionValid())throw Error('Authorize Google first.');if(!confirm('Create a new Google spreadsheet with Tardies, Check-Outs and Exclusions tabs?'))return;
 const dest=googleSession,rows=values=>[{values:values.map(stringValue=>({userEnteredValue:{stringValue}}))}];
 const payload={properties:{title:'Student Schedule Entries'},sheets:[...['Tardies','Check-Outs'].map(title=>({properties:{title},data:[{startRow:0,startColumn:0,rowData:rows(header)}]})),{properties:{title:'Exclusions'},data:[{startRow:0,startColumn:0,rowData:rows(['StudentCode','Reason'])}]}]};
 const result=await googleFetch('https://sheets.googleapis.com/v4/spreadsheets',dest.token,{method:'POST',body:JSON.stringify(payload)});await connectSheet(result.spreadsheetId)
}
async function pickSheet(){
 if(!sessionValid())throw Error('Authorize Google first.');if(!settingsData.apiKey||!settingsData.projectNo)throw Error('Enter a browser-restricted API key and Google Cloud project number, then prepare sign-in again.');
 if(!window.gapi)await loadScript('https://apis.google.com/js/api.js');
 if(!pickerReady){await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('Picker failed to load.')),timeout:10000,ontimeout:()=>reject(Error('Picker timed out.'))}));pickerReady=true}
 const picker=new google.picker.PickerBuilder().addView(new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS)).setOAuthToken(googleSession.token).setDeveloperKey(settingsData.apiKey).setAppId(settingsData.projectNo).setOrigin(location.origin).setCallback(async data=>{if(data.action===google.picker.Action.PICKED){try{await connectSheet(data.docs[0].id)}catch(e){showToast(e.message)}}}).build();picker.setVisible(true)
}
function settings(){
 const demo=mode==='demo',connected=sessionValid(),sheet=connected&&googleSession.sheetId;
 setHTML('<button class="back" id="back">‹ Home</button><h1>Settings</h1>'+demoBanner()+
 (demo?'<section class="card"><h2>Demo workspace</h2><p class="muted">Recorded demo entries: '+demoLog.length+'. DEMO-002 is excluded from check-out.</p>'+btn('exitDemo','Return to local workspace','primary')+'</section>':
 '<section class="card"><h2>Data on this device</h2><div class="settingrow"><div><b>Emergency roster</b><span class="subtle">'+students.length+' students · '+esc(date(meta.roster))+'</span></div>'+btn('importRoster','Import','primary')+'</div><div class="settingrow"><div><b>Teacher marks</b><span class="subtle">'+(grades?Object.keys(grades.records).length:0)+' students · '+esc(date(meta.grades))+'</span></div>'+btn('importGrades','Import','primary')+'</div><div class="settingrow"><div><b>Student photographs</b><span class="subtle">'+photocount+' photos · '+esc(date(meta.photos))+'</span></div>'+btn('importPhotos','Import','primary')+'</div><div class="actions">'+btn('importFolder','Import photo folder')+'</div><p class="footnote" style="margin-top:12px">Photos must be named with the district ID (for example, DEMO-001.jpg). Import image files or a ZIP of photos; a folder picker is also available on supporting browsers. Roster and grade imports replace their previous datasets.</p></section>'+
 '<section class="card"><h2>Google Sheets</h2><p class="subtle">Optional. Authorize with your approved staff account. The local roster, grade reports and photos are not sent to Sheets. Entry records include name, grade, student ID, time and staff email.</p>'+notice(connected?'Authorized: '+googleSession.email+(sheet?' · Spreadsheet connected':' · Select a spreadsheet'):'Not authorized. Connection is required to record live entries.',connected?'ok':'warn')+
 '<label class="field">Web OAuth client ID<input id="clientId" value="'+esc(settingsData.clientId||'')+'" placeholder="…apps.googleusercontent.com" autocomplete="off"></label><label class="field">Browser API key (optional, for Picker)<input id="apiKey" value="'+esc(settingsData.apiKey||'')+'" placeholder="Restricted to approved web origin" autocomplete="off"></label><label class="field">Cloud project number (optional, for Picker)<input id="projectNo" value="'+esc(settingsData.projectNo||'')+'" placeholder="Numeric project number" autocomplete="off"></label><div class="actions">'+btn('prepareGoogle','Prepare sign-in')+(googleReady?btn('authGoogle','Authorize Google','primary'):'')+(connected?btn('disconnect','Disconnect'):'')+'</div>'+
 (connected?'<label class="field" style="margin-top:16px">Existing spreadsheet link<input id="sheetLink" value="'+esc(settingsData.lastSheet||'')+'" placeholder="https://docs.google.com/spreadsheets/d/…" type="url"></label><div class="actions">'+btn('connectSheet','Connect existing link','primary')+btn('picker','Choose with Google Picker')+btn('createSheet','Create new spreadsheet')+'</div>'+(sheet?'<p style="margin-top:12px"><a href="https://docs.google.com/spreadsheets/d/'+esc(googleSession.sheetId)+'/edit" target="_blank" rel="noopener noreferrer">Open connected spreadsheet</a></p>':'')+'<p class="footnote" style="margin-top:12px">An existing file must be authorized to this web app. Use Google Picker if the link alone is refused. The app uses limited per-file Drive access.</p>':'')+'</section>'+
 '<section class="card"><h2>Backup & storage</h2><p class="muted">Save a passphrase-encrypted backup before removing browser data, changing devices or replacing a roster. Browser data can still be deleted. Local data is not protected by an additional in-app lock in this version.</p><div class="actions">'+btn('exportBackup','Export encrypted backup','primary')+btn('restoreBackup','Restore backup')+btn('persist','Request persistent storage')+btn('clearData','Clear local student data','danger')+'</div></section><section class="card"><h2>Test with fictional records</h2><p class="subtle">Try all screens and simulate recording without accessing Google Sheets or modifying your real roster.</p>'+btn('startDemo','Start demo')+'</section>')+
 '<section class="card"><h2>Application</h2><p class="subtle" id="offlineState">'+(swRegistration?'Offline app registration active.':'Offline app registration not confirmed yet.')+'</p><div class="actions">'+btn('checkUpdate','Check for app update')+'</div><p class="footnote" style="margin-top:12px">Student records are stored in this browser/device, not bundled into the app. On iPhone, use Safari and Add to Home Screen after deploying over HTTPS.</p></section>');
 listen('back','click',()=>navigate('home'));listen('exitDemo','click',endDemo);listen('startDemo','click',startDemo);
 listen('importRoster','click',()=>$('rosterFile').click());listen('importGrades','click',()=>$('gradesFile').click());listen('importPhotos','click',()=>$('photosFile').click());listen('importFolder','click',()=>$('photosFolder').click());listen('restoreBackup','click',()=>$('backupFile').click());
 listen('prepareGoogle','click',()=>runButton('prepareGoogle',prepareGoogle));listen('authGoogle','click',authorizeGoogle);listen('disconnect','click',()=>{googleSession=null;settings();showToast('Disconnected locally. Reauthorize to reconnect.')});
 listen('connectSheet','click',()=>runButton('connectSheet',()=>connectSheet(sheetID($('sheetLink').value))));listen('createSheet','click',()=>runButton('createSheet',createSheet));listen('picker','click',()=>runButton('picker',pickSheet));
 listen('exportBackup','click',()=>runButton('exportBackup',exportBackup));listen('persist','click',()=>runButton('persist',async()=>{if(!navigator.storage?.persist)throw Error('Persistent storage request not available. Keep a backup.');const ok=await navigator.storage.persist();showToast(ok?'Persistent storage granted. Backups are still recommended.':'Browser did not grant persistence. Keep a backup.')}));
 listen('clearData','click',()=>runButton('clearData',async()=>{if(!confirm('Delete all local student records, grades and photos? This cannot be reversed without a backup.'))return;await replaceData([],null,{},[]);await loadLocal();settings();showToast('Local student data cleared.')}));
 listen('checkUpdate','click',()=>runButton('checkUpdate',async()=>{if(!swRegistration)throw Error('Service worker is not active. Serve the app over HTTPS or localhost.');await swRegistration.update();if(swRegistration.waiting&&confirm('An update is downloaded. Apply it now?')){swRegistration.waiting.postMessage('SKIP_WAITING')}else showToast(swRegistration.installing?'An update is downloading. Check again shortly.':'Checked for updates. No waiting update detected.')}));
}
async function runButton(id,fn){const el=$(id);if(el)el.disabled=true;try{await fn()}catch(e){showToast(e.message||String(e))}finally{if(el?.isConnected)el.disabled=false}}
async function loadLocal(){students=await get('students')||[];grades=await get('grades')||null;meta=await get('meta')||{};photocount=(await tx('photos','getAllKeys')).length;settingsData=await get('settings')||{}}
function startDemo(){stopScan();mode='demo';students=[['DEMO-001','RIVERA, ALEX','10'],['DEMO-002','PATEL, JAMIE','11'],['DEMO-003','CHEN, MORGAN','9']].map(([studentCode,name,grade])=>({studentCode,name,grade,address:'Fictional address',language:'English',bus:'N',healthAlert:'N',parents:[{name:'Sample guardian',relationship:'Parent',phone:'555-010-0000'}],emergencyContacts:[],schedule:[{period:'1',course:'ENGLISH',teacher:'DEMO TEACHER',room:'A101'},{period:'2',course:'ALGEBRA',teacher:'DEMO TEACHER',room:'B202'},{period:'3',course:'SCIENCE',teacher:'DEMO TEACHER',room:'C303'}]}));grades={gradingPeriod:'Demo grading period',dateRange:'Sample',attendanceThrough:'Sample',records:Object.fromEntries(students.map(s=>[s.studentCode,[{period:'1',course:'ENGLISH',teacher:'DEMO TEACHER',room:'A101',section:'1',mark:'A',workHabits:'E',cooperation:'E',absences:'0',tardies:'1',comment:'Fictional grade.',withdrawn:false}]]))};photocount=0;meta={};demoLog=[];searchText='';navigate('home')}
async function endDemo(){mode='local';await loadLocal();searchText='';navigate('home')}
async function saveFields(fields){return new Promise((res,rej)=>{const t=db.transaction('data','readwrite'),s=t.objectStore('data');for(const [k,v] of Object.entries(fields))s.put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||Error('Import cancelled'))})}
async function importCSV(file,kind){
 if(!file||mode==='demo')return;try{const parsed=kind==='roster'?C.parseRoster(await file.text()):C.parseGrades(await file.text());
  if(!confirm('Replace '+(kind==='roster'?'the current roster with '+parsed.length+' students':'the current grades with '+Object.keys(parsed.records).length+' students')+'?'))return;
  const next={...meta,[kind]:new Date().toISOString()};await saveFields({[kind==='roster'?'students':'grades']:parsed,meta:next});meta=next;if(kind==='roster')students=parsed;else grades=parsed;searchText='';render();showToast('Import complete.');
 }catch(e){showToast('Import failed: '+e.message)}}
$('rosterFile').onchange=e=>{const f=e.target.files[0];e.target.value='';importCSV(f,'roster')};
$('gradesFile').onchange=e=>{const f=e.target.files[0];e.target.value='';importCSV(f,'grades')};
async function toJPEG(file){
 const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('Could not convert photo')),'image/jpeg',.75))}finally{URL.revokeObjectURL(url)}
}
async function importPhotos(files){
 if(mode==='demo'||!files.length)return;
 let count=0,skip=0;const ids=new Set(students.map(s=>C.code(s.studentCode)));showToast('Importing photographs…');
 async function save(file,name){const id=C.code(name.split('/').pop().replace(/\.[^.]+$/,''));if(!ids.has(id)){skip++;return}try{await tx('photos','put',await toJPEG(file),id);count++}catch{skip++}}
 for(const f of files){
  if(/\.zip$/i.test(f.name)){
   try{
    if(f.size>160*1024*1024)throw Error('ZIP is too large for mobile import. Split into smaller ZIP files.');
    let total=0;
    const archive=fflate.unzipSync(new Uint8Array(await f.arrayBuffer()),{filter(entry){const name=entry.name.split('/').pop(),id=C.code(name.replace(/\.[^.]+$/,''));if(!/\.(jpe?g|png|webp|heic)$/i.test(name)||!ids.has(id)||entry.originalSize>30*1024*1024){skip++;return false}total+=entry.originalSize;if(total>250*1024*1024)throw Error('ZIP expands to more than 250 MB; split into smaller ZIP files.');return true}});
    for(const [name,bytes] of Object.entries(archive)){const ext=name.split('.').pop().toLowerCase();await save(new Blob([bytes],{type:ext==='png'?'image/png':ext==='webp'?'image/webp':ext==='heic'?'image/heic':'image/jpeg'}),name)}
   }catch(e){skip++;showToast('ZIP import issue: '+e.message)}
  }else await save(f,f.name);
 }
 try{photocount=(await tx('photos','getAllKeys')).length;if(count){meta.photos=new Date().toISOString();await put('meta',meta)}render();showToast(count+' photo(s) saved; '+skip+' unmatched or unreadable.')}catch(err){showToast('Photo import incomplete: '+err.message)}
}
for(const id of ['photosFile','photosFolder'])$(id).onchange=e=>{const files=[...e.target.files];e.target.value='';importPhotos(files)};
function passphrase(title,info){return new Promise(resolve=>{const d=$('passwordDialog');$('passwordTitle').textContent=title;$('passwordInfo').textContent=info;$('passwordValue').value='';d.returnValue='cancel';d.showModal();d.addEventListener('close',()=>{const pass=d.returnValue==='ok'?$('passwordValue').value:null;$('passwordValue').value='';resolve(pass)},{once:true})})}
const bytesToB64=arr=>{let str='';for(let i=0;i<arr.length;i+=32768)str+=String.fromCharCode(...arr.subarray(i,i+32768));return btoa(str)};
const b64ToBytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
async function derive(pass,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function exportBackup(){
 if(!crypto.subtle)throw Error('Encrypted backup requires HTTPS or localhost.');
 const pass=await passphrase('Create encrypted backup','Use a strong passphrase at least 12 characters long. You will need it to restore this backup.');if(!pass)return;
 const confirmPass=await passphrase('Confirm passphrase','Re-enter the same passphrase.');if(confirmPass!==pass)throw Error('Passphrases did not match.');
 showToast('Encrypting backup…');const keys=await tx('photos','getAllKeys'),photos=[];
 for(const key of keys){const blob=await tx('photos','get',key);photos.push([key,bytesToB64(new Uint8Array(await blob.arrayBuffer()))])}
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),data=new TextEncoder().encode(JSON.stringify({students,grades,meta,photos}));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pass,salt),data);
 const envelope={format:'student-schedule-encrypted',version:1,salt:bytesToB64(salt),iv:bytesToB64(iv),ciphertext:bytesToB64(new Uint8Array(encrypted))};
 const url=URL.createObjectURL(new Blob([JSON.stringify(envelope)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='student-schedule-'+new Date().toISOString().slice(0,10)+'.ssbackup';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);showToast('Encrypted backup created. Save it in approved storage.');
}
async function replaceData(list,marks,m,photos){return new Promise((res,rej)=>{const t=db.transaction(['data','photos'],'readwrite'),s=t.objectStore('data'),p=t.objectStore('photos');s.put(list,'students');s.put(marks,'grades');s.put(m,'meta');p.clear();for(const [key,value] of photos)p.put(value,key);t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||Error('Restore cancelled'))})}
$('backupFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||mode==='demo')return;
 try{const envelope=JSON.parse(await f.text());if(envelope.format!=='student-schedule-encrypted'||envelope.version!==1)throw Error('Unsupported backup format.');
 const pass=await passphrase('Restore encrypted backup','Enter the passphrase used when creating the backup.');if(!pass)return;
 const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64ToBytes(envelope.iv)},await derive(pass,b64ToBytes(envelope.salt)),b64ToBytes(envelope.ciphertext));
 const data=JSON.parse(new TextDecoder().decode(decrypted));if(!Array.isArray(data.students)||!data.students.every(s=>typeof s.studentCode==='string'&&typeof s.name==='string'&&Array.isArray(s.schedule)&&Array.isArray(s.parents)&&Array.isArray(s.emergencyContacts))||!Array.isArray(data.photos))throw Error('Invalid backup contents.');
 if(!confirm('Replace all local roster, grades and photos with this backup?'))return;
 await replaceData(data.students,data.grades||null,data.meta||{},data.photos.map(([key,value])=>[key,new Blob([b64ToBytes(value)],{type:'image/jpeg'})]));await loadLocal();searchText='';render();showToast('Backup restored.');
 }catch(err){showToast('Restore failed. Check the backup and passphrase. '+err.message)}
};
$('home').onclick=()=>{if(working)return;autoScan=false;moduleQuery='';searchText='';navigate('home')};$('settings').onclick=()=>{if(working)return;autoScan=false;navigate('settings')};
async function init(){
 updateNet();try{db=await openStore();await loadLocal();home()}catch(e){setHTML('<section class="card"><h1>Local storage unavailable</h1>'+notice('Could not open IndexedDB. '+e.message,'error')+'<p>Try a normal browser window on HTTPS. The app cannot safely import records without storage.</p></section>');return}
 if('serviceWorker' in navigator){try{swRegistration=await navigator.serviceWorker.register('./sw.js');let hadController=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadController){hadController=true;return}if(!working&&confirm('The app update is active. Reload now?'))location.reload()});if(page==='settings')settings()}catch(e){console.warn('Offline shell registration failed',e.message)}}
}
init();
