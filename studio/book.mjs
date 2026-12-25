import {createPdfPicker,PDF_LIMITS} from './pdf-select.mjs';

export function mountBook({pause,ask}){
 const open=document.getElementById('book');
 let provider=null,active=null,tutor='offline';
 open.onclick=()=>{
   pause();
   const dlg=document.getElementById('reader-template').content.firstElementChild.cloneNode(true);
   document.body.append(dlg);active=dlg;
   const get=s=>dlg.querySelector(s);
   const file=get('input'),preview=get('canvas'),pages=get('select'),draft=get('textarea');
   const read=get('.extract'),send=get('.book-send'),note=get('[role=status]');
   let image=null,version=0,controller,pdf;
   function clear(){
     version++;controller?.abort();image=null;pdf?.dismiss();pdf=null;
     preview.width=preview.height=1;preview.hidden=pages.hidden=read.hidden=true;
     pages.replaceChildren();read.disabled=false;file.disabled=false;
   }
   function check(){
     const length=draft.value.length;
     get('output').textContent=length+' / 1500';
     send.disabled=!draft.value.trim()||length>1500||tutor==='offline'||read.disabled;
   }
   function review(text,message){
     draft.value=text;note.textContent=message;check();
   }
   get('.reader-close').onclick=()=>dlg.close();
   dlg.onclose=()=>{clear();dlg.remove();if(active===dlg)active=null};
   draft.oninput=check;
   get('.recipient').textContent=tutor==='offline'?'Tutor offline. You can still review a page locally.':
      'Send shares the edited question and lesson state with '+tutor+'. Earlier chat stays out of this request.';
   pages.onchange=()=>review(pdf.pages[Number(pages.value)].text,'Check the extraction and keep only the exercise you want.');
   file.onchange=async()=>{
     const item=file.files[0];if(!item)return;
     clear();const id=version;
     review('','Opening locally…');draft.readOnly=true;
     try{
       if(item.type==='application/pdf'){
         if(item.size>PDF_LIMITS.maxBytes)throw Error('Use a text PDF under 2 MB or a cropped screenshot.');
         const parsed=await createPdfPicker(new Uint8Array(await item.arrayBuffer()));
         if(id!==version)return;
         if(!parsed.canSelect)throw Error('No readable text. Use a screenshot or paste the problem.');
         pdf=parsed;
         pdf.pages.forEach((page,i)=>pages.add(new Option('Page '+page.pageNumber,i)));
         pages.hidden=false;pages.onchange();return;
       }
       if(!['image/jpeg','image/png','image/webp'].includes(item.type)||item.size>10000000)
         throw Error('Choose a JPG, PNG or WebP under 10 MB.');
       const bitmap=await createImageBitmap(item);
       if(id!==version){bitmap.close();return}
       const lite=document.querySelector('#lite').checked;
       const factor=Math.min(1,(lite?1080:1800)/Math.max(bitmap.width,bitmap.height));
       preview.width=Math.max(1,Math.round(bitmap.width*factor));
       preview.height=Math.max(1,Math.round(bitmap.height*factor));
       const ctx=preview.getContext('2d');
       ctx.fillStyle='white';ctx.fillRect(0,0,preview.width,preview.height);
       ctx.drawImage(bitmap,0,0,preview.width,preview.height);bitmap.close();preview.hidden=false;
       const data=await new Promise(resolve=>preview.toBlob(resolve,'image/jpeg',lite ? 0.72 : 0.9));
       if(id!==version)return;
       if(!data||data.size>3000000)throw Error('Crop to a smaller exercise and try again.');
       image=data;
       if(!provider){note.textContent='Vision is not configured. Type the problem below.';return}
       note.textContent='Read image sends the entire preview to '+provider.model+' at '+provider.host+'. Check for names and IDs first.';
       read.hidden=false;
     }catch(e){if(id===version)note.textContent=e.message}
     finally{if(id===version)draft.readOnly=false}
   };
   read.onclick=async()=>{
     if(!image||read.disabled)return;
     const id=version;
     controller=new AbortController();
     file.disabled=read.disabled=draft.readOnly=true;check();note.textContent='Reading page…';
     try{
       const res=await fetch('/read-page',{method:'POST',body:image,headers:{'X-Page-Language':document.querySelector('#locale')?.value||'indic'},signal:controller.signal});
       if(!res.ok)throw Error();
       const {text,incomplete,normalized}=await res.json();
       if(id!==version)return;
       review(text,(normalized?'Degree symbol corrected. ':'')+(incomplete?'Partial reading. ':'')+'Check every sign, unit and diagram label. Remove any personal details.');
       read.hidden=true;
     }catch{if(id===version)note.textContent='Could not read the page. Retry or enter the problem yourself.'}
     finally{if(id===version){file.disabled=read.disabled=draft.readOnly=false;check()}}
   };
   send.onclick=()=>{
     check();if(send.disabled)return;
     const text=draft.value.trim();
     dlg.close();ask(text);
   };
   check();dlg.showModal();
 };
 return {configure(status){
   provider=status.bookVision;
   tutor=status.connected?(status.provider==='compatible'?'OpenAI-compatible':status.provider==='sarvam'?'Sarvam':'DeepSeek'):'offline';
   if(status.connected&&status.animation&&status.animation.provider!==status.provider)
     tutor+=' and '+(status.animation.provider==='compatible'?'OpenAI-compatible':status.animation.provider==='deepseek'?'DeepSeek':'Sarvam');
 },close(){if(active?.open)active.close()}};
}
