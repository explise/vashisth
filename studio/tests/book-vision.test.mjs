import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {bookVision} from '../book-vision.mjs';
const env={BOOK_VLM_BASE_URL:'https://example.invalid/v1/',BOOK_VLM_MODEL:'vision',BOOK_VLM_API_KEY:'test-only'};
const jpeg=Buffer.from([255,216,255,217]);
async function post(vision,data=jpeg,origin='http://localhost:8321'){
 const req=Readable.from([data]);req.method='POST';
 req.headers={host:'localhost:8321',origin,'content-type':'image/jpeg'};
 return vision.handle(req,(status,body)=>({status,body}));
}
test('Book vision is opt-in, isolates credentials and rejects cross-origin, oversized and invalid input',async()=>{
 let calls=0;
 assert.equal(bookVision({...env,BOOK_VLM_API_KEY:'',SARVAM_API_KEY:'test',OPENCODE_API_KEY:'test'}).info,null);
 assert.throws(()=>bookVision({...env,BOOK_VLM_BASE_URL:'http://example.org'}));
 const adapter=bookVision(env,()=>calls++);
 assert.equal((await post(adapter,jpeg,'https://example.org')).status,403);
 assert.equal((await post(adapter,Buffer.alloc(3000001))).status,413);
 assert.equal((await post(adapter,Buffer.from('bad'))).status,400);
 assert.equal(calls,0);
});
test('Vision sends only the selected image and extraction instructions, flags incomplete readings',async()=>{
 let saved;
 const vision=bookVision(env,async(url,init)=>{
   saved={url,...init};
   return Response.json({choices:[{finish_reason:'length',message:{content:'Solve x²'}}]});
 });
 assert.deepEqual((await post(vision)).body,{text:'Solve x²',incomplete:true});
 assert.equal(saved.url,'https://example.invalid/v1/chat/completions');
 assert.equal(saved.redirect,'error');
 assert.equal(saved.headers.Authorization,'Bearer test-only');
 assert.equal(JSON.parse(saved.body).messages[1].content[1].image_url.url,'data:image/jpeg;base64,'+jpeg.toString('base64'));
 assert.deepEqual(vision.info,{model:'vision',host:'example.invalid'});
});
test('OpenCode image requests include a routing session',async()=>{
 const adapter=bookVision({...env,BOOK_VLM_BASE_URL:'https://opencode.ai/zen/go/v1'},async(url,init)=>{
   return Response.json({choices:[{message:{content:init.headers['x-opencode-session']}}]});
 });
 const first=await post(adapter);
 assert.equal(first.status,200);
 assert.equal(first.body.text,(await post(adapter)).body.text);
});

import {parseSelectionQuestion} from '../selection.mjs';
test('Numbered exercises are not Hinglish selection commands',()=>{
 assert.equal(parseSelectionQuestion('Exercise 3. Set the launch angle to 55°.'),null);
 assert.equal(parseSelectionQuestion('ise 3 karo').status,'clarify');
});
