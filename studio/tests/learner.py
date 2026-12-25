"""Exercise the live shell with local mock tutor responses only."""
import os, shutil
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('VASHISTH_URL') or os.environ.get('ASTRA_URL', 'http://127.0.0.1:8321/')

def check(page):
    get = page.locator
    requests = []
    def tutor(route):
        body = route.request.post_data_json
        requests.append(body)
        result = dict(revision=body['revision'], reply='Explanation')
        if body['question'] != 'What changed?':
            result['command'] = dict(id='search', state=dict(target=16, t=.5), speed=2, play=True)
        if body['question'] == 'Late':
            get('#step').click()
        route.fulfill(json=result)

    page.route('**/ask', tutor)
    def ask(question):
        get('textarea').fill(question)
        get('textarea').press('Enter')
        expect(get('#send')).to_have_attribute('aria-label', 'Send question')

    page.goto(url+'#flight')
    expect(get('h1')).to_have_text('Projectile motion')
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    expect(get('canvas')).to_be_visible()
    get('#speed').select_option('0.5')
    get('[aria-label="Angle"]').press('ArrowRight')
    get('canvas').press('ArrowRight')
    expect(get('#summary')).to_contain_text('Stepped forward')
    expect(get('#summary')).to_contain_text('meters')
    ask('Switch')
    expect(get('h1')).to_have_text('Binary search')
    expect(get('#summary')).to_contain_text('Tutor edit. Paused')
    expect(get('#play')).to_have_attribute('aria-label','Play')
    undo = get('.receipt button')
    undo.click()
    expect(get('h1')).to_have_text('Projectile motion')
    expect(get('#speed')).to_have_value('0.5')
    expect(get('#live')).to_contain_text('Paused')
    expect(get('#thread')).to_contain_text('Undone')
    ask('What changed?')
    assert requests[-1]['state'] == requests[0]['state']
    assert 'undone' in requests[-1]['history'][-1]['reply']
    ask('Late')
    expect(get('h1')).to_have_text('Projectile motion')
    expect(undo).to_have_count(0)
    ask('Switch')
    expect(undo).to_be_visible()
    get('#time').press('End')
    expect(undo).to_have_count(0)
    expect(get('#summary')).to_contain_text('Seek complete')
    get('canvas').press('ArrowLeft')
    expect(get('#summary')).to_contain_text('Stepped back')
    get('#quiz').click()
    get('.option').filter(has_text='7').click()
    answer=get('.transfer input')
    for value in ['0','12']:
        answer.fill(value)
        answer.press('Enter')
        if value=='0':
            expect(get('#transfer-feedback')).to_contain_text('Hint')
    get('.transfer button').click()
    answer.fill('3')
    answer.press('Enter')
    expect(get('.transfer-score')).to_contain_text('First try 1/2 correct')
    expect(get('.transfer-score')).to_contain_text('After hint 1/1 correct')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (1360,375):
        page=browser.new_page(viewport=dict(width=width,height=820),reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        check(page)
        assert not errors,errors
        print(width,'undo, reduced motion, summaries and practice passed')
        page.close()
    browser.close()
