"""Headless UI checks. Only --live sends questions outside localhost."""
import sys,shutil,json
from playwright.sync_api import sync_playwright,expect
URL='http://127.0.0.1:8321/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'))
    page=b.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.set_default_timeout(4000)
    get=page.locator
    page.goto(URL)
    get('#browse').click()
    names=get('#list button').all_text_contents()
    assert len(names)==21
    get('#close').click()
    for width in (1360,360):
        page.set_viewport_size({'width':width,'height':820})
        for index,name in enumerate(names):
            get('#browse').click()
            page.get_by_role('button',name=name,exact=True).click()
            expect(get('h1')).to_have_text(name)
            if name=='Projectile motion' and get('.prediction-exit').count():
                get('.prediction-exit').click()
                expect(get('canvas')).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert get('#stats b').count()==3
            get('canvas').press('ArrowRight')
            get('canvas').press('ArrowLeft')
            get('canvas').click(position={'x':100,'y':120})
            for el in get('#params input').all():
                el.press('End')
                el.press('Home')
            for el in get('#params select').all():
                el.select_option(index=el.locator('option').count()-1)
            get('#time').press('End')
            expect(get('#play')).to_have_attribute('aria-label','Replay')
            get('#play').click()
            expect(get('#play')).to_have_attribute('aria-label','Pause')
            get('textarea').fill('pause')
            expect(get('#play')).to_have_attribute('aria-label','Play')
            get('#quiz').click()
            assert get('.option').count()==3
            for btn in get('.option').all():
                if btn.is_enabled():btn.click()
            assert get('.right').count()==1
            get('#reset').click()
            assert not errors, (name,errors)
        print(width,len(names),'passed',flush=True)
    page.set_viewport_size({'width':1280,'height':800})
    page.goto(URL+'#flight')
    get('#reset').click()
    requests=[]
    def handle(route):
        data=route.request.post_data_json
        requests.append(data)
        if len(requests)==1:
            page.keyboard.press("Escape")
            get('#step').click()
        route.fulfill(json=dict(revision=data['revision'],reply='stale' if len(requests)==1 else 'received',mode='answer',command=None))
    page.route('**/ask',handle)
    for question in ['stale','follow up']:
        get('textarea').fill(question)
        get('textarea').press('Enter')
        page.wait_for_timeout(350)
    assert len(requests)==2 and requests[1]['history']==[],requests
    expect(get('#thread article').last).to_have_text('received')
    print('stale reply excluded',flush=True)
    page.unroute('**/ask')
    if '--live' in sys.argv:
        get('#reset').click()
        for q,title in [('Switch to the unit circle and pause at 150 degrees.','Unit circle'),('अब x² का derivative दिखाओ, x=1 पर रोक दो।','The derivative')]:
            get('textarea').fill(q)
            get('textarea').press('Enter')
            expect(get('#send')).to_have_attribute('aria-label','Send question',timeout=100000)
            print(get('#thread article').last.inner_text()[:90],get('#stats').inner_text(),flush=True)
            expect(get('h1')).to_have_text(title)
    assert not errors,errors
    b.close()
