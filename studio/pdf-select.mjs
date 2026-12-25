// Local text-PDF passage picker. Document bytes and unselected text stay in
// this module's closure and are never attached to a request.
export const PDF_LIMITS={maxBytes:2_000_000,maxPages:20,maxChars:20000};

function decodePdfLiteral(raw){
  let out='';
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(ch!=='\\'){out+=ch;continue;}
    i++;
    const n=raw[i];
    if(n==='n')out+='\n';else if(n==='r')out+='\r';else if(n==='t')out+='\t';
    else if(n==='b')out+='\b';else if(n==='f')out+='\f';
    else if(n==='('||n===')'||n==='\\')out+=n;
    else if(/[0-7]/.test(n)){let oct=n;while(oct.length<3&&/[0-7]/.test(raw[i+1]??''))oct+=raw[++i];out+=String.fromCharCode(parseInt(oct,8));}
    else if(n==='\n'){}
    else if(n!==undefined)out+=n;
  }
  return out;
}

function decodeHex(hex){
  const clean=hex.replace(/\s+/g,'');
  if(clean.length<2)return '';
  const bytes=new Uint8Array(clean.length/2);
  for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(clean.slice(i*2,i*2+2),16);
  if(bytes[0]===0xFE&&bytes[1]===0xFF)
    return new TextDecoder('utf-16be').decode(bytes.slice(2));
  return new TextDecoder('utf-8',{fatal:false}).decode(bytes);
}

function extractText(content){
  const lines=[];
  // Literal strings (with balanced nesting/escapes) and hex strings inside BT...ET.
  const tokens=[];
  const strRe=/\((?:\\.|[^\\()]|\((?:\\.|[^\\()])*\))*\)|<([0-9A-Fa-f\s]+)>/g;
  let m;
  while((m=strRe.exec(content))){
    if(m[0].startsWith('(')){
      const literal=m[0].slice(1,-1);
      tokens.push({type:'str',value:decodePdfLiteral(literal)});
    }else tokens.push({type:'str',value:decodeHex(m[1])});
    const after=content.slice(strRe.lastIndex,strRe.lastIndex+12);
    if(/^\s*(?:Tj|TJ|'|")/.test(after))tokens[tokens.length-1].emit=true;
  }
  // Build lines from emitted text runs; Td/TD/T* imply a visual line break.
  let current='';
  const parts=content.split(/(?=\bBT\b)/);
  for(const part of parts){
    const matches=[...part.matchAll(strRe)];
    if(!matches.length)continue;
    const line=[];
    for(const match of matches){
      const value=match[0].startsWith('(')?decodePdfLiteral(match[0].slice(1,-1)):decodeHex(match[1]);
      const after=part.slice(match.index+match[0].length,match.index+match[0].length+12);
      if(/^\s*(?:Tj|TJ|'|")/.test(after))line.push(value);
      const lineBreakNeeded=/^\s*(?:T\*|Td|TD|ET)/.test(after)||/\bET\b/.test(after);
      if(lineBreakNeeded&&line.length){lines.push(line.join('').trim());line.length=0;}
    }
    if(line.length)lines.push(line.join('').trim());
  }
  return lines.filter(Boolean).join('\n').replace(/[ \t]+\n/g,'\n').trim();
}

async function inflateBytes(bytes,filter){
  if(!filter)return bytes;
  if(!/FlateDecode/i.test(filter))throw Error('Unsupported PDF stream filter');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function extractPdfPages(input){
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input??[]);
  if(bytes.length>PDF_LIMITS.maxBytes)
    return {status:'oversized',pages:[],incomplete:true,manualEntry:true,reason:'PDF exceeds the local size limit.'};
  if(bytes.length<8)
    return {status:'unreadable',pages:[],incomplete:true,manualEntry:true,reason:'This file is not a readable PDF.'};
  const latin=new TextDecoder('latin1').decode(bytes);
  if(!latin.startsWith('%PDF-'))
    return {status:'unreadable',pages:[],incomplete:true,manualEntry:true,reason:'This file is not a PDF.'};
  if(/\/Encrypt\b/.test(latin))
    return {status:'locked',pages:[],incomplete:true,manualEntry:true,reason:'This PDF is locked or encrypted; paste the question manually.'};
  const objects=new Map();
  const objRe=/(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
  let m;
  while((m=objRe.exec(latin))){
    const id=Number(m[1]),body=m[2];
    const streamMatch=body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
    objects.set(id,{dict:streamMatch?body.slice(0,streamMatch.index):body,stream:streamMatch?streamMatch[1]:null});
  }
  const pageObjects=[...objects.entries()].filter(([,o])=>/\/Type\s*\/Page\b(?!s)/.test(o.dict));
  if(!pageObjects.length)
    return {status:'scanned',pages:[],incomplete:true,manualEntry:true,reason:'No selectable text page objects were found; use manual entry.'};
  if(pageObjects.length>PDF_LIMITS.maxPages)
    return {status:'oversized',pages:[],incomplete:true,manualEntry:true,reason:'PDF has too many pages.'};
  const pages=[];let incomplete=false;
  for(const [index,[,page]] of pageObjects.slice(0,PDF_LIMITS.maxPages).entries()){
    const ref=page.dict.match(/\/Contents\s+(\d+)\s+0\s+R/);
    let content='';
    if(ref){
      const target=objects.get(Number(ref[1]));
      if(target?.stream!==null&&target?.stream!==undefined){
        try{
          let raw=new Uint8Array(target.stream.length);
          // Re-read stream bytes from latin1 code units; fixtures avoid non-ASCII bytes in streams.
          for(let i=0;i<target.stream.length;i++)raw[i]=target.stream.charCodeAt(i)&0xff;
          const filter=(target.dict.match(/\/Filter\s*(\[[^\]]+\]|\/\w+)/)||[])[1]??'';
          const inflated=await inflateBytes(raw,filter);
          content=new TextDecoder('latin1').decode(inflated);
        }catch{incomplete=true;}
      }else incomplete=true;
    }
    const text=extractText(content).slice(0,PDF_LIMITS.maxChars);
    if(!text)incomplete=true;
    pages.push({index,pageNumber:index+1,text});
  }
  const hasText=pages.some(p=>p.text.trim().length>0);
  if(!hasText)
    return {status:'scanned',pages,incomplete:true,manualEntry:true,reason:'No extractable text was found; the page may be scanned.'};
  return {status:'ok',pages,incomplete,manualEntry:false,reason:incomplete?'Some content could not be extracted; check the selected passage.':null};
}

export async function createPdfPicker(input,{filename='worksheet.pdf'}={}){
  let bytes=input instanceof Uint8Array?input:new Uint8Array(input??[]);
  const extracted=await extractPdfPages(bytes);
  if(extracted.status!=='ok'){
    return {...extracted,filename,canSelect:false,manualEntry:true,
      selectPassage(){return {error:'manual-entry-required',reason:extracted.reason};},
      payload(){return {error:'manual-entry-required'};},
      dismiss(){bytes=null;return {dismissed:true,cleared:true};}};
  }
  let pages=extracted.pages.map(p=>({...p}));
  let chosen=null;
  let dismissed=false;
  return {
    status:'ok',filename,pages,incomplete:extracted.incomplete,canSelect:true,
    selectPage(index){if(dismissed)return {error:'dismissed'};return pages.find(p=>p.index===index)??null;},
    selectPassage({page,start=0,end=null,text=null}={}){
      if(dismissed)return {error:'dismissed'};
      const p=pages.find(x=>x.index===page);
      if(!p)return {error:'unknown-page'};
      let selected=text!==null?String(text):p.text.slice(start,end===null?undefined:end);
      selected=selected.trim();
      if(!selected)return {error:'empty-selection'};
      chosen={page,text:selected,incomplete:extracted.incomplete};
      return {ok:true,selection:chosen};
    },
    // Only reviewed passage text leaves the picker; filename, unselected text and bytes do not.
    payload(reviewedText=chosen?.text){
      if(dismissed)return {error:'dismissed'};
      if(!chosen||reviewedText!==chosen.text)return {error:'selection-must-be-reviewed'};
      return {question:chosen.text,source:{kind:'text-pdf',page:chosen.page+1,incomplete:chosen.incomplete}};
    },
    dismiss(){dismissed=true;bytes=null;pages=[];chosen=null;return {dismissed:true,cleared:true};}
  };
}
