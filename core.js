(function(g){
'use strict';
const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
const code=s=>String(s??'').trim().toUpperCase();
function parseCSV(input){
 const text=String(input).replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else quoted=false}else field+=c}
  else if(c==='"'&&field==='')quoted=true;
  else if(c===','){row.push(field);field=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=''}
  else field+=c;
 }
 if(quoted)throw Error('The CSV contains an unfinished quoted field.');
 if(field||row.length){row.push(field);rows.push(row)}
 return rows;
}
function getTable(text,required){
 const rows=parseCSV(text),idx=rows.findIndex(r=>required.every(k=>r.includes(k)));
 if(idx<0)throw Error('Incorrect CSV format. Required fields: '+required.join(', '));
 const cols=new Map(rows[idx].map((v,i)=>[v,i]));
 return {meta:rows.slice(0,idx),rows:rows.slice(idx+1),get:(r,k)=>r[cols.get(k)]??''};
}
function parseRoster(text){
 const t=getTable(text,['StudentCode','StudentName1','GradeLevelID','Schdule','Parent_Guardian1','EMERGENCYCONTACTNAME1']),map=new Map();
 for(const r of t.rows){const val=k=>clean(t.get(r,k)),id=code(val('StudentCode'));if(!id||id==='STUDENTCODE')continue;
  const d=map.get(id)||{studentCode:id,name:'',grade:'',address:'',language:'',bus:'',healthAlert:'',parents:[],emergencyContacts:[],schedule:[]};
  for(const [k,col] of Object.entries({name:'StudentName1',grade:'GradeLevelID',address:'Address',language:'Language',bus:'BUS',healthAlert:'HealthAlert'}))if(val(col))d[k]=val(col);
  if(!d.schedule.length)d.schedule=String(t.get(r,'Schdule')).split(';').map(s=>clean(s).split(' - ')).filter(p=>p.length>=3).map(p=>({period:p[0],course:p.length===3?p[1]:p.slice(1,-2).join(' - '),teacher:p.length===3?p[2]:p.at(-2),room:p.length===3?'':p.at(-1)}));
  function push(arr,c){if(c.name&&!arr.some(a=>a.name===c.name&&a.relationship===c.relationship&&a.phone===c.phone))arr.push(c)}
  if(val('RelationshipType1').toLowerCase()==='parent')push(d.parents,{name:val('Parent_Guardian1'),relationship:val('RelationshipType1'),phone:val('ParentPhone')});
  push(d.emergencyContacts,{name:val('EMERGENCYCONTACTNAME1'),relationship:val('EMERelationshipType'),phone:val('EMERGENCYPHONE')});map.set(id,d);
 }
 if(!map.size)throw Error('No students were found in this roster.');
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function parseGrades(text){
 const t=getTable(text,['StudentCode','StudentName','Period','AbbreviatedCourseName','Textbox31','WH','CO']),records=Object.create(null);
 let gradingPeriod='',dateRange='',attendanceThrough='';
 for(const r of t.meta)for(const c of r)if(c.startsWith('Grading Period(s):'))gradingPeriod=c.slice('Grading Period(s):'.length).trim();
 for(const r of t.rows){const val=k=>String(t.get(r,k)).trim(),id=code(val('StudentCode'));if(!id||id==='STUDENTCODE')continue;
  dateRange ||= val('Textbox13');attendanceThrough ||= val('Textbox132').replace('ABS/TDY Thru:','').trim();
  (records[id]||=[]).push({period:val('Period'),course:val('AbbreviatedCourseName'),section:val('Crs_Sec'),room:val('Room'),teacher:val('TeacherName').replace(/\s+\d+$/,''),mark:val('Textbox31'),workHabits:val('WH'),cooperation:val('CO'),absences:val('ABS'),tardies:val('Tardy'),comment:val('Comments'),withdrawn:val('StudentName').endsWith('*')});
 }
 if(!Object.keys(records).length)throw Error('No grade records were found.');
 for(const a of Object.values(records))a.sort((a,b)=>a.period.localeCompare(b.period,undefined,{numeric:true}));
 return {gradingPeriod,dateRange,attendanceThrough,records};
}
function search(students,query,limit=200){
 const q=String(query??'').trim().toLowerCase();if(!q)return [];
 return students.map(s=>({s,k:(s.name+' '+s.studentCode).toLowerCase()})).filter(o=>o.k.includes(q)).sort((a,b)=>Number(!(a.k.startsWith(q)||a.k.includes(' '+q)||a.k.includes(','+q)))-Number(!(b.k.startsWith(q)||b.k.includes(' '+q)||b.k.includes(','+q)))||a.s.name.localeCompare(b.s.name)).slice(0,limit).map(o=>o.s);
}
g.StudentCore={clean,code,parseCSV,parseRoster,parseGrades,search};
if(typeof module!=='undefined')module.exports=g.StudentCore;
})(globalThis);
