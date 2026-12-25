"""Isolated speech rehearsal. Fake microphone, intercepted transcript, no provider requests."""
from playwright.sync_api import sync_playwright, expect
import os,shutil
url=os.environ['VASHISTH_URL']+'studies/voice.html'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
        args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    for w in (375,1360):
        page=browser.new_page(viewport={'width':w,'height':820})
        page.set_default_timeout(4500)
        errors=[]; audio=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def intercept(route):
            if route.request.method=='GET':
                route.fulfill(json={'enabled':True})
            else:
                audio.append(len(route.request.post_data_buffer or b''))
                route.fulfill(json={'transcript':'५५ डिग्री'})
        page.route('**/study-speech',intercept)
        page.goto(url+'?mode=spoken&set=B&lang=hinglish')
        page.click('#start')
        expect(page.locator('#stop')).to_be_visible()
        page.click('#cancel')
        assert not audio
        page.click('#start')
        expect(page.locator('#stop')).to_be_visible()
        page.wait_for_timeout(400)
        page.click('#stop')
        expect(page.locator('#draft')).to_have_value('45 डिग्री')
        assert len(audio)==1 and audio[0]>0
        page.click('#apply')
        expect(page.locator('canvas')).to_be_hidden()
        page.fill('#draft','55')
        page.click('#apply')
        expect(page.locator('[role=status]')).to_contain_text('13.68 m')
        page.goto(url+'?mode=typed&set=A')
        page.click('#start')
        page.fill('#draft','35')
        page.click('#apply')
        expect(page.locator('canvas')).to_be_visible()
        assert len(audio)==1 and not errors,errors
        print(w,'cancel, review, correction and typed comparison passed')
    browser.close()
