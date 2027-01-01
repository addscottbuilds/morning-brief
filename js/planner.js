// The planner is device-only. Reading an old cached preference is opt-in.
(() => {
  const key = "mb_reminders_v1";
  const get = id => document.getElementById(id);
  const read = () => MBStore.list(key).filter(x=>x && typeof x.title==="string" && typeof x.id==="string");
  function amount(input) {
    const n = input.trim();
    if (!n) return null;
    if (!/^\$?(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(n)) return NaN;
    return Number(n.replace(/[$,]/g,""));
  }
  function setup({ onChange, daysUntil }) {
    const list=get("deadline-list"),form=get("reminder-form"),status=get("reminder-status");
    const title=get("reminder-title"),date=get("reminder-date"),goal=get("reminder-goal"),value=get("reminder-value");
    let editing=null,undo=null;
    const say=msg=>{status.textContent=msg;};
    const money=n=>n.toLocaleString("en-AU",{style:"currency",currency:"AUD"});
    function write(items,msg){
      const saved=MBStore.setItem(key,JSON.stringify(items));
      say(saved?msg:"Changes are only available in this tab.");
      render();
    }
    function edit(entry){
      editing=entry||null;
      title.value=entry?.title||"";date.value=entry?.deadline||"";
      goal.value=entry?.goal??"";value.value=entry?.value??"";
      form.hidden=false; get("new-reminder").hidden=true;
      title.focus(); form.scrollIntoView({block:"nearest"});
    }
    function close(){
      editing=null;form.hidden=true;get("new-reminder").hidden=false;get("new-reminder").focus();
    }
    function render(){
      const items=read().sort((a,b)=>Number(a.done)-Number(b.done)||(a.deadline||"z").localeCompare(b.deadline||"z"));
      list.replaceChildren();
      if(!items.length)list.textContent="No reminders yet. Add a date or something to remember.";
      for(const item of items){
        const row=document.createElement("article");row.className="reminder-row";
        const label=document.createElement("label"),box=document.createElement("input");
        box.type="checkbox";box.checked=!!item.done;
        label.append(box,document.createTextNode(item.title));
        const desc=document.createElement("small");
        const days=item.deadline?daysUntil(item.deadline):null;
        const when=days==null?"No due date":days===0?"Due today":days===1?"Tomorrow":
          (days<0?"Overdue · ":"")+new Date(item.deadline+"T12:00:00").toLocaleDateString("en-AU",{dateStyle:"medium"});
        desc.textContent=[item.done?"Completed":when,item.sub,item.goal?money(item.value||0)+" of "+money(item.goal):""].filter(Boolean).join(" · ");
        const change=document.createElement("button"),remove=document.createElement("button");
        change.type=remove.type="button";change.textContent="Edit";remove.textContent="Remove";
        for(const b of [change,remove])b.setAttribute("aria-label",b.textContent+" "+item.title);
        change.onclick=()=>edit(item);
        remove.onclick=()=>{
          const current=read(),idx=current.findIndex(x=>x.id===item.id);
          if(idx<0)return render();
          undo=current.splice(idx,1)[0];get("reminder-undo").hidden=false;
          if(editing?.id===item.id)close();
          write(current,"Removed.");get("reminder-undo").focus();
        };
        box.onchange=()=>{
          const current=read(),match=current.find(x=>x.id===item.id);
          if(!match)return render();
          match.done=box.checked;write(current,match.done?"Completed.":"Restored.");
          [...list.querySelectorAll("article")].find(r=>r.dataset.id===item.id)?.querySelector("input").focus();
        };
        row.dataset.id=item.id;
        row.append(label,desc,change,remove);list.append(row);
      }
      onChange(items);
    }
    get("new-reminder").onclick=()=>edit(null);
    get("cancel-reminder").onclick=close;
    get("reminder-undo").onclick=()=>{
      const current=read();
      if(undo&&!current.some(x=>x.id===undo.id))current.push(undo);
      undo=null;get("reminder-undo").hidden=true;write(current,"Restored.");get("new-reminder").focus();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const target=amount(goal.value),spent=amount(value.value);
      if(!title.value.trim()){title.focus();return say("Enter a reminder.");}
      if(Number.isNaN(target)||target===0||Number.isNaN(spent)||(spent!==null&&!target)){
        (Number.isNaN(spent)?value:goal).focus();
        return say("Use a positive target and a non-negative amount with up to two decimal places.");
      }
      const items=read();
      if(editing && JSON.stringify(items.find(x=>x.id===editing.id))!==JSON.stringify(editing)){
        close();render();return say("This item changed elsewhere. Open it again to edit.");
      }
      const record={...editing,id:editing?.id||crypto.randomUUID(),title:title.value.trim(),deadline:date.value||null,goal:target,value:spent};
      write(editing?items.map(x=>x.id===editing.id?record:x):[...items,record],"Saved on this device.");close();
    };
    window.addEventListener("storage",e=>{if(e.key===key)render();});
    async function offerImport(){
      if(!window.caches || !(await caches.has("mb-local-migration")))return;
      const legacy=await caches.open("mb-local-migration");
      const old=await legacy.match("legacy-reminders");
      if(!old)return;
      const text=await old.text(),section=text.split("deadlines: [")[1]?.split("],")[0]||"";
      const items=[...section.matchAll(/\{([^{}]+)\}/g)].map(([,entry])=>{
        const props=Object.fromEntries([...entry.matchAll(/\b(title|deadline|sub):\s*("(?:\\.|[^"\\])*")/g)].map(m=>[m[1],JSON.parse(m[2])]));
        return {id:crypto.randomUUID(),...props};
      }).filter(x=>x.title);
      if(!items.length)return;
      const panel=get("import-reminders");
      panel.hidden=false;
      get("old-reminders").textContent=items.map(x=>x.title).join(" · ");
      panel.onclick=async e=>{
        if(e.target.tagName!=="BUTTON")return;
        if(e.target.id==="accept-import"){
          const current=read(),all=current.concat(items.filter(x=>!current.some(y=>y.title===x.title)));
          if(!MBStore.setItem(key,JSON.stringify(all)))return say("Unable to save. Try again later.");
          render();
        }
        panel.hidden=true;await caches.delete("mb-local-migration");
      };
    }
    offerImport().catch(()=>{});
    navigator.serviceWorker?.addEventListener("controllerchange",()=>offerImport().catch(()=>{}));
    return render;
  }
  globalThis.MBPlanner={setup,amount,read};
})();
