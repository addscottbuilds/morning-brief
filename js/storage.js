// Never make reading depend on storage permissions or quota.
(() => {
  const pending = new Map();
  let warned=false;
  const warn = () => {
    if(warned)return;
    warned=true;
    const show = () => { const note = document.getElementById("save-warning"); if(note){
      note.hidden=false; note.querySelector("button")?.addEventListener("click",()=>{note.hidden=true;});
    } };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show, { once: true });
    else show();
  };
  function getItem(key) {
    if (pending.has(key)) return pending.get(key);
    try { return window.localStorage.getItem(key); }
    catch { warn(); return null; }
  }
  function setItem(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(value));
      pending.delete(key);
      return true;
    } catch {
      pending.set(key, value === null ? null : String(value));
      warn();
      return false;
    }
  }
  function list(key) {
    try { const value = JSON.parse(getItem(key)); if (Array.isArray(value)) return value; } catch {}
    return [];
  }
  window.MBStore = { getItem, setItem, removeItem: k => setItem(k, null), list };
})();
