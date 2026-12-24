"""Exercise real tutor edits on a running local Studio instance with --live."""
import sys,shutil
from playwright.sync_api import sync_playwright,expect
if '--live' not in sys.argv: sys.exit('Pass --live for tutor calls')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page()
    frames=[]
    requests=[]
    def record(req):
        if req.url.endswith('/frame'):frames.append(req.post_data_json)
        if req.url.endswith('/ask'):requests.append(req.post_data_json)
    page.on('request',record)
    page.on('pageerror',lambda e:print('page error',e,flush=True))
    page.goto('http://127.0.0.1:8321/#flight')
    get=page.locator
    def ask(text):
        get('textarea').fill(text)
        get('textarea').press('Enter')
        expect(get('#send')).to_have_attribute('aria-label','Send question',timeout=100000)
        print(text,get('#thread article').last.inner_text()[:220],flush=True)
    ask('play at 0.5x')
    page.wait_for_timeout(250)
    ask('pause')
    assert not requests
    ask('resume')
    page.wait_for_timeout(200)
    ask('Set my launch angle to 55 degrees and pause at the apex.')
    assert requests[-1]['frame']['interrupted']
    assert any(f['event']=='applied' and f.get('ack') for f in frames)
    assert get('[aria-label="Angle"]').input_value()=='55'
    assert float(get('#time').input_value())==.5
    ask('What is my current speed of playback, is the animation running, and what angle am I using?')
    assert '55' in get('#thread article').last.inner_text()
    ask('Switch to sine with point A at 1, gap 0.5 and play it at half speed.')
    assert page.url.endswith('#derivative')
    assert get('[aria-label="Curve"]').input_value()=='sin'
    assert get('#speed').input_value()=='0.5'
    assert get('[aria-label="Point A"]').input_value()=='1'
    assert get('[aria-label="Initial gap"]').input_value()=='0.5'
    print([x['event'] for x in frames])
    browser.close()
