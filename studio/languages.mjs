import {locales} from './locales.mjs';

export function setupLanguage({input,interrupt,lesson,update}){
 const get=id=>document.getElementById(id);
 const menu=get('locale'),tools=get('script-tools'),output=get('script-note');
 const convert=get('convert'),translate=get('translate'),apply=get('use-script');
 for(const [code,[native]] of Object.entries(locales)){
   menu.add(new Option(native,code));
 }
 let active,enabled=false;
 function clear(){
   active?.abort();active=null;output.textContent='';apply.hidden=true;
   translate.disabled=convert.disabled=false;
 }
 function refresh(){
   clear();
   const code=menu.value||'en-IN',row=locales[code];
   input.placeholder=row[2];input.lang=code;
   get('quiz').textContent=row[3];get('book').lastChild.nodeValue=row[4];
   get('mic').querySelector('span').textContent=row[5];
   tools.hidden=code==='en-IN'||!enabled;
 }
 menu.onchange=()=>{interrupt();refresh()};
 input.addEventListener('input',clear);
 async function run(action,text){
   clear();
   if(!text.trim()||text.length>1000){output.textContent='Enter 1–1,000 characters first.';return}
   const req=active=new AbortController();
   translate.disabled=convert.disabled=true;
   output.textContent='Working…';
   try{
     const response=await fetch('/language',{method:'POST',signal:req.signal,
       headers:{'Content-Type':'application/json'},body:JSON.stringify({text,target:menu.value,action})});
     if(!response.ok)throw Error();
     const data=await response.json();
     if(req!==active)return;
     output.textContent=data.text;output.lang=menu.value;
     if(action==='transliterate'&&data.text.length<=input.maxLength){
       apply.hidden=false;
       apply.onclick=()=>{
         if(req!==active||input.value!==text)return;
         input.value=data.text;clear();update();input.focus();
       };
     }
   }catch{if(req===active)output.textContent='Language service unavailable. Your text is unchanged.'}
   finally{if(req===active)translate.disabled=convert.disabled=false}
 }
 translate.onclick=()=>run('translate',lesson().intro);
 convert.onclick=()=>run('transliterate',input.value);
 return {clear,configure(flag){enabled=flag;refresh()}};
}
