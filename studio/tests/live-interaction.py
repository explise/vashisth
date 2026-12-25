"""Browser checks for selection, pinned comparison, relative edits and markers."""
import json, shutil
from playwright.sync_api import sync_playwright, expect

URL='http://127.0.0.1:8321/'

def set_time(page,value):
    page.locator('#time').evaluate("(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))}",value)

def set_range(page,label,value):
    page.locator(f'[aria-label="{label}"]').evaluate("(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))}",value)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator

    # #35 selection without scrubbing, keyboard path and pointer tap.
    page.goto(URL+'#control')
    expect(get('h1')).to_have_text('Feedback step response')
    set_time(page,.25)
    expect(get('#percent')).to_have_text('25%')
    get('button').filter(has_text='Select Gain K').click()
    expect(get('#selection-status')).to_contain_text('Gain K = 5 (editable)')
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    expect(get('#percent')).to_have_text('25%')
    get('button').filter(has_text='Select Output').focus()
    page.keyboard.press('Enter')
    expect(get('#selection-status')).to_contain_text('Output = 1.139')
    expect(get('#selection-status')).to_contain_text('read-only')
    page.keyboard.press('Escape')
    expect(get('#selection-status')).to_have_text('Nothing selected')
    box=get('canvas').bounding_box()
    page.mouse.click(box['x']+box['width']*.51,box['y']+box['height']*.18)
    expect(get('#selection-status')).to_contain_text('Gain K = 5')
    expect(get('#percent')).to_have_text('25%')
    # #35 tap gain block at 18% on phone and desktop; chart scrubbing still works.
    for width in (1360,375):
        p2=browser.new_page(viewport={'width':width,'height':820})
        p2.goto(URL+'#control')
        expect(p2.locator('#percent')).to_have_text('18%')
        box=p2.locator('canvas').bounding_box()
        p2.mouse.click(box['x']+box['width']*.51,box['y']+box['height']*.18)
        expect(p2.locator('#selection-status')).to_contain_text('Gain K = 5')
        expect(p2.locator('#percent')).to_have_text('18%')
        expect(p2.locator('[aria-label="Loop gain"]')).to_have_value('5')
        p2.mouse.move(box['x']+box['width']*.3,box['y']+box['height']*.82)
        p2.mouse.down()
        p2.mouse.move(box['x']+box['width']*.7,box['y']+box['height']*.82,steps=6)
        p2.mouse.up()
        expect(p2.locator('#percent')).not_to_have_text('18%')
        p2.close()
    print('selection at 18% and chart scrub passed',flush=True)
    page.close()

    # #47 selected edit, read-only rejection, undo and missing selection.
    page=browser.new_page(viewport={'width':375,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#control')
    set_time(page,.25)
    get('button').filter(has_text='Select Gain K').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    expect(get('[aria-label="Loop gain"]')).to_have_value('1')
    expect(get('#stats')).to_contain_text('0.594')
    expect(get('#percent')).to_have_text('25%')
    expect(get('.receipt button')).to_have_count(1)
    get('.receipt button').click()
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    expect(get('#stats')).to_contain_text('1.1397')
    get('button').filter(has_text='Select Error').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('read-only')
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    get('button').filter(has_text='Clear selection').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('Select a component first')
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    assert not errors,errors
    print('selected edit and undo passed',flush=True)
    page.close()

    # #47/#35 derivative selection bar.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#derivative')
    get('button').filter(has_text='Select Point A').click()
    expect(get('#selection-status')).to_contain_text('Point A = 0.5 (editable)')
    get('button').filter(has_text='Select Point B').click()
    expect(get('#selection-status')).to_contain_text('Point B')
    assert not errors,errors
    print('derivative selection passed',flush=True)
    page.close()

    # #59 delayed selected edit cancelled by focus change, lesson switch and clear.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#control')
    set_time(page,.25)
    page.evaluate("""() => {
      const orig=window.fetch;
      window.fetch=(url,opts={})=>{
        if(String(url).includes('/ask')){
          const body=JSON.parse(opts.body);
          return new Promise((resolve,reject)=>{
            const t=setTimeout(()=>resolve(new Response(JSON.stringify({revision:body.revision,mode:'simulate',command:{id:'control',state:{gain:1,t:body.state.t},play:false},reply:'Applied',evidence:'',checks:[]}),{status:200,headers:{'Content-Type':'application/json'}})),1600);
            opts.signal?.addEventListener('abort',()=>{clearTimeout(t);reject(new DOMException('Aborted','AbortError'));});
          });
        }
        return orig(url,opts);
      };
    }""")
    get('button').filter(has_text='Select Gain K').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    page.wait_for_timeout(120)
    get('button').filter(has_text='Select Output').click()
    expect(get('#selection-status')).to_contain_text('Output')
    page.wait_for_timeout(1750)
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    expect(get('.receipt button')).to_have_count(0)
    expect(get('#thread article').last).to_contain_text('Stopped before applying changes')
    # Lesson switch cancels the pending edit too.
    get('button').filter(has_text='Select Gain K').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    page.wait_for_timeout(100)
    get('#browse').click();get('#filter').fill('binary search');get('#filter').press('Enter')
    expect(get('h1')).to_have_text('Binary search')
    page.wait_for_timeout(1750)
    expect(get('.receipt button')).to_have_count(0)
    # Clear action cancels the pending edit.
    page.goto(URL+'#control');get=page.locator
    set_time(page,.25)
    get('button').filter(has_text='Select Gain K').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    page.wait_for_timeout(100)
    get('button').filter(has_text='Clear selection').click()
    page.wait_for_timeout(1750)
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    expect(get('.receipt button')).to_have_count(0)
    assert not errors,errors
    print('selection change cancellation passed',flush=True)
    page.close()

    # #59 confirmed edit survives when only narration is interrupted.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#control')
    set_time(page,.25)
    page.evaluate("""() => {
      const orig=window.fetch;
      window.fetch=(url,opts={})=>{
        const u=String(url);
        if(u.includes('/ask')){
          const body=JSON.parse(opts.body);const enc=new TextEncoder();
          const command={id:'control',state:{gain:1,t:body.state.t},play:false};
          const stream=new ReadableStream({start(controller){
            controller.enqueue(enc.encode(JSON.stringify({ack:'test-ack',revision:body.revision,command})+'\\n'));
            const t=setTimeout(()=>{try{controller.enqueue(enc.encode(JSON.stringify({result:{revision:body.revision,mode:'simulate',command,reply:'Applied',evidence:'',checks:[]}})+'\\n'));controller.close();}catch{}},1600);
            opts.signal?.addEventListener('abort',()=>{clearTimeout(t);try{controller.error(new DOMException('Aborted','AbortError'));}catch{}});
          }});
          return Promise.resolve(new Response(stream,{status:200,headers:{'Content-Type':'application/x-ndjson'}}));
        }
        if(u.includes('/frame')){
          const b=JSON.parse(opts.body||'{}');
          if(b.event==='applied')return Promise.resolve(new Response(JSON.stringify({accepted:true,seq:b.seq}),{status:200,headers:{'Content-Type':'application/json'}}));
        }
        return orig(url,opts);
      };
    }""")
    get('button').filter(has_text='Select Gain K').click()
    get('textarea').fill('Set this to 1');get('textarea').press('Enter')
    expect(get('[aria-label="Loop gain"]')).to_have_value('1')
    expect(get('.receipt button')).to_have_count(1)
    get('button').filter(has_text='Select Output').click()
    page.wait_for_timeout(1750)
    expect(get('[aria-label="Loop gain"]')).to_have_value('1')
    expect(get('.receipt button')).to_have_count(1)
    get('.receipt button').click()
    expect(get('[aria-label="Loop gain"]')).to_have_value('5')
    assert not errors,errors
    print('confirmed edit survives narration interruption passed',flush=True)
    page.close()

    # #36 pinned baseline comparison in control and vibration.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#control')
    set_time(page,.25)
    get('#pin-baseline').click()
    expect(get('#compare-caption')).to_contain_text('gain K = 5')
    expect(get('#compare-caption')).to_contain_text('Physical time: 2 s')
    expect(get('.compare-table th')).to_have_text(['Quantity','Pinned','Live','Live − pinned'])
    set_range(page,'Loop gain',1)
    rows=get('.compare-table tbody tr')
    expect(rows).to_have_count(2)
    expect(rows.nth(0)).to_contain_text('1.1397')
    expect(rows.nth(0)).to_contain_text('0.5940')
    expect(rows.nth(0)).to_contain_text('-0.5457')
    expect(rows.nth(1)).to_contain_text('-0.1397')
    expect(rows.nth(1)).to_contain_text('0.4060')
    expect(rows.nth(1)).to_contain_text('+0.5457')
    expect(get('.compare-table thead')).to_contain_text('Pinned')
    expect(get('.compare-table thead')).to_contain_text('Live')
    set_time(page,.5)
    expect(get('#compare-caption')).to_contain_text('Physical time: 4 s')
    get('#unpin-baseline').click()
    expect(get('#compare-caption')).to_contain_text('No baseline pinned')
    expect(get('.compare-table')).to_have_count(0)
    # Deliberate replacement action.
    get('#pin-baseline').click()
    set_range(page,'Loop gain',2)
    expect(get('#pin-baseline')).to_have_text('Replace pinned baseline')
    get('#pin-baseline').click()
    expect(get('#compare-caption')).to_contain_text('gain K = 2')
    # Reset clears baseline.
    set_time(page,.25);get('#reset').click()
    expect(get('#compare-caption')).to_contain_text('No baseline pinned')
    # Vibration: paired samples share Hz, outside domain is marked unavailable.
    page.goto(URL+'#vibration');get=page.locator
    set_time(page,.2)
    get('#pin-baseline').click()
    expect(get('#compare-caption')).to_contain_text('natural frequency 5 Hz')
    set_range(page,'Damping ratio',.4)
    set_range(page,'Natural frequency',10)
    rows=get('.compare-table tbody tr')
    freq_cells=rows.nth(0).locator('td').all_text_contents()
    assert freq_cells[1]==freq_cells[2] and freq_cells[1].endswith('Hz'),freq_cells
    assert '5.0000' in freq_cells[1],freq_cells
    set_range(page,'Natural frequency',20)
    set_time(page,.5)
    expect(get('.compare-table')).to_contain_text('Unavailable')
    expect(get('.compare-note')).to_contain_text('Outside the pinned baseline domain')
    assert not errors,errors
    print('pinned baseline comparison passed',flush=True)
    page.close()

    # #68 relative edit, undo retaining baseline, Hindi what changed, ambiguous ask, unpin cancellation.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#control')
    set_time(page,.25)
    get('#pin-baseline').click()
    set_range(page,'Loop gain',1)
    get('textarea').fill('Double the current gain');get('textarea').press('Enter')
    expect(get('[aria-label="Loop gain"]')).to_have_value('2')
    expect(get('.receipt button')).to_have_count(1)
    expect(get('#compare-caption')).to_contain_text('gain K = 5')
    get('.receipt button').click()
    expect(get('[aria-label="Loop gain"]')).to_have_value('1')
    expect(get('#compare-caption')).to_contain_text('gain K = 5')
    get('textarea').fill('क्या बदला?');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('1.1397')
    expect(get('#thread article').last).to_contain_text('0.5940')
    get('textarea').fill('Double the gain');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('live gain')
    expect(get('#thread article').last).to_contain_text('baseline gain')
    expect(get('[aria-label="Loop gain"]')).to_have_value('1')
    # Unpin while a reply is pending cancels the delayed comparison reply.
    page.evaluate("""() => {
      const orig=window.fetch;
      window.fetch=(url,opts={})=>{
        if(String(url).includes('/ask')){
          return new Promise((resolve,reject)=>{
            const t=setTimeout(()=>resolve(new Response(JSON.stringify({revision:JSON.parse(opts.body).revision,mode:'answer',command:null,reply:'STALE COMPARISON',evidence:'',checks:[]}),{status:200,headers:{'Content-Type':'application/json'}})),1600);
            opts.signal?.addEventListener('abort',()=>{clearTimeout(t);reject(new DOMException('Aborted','AbortError'));});
          });
        }
        return orig(url,opts);
      };
    }""")
    get('textarea').fill('What changed?');get('textarea').press('Enter')
    page.wait_for_timeout(100)
    get('#unpin-baseline').click()
    expect(get('#compare-caption')).to_contain_text('No baseline pinned')
    page.wait_for_timeout(1750)
    assert 'STALE COMPARISON' not in get('#thread').inner_text()
    expect(get('.compare-table')).to_have_count(0)
    assert not errors,errors
    print('relative edit and unpin cancellation passed',flush=True)
    page.close()

    # #48 marker: preserves exact model moment through seek/resize, requires explicit restore.
    for width in (1360,375):
        page=browser.new_page(viewport={'width':width,'height':820})
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        get=page.locator
        page.goto(URL+'#control')
        set_time(page,.25)
        get('button').filter(has_text='Mark graph point').click()
        expect(get('#marker-status')).to_contain_text('Output 1.1397')
        expect(get('#marker-status')).to_contain_text('2 s')
        expect(get('#marker-status')).to_contain_text('Loop gain = 5')
        set_time(page,.75)
        page.set_viewport_size({'width':375 if width==1360 else 1360,'height':820})
        page.wait_for_timeout(150)
        before_chat=get('#thread article').count()
        get('button').filter(has_text='Return to mark').click()
        expect(get('#time')).to_have_value('0.25')
        expect(get('[aria-label="Loop gain"]')).to_have_value('5')
        expect(get('#percent')).to_have_text('25%')
        assert get('#thread article').count()==before_chat
        set_range(page,'Loop gain',3)
        set_time(page,.5)
        get('button').filter(has_text='Return to mark').click()
        expect(get('#mark-confirm')).to_be_visible()
        expect(get('#mark-confirm')).to_contain_text('marked 5')
        expect(get('#mark-confirm')).to_contain_text('current 3')
        get('#mark-confirm button').filter(has_text='Cancel').click()
        expect(get('[aria-label="Loop gain"]')).to_have_value('3')
        expect(get('#time')).to_have_value('0.5')
        get('button').filter(has_text='Return to mark').click()
        get('#mark-confirm button').filter(has_text='Restore marked values').click()
        expect(get('[aria-label="Loop gain"]')).to_have_value('5')
        expect(get('#time')).to_have_value('0.25')
        get('#reset').click()
        expect(get('#marker-status')).to_contain_text('No marker set')
        assert not errors,(width,errors)
        print(width,'marker restore and resize passed',flush=True)
        page.close()
    browser.close()
