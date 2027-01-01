(() => {
  const $ = id=>document.getElementById(id);
  function places(choose) {
    let active;
    const list=$("place-results");
    function select(place){
      active?.abort();active=null;
      list.textContent=place?"Saved "+place.name:"Using Melbourne";
      $("place-query").value="";
      choose(place);
    }
    $("clear-place").onclick=()=>select(null);
    $("place-search").onsubmit=async e=>{
      e.preventDefault();
      active?.abort();
      const request=active=new AbortController();
      list.textContent="Searching…";
      const timer=setTimeout(()=>request.abort(),6000);
      try{
        const query=encodeURIComponent($("place-query").value.trim());
        const res=await fetch("https://geocoding-api.open-meteo.com/v1/search?count=5&countryCode=AU&name="+query,{signal:request.signal});
        if(!res.ok)throw Error();
        const {results=[]}=await res.json();
        if(active!==request)return;
        list.textContent=results.length?"":"No places found.";
        for (const item of results) {
          if(!Number.isFinite(item.latitude)||!Number.isFinite(item.longitude))continue;
          const button=document.createElement("button");button.type="button";
          const name=[item.name,item.admin1,item.country_code].filter(Boolean).join(", ");
          button.textContent=name;button.onclick=()=>select({lat:item.latitude,lon:item.longitude,name,source:"saved",at:Date.now()});
          list.append(button);
        }
      }catch {if(active===request)list.textContent="Place search unavailable. Try again.";}
      finally{clearTimeout(timer);}
    };
  }
  function showSubscription(sub){
    $("push-btn").hidden=!!sub || window.Notification?.permission==="denied";
    $("push-controls").hidden=!sub;
    $("push-note").textContent=sub?"Subscribed on this device. Server registration and delivery are unconfirmed.":
      window.Notification?.permission==="denied"?"Blocked in device settings.":"No active device subscription.";
  }
  const current=async()=> (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if(navigator.serviceWorker && window.PushManager)current().then(showSubscription).catch(()=>{});
  else {
    $("push-btn").hidden=true;
    $("push-note").textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)?
      "Open the installed Home Screen app for notifications.":"Push notifications are unavailable in this browser.";
  }
  $("copy-subscription").onclick=async()=>{
    try{
      const sub=await current();
      if(!sub)return showSubscription(null);
      await navigator.clipboard.writeText(JSON.stringify(sub.toJSON()));
      $("push-note").textContent="Copied for private setup. Delivery is unconfirmed.";
    }catch{$("push-note").textContent="Clipboard unavailable. Nothing was copied.";}
  };
  $("stop-push").onclick=async()=>{
    try {
      const sub=await current();if(sub)await sub.unsubscribe();
      showSubscription(await current());
    }catch{$("push-note").textContent="Couldn’t unsubscribe. Check your device settings.";}
  };
  window.MBPreferences={places,showSubscription};
})();
