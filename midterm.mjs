export const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function dates(start){return Array.from({length:7},(_,i)=>{const d=new Date(start+'T12:00:00');d.setDate(d.getDate()+i);return key(d)})}
export const mins=t=>Number(t.split(':')[0])*60+Number(t.split(':')[1]);
export const clock=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
export function generate(tasks,days,events,prefs,now=new Date()){
 let sessions=[],breaks=[],log=[],remaining=Object.fromEntries(tasks.map(t=>[t.id,Math.max(0,t.minutes-t.completed)])), considered=0;
 for(const day of days){if(day.off){log.push(`${day.date}: day off respected.`);continue}let used=0;const occupied=events.filter(e=>e.date===day.date).map(e=>[mins(e.start),mins(e.end)]);
  for(let at=mins(day.start);at<mins(day.end);at+=5){
   if(new Date(day.date+'T'+clock(at))<now)continue;
   const choices=tasks.filter(t=>remaining[t.id]>0).flatMap(t=>{
    const duration=Math.min(prefs.focus,remaining[t.id]);const end=at+duration;
    if(end>mins(day.end)||used+duration>day.cap||new Date(day.date+'T'+clock(end))>new Date(t.due)||occupied.some(([s,e])=>at<e&&end>s))return [];
    const hours=Math.max(1,(new Date(t.due)-new Date(day.date+'T'+clock(at)))/3600000);
    const preferred=prefs.energy==='morning'?at<720:prefs.energy==='evening'?at>=1020:true;
    const score=t.priority*20+100/hours+(remaining[t.id]<=prefs.focus?8:0)+(preferred?5:0);
    return [{t,duration,end,score}];});
   considered+=choices.length;choices.sort((a,b)=>b.score-a.score);if(!choices.length)continue;
   const {t,duration,end}=choices[0];sessions.push({id:`${t.id}-${day.date}-${at}`,taskId:t.id,title:t.title,course:t.course,date:day.date,start:clock(at),end:clock(end),minutes:duration,priority:t.priority,reason:`${['','Low','Medium','High'][t.priority]} priority · due ${t.due.replace('T',' ')} · fits an open ${duration}-minute window`});remaining[t.id]-=duration;used+=duration;
   const breakEnd=Math.min(end+prefs.break,mins(day.end));if(breakEnd>end)breaks.push({date:day.date,start:clock(end),end:clock(breakEnd)});
   at=end+prefs.break-5;
  }
 }
 const unmet=tasks.filter(t=>remaining[t.id]>0).map(t=>({...t,remaining:remaining[t.id],past:new Date(t.due)<now}));
 return {sessions,breaks,unmet,log:[`Observed ${tasks.length} tasks, ${events.length} commitments, and ${days.filter(d=>d.off).length} blocked days.`,`Scored ${considered} feasible task choices.`,...log,`Placed ${sessions.length} sessions without overlapping commitments or exceeding daily study limits.`,`${unmet.reduce((n,t)=>n+t.remaining,0)} minutes remain unscheduled.`]};
}
const escape=s=>s.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
export function calendarFile(sessions){return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//StudyPilot//Planner//EN',...sessions.flatMap(s=>['BEGIN:VEVENT',`UID:${s.id}@studypilot`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').split('.')[0]}Z`,`DTSTART:${s.date.replaceAll('-','')}T${s.start.replace(':','')}00`,`DTEND:${s.date.replaceAll('-','')}T${s.end.replace(':','')}00`,`SUMMARY:${escape(s.title)}`,`DESCRIPTION:${escape(s.reason)}`,'END:VEVENT']),'END:VCALENDAR'].join('\r\n')}
