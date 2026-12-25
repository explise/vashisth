"""Studio interaction regressions. Run against localhost with all /ask calls mocked."""
import shutil
from playwright.sync_api import expect, sync_playwright

URL = 'http://127.0.0.1:8321/'


def playback_and_drafts(page):
    get = page.locator
    draft, time = get('textarea'), get('#time')
    get('#play').click()
    draft.fill('यहाँ क्या हो रहा है?')
    paused = time.input_value()
    get('#speed').select_option('0.5')
    expect(get('#play')).to_have_attribute('aria-label', 'Play')
    expect(time).to_have_value(paused)
    get('#play').click()
    expect(get('#live')).to_contain_text('Playing · 0.5×')
    expect(time).not_to_have_value(paused)
    get('#play').click()

    requests = []

    def tutor(route):
        data = route.request.post_data_json
        requests.append(data['question'])
        if len(requests) == 1:
            route.fulfill(status=502, json={'error': 'Injected failure'})
        else:
            route.fulfill(json={'revision': data['revision'], 'reply': 'Recovered'})

    page.route('**/ask', tutor)
    suggestion = get('#ideas button').first
    question = suggestion.inner_text()
    suggestion.click()
    retry = page.get_by_role('button', name='Retry')
    expect(retry).to_be_visible()
    expect(draft).to_have_value('यहाँ क्या हो रहा है?')
    draft.fill('An unrelated second draft')
    retry.click()
    expect(get('#thread article').last).to_have_text('Recovered')
    expect(draft).to_have_value('An unrelated second draft')
    assert requests == [question, question]
    draft.press('Enter')
    expect(draft).to_have_value('')
    expect(get('#thread article').last).to_have_text('Recovered')
    assert requests[-1] == 'An unrelated second draft'
    page.unroute('**/ask', tutor)


def navigation_and_progress(page):
    get = page.locator

    def choose(title):
        get('#browse').click()
        page.get_by_role('button', name=title, exact=True).click()
        expect(get('h1')).to_have_text(title)

    get('#browse').click()
    get('#filter').fill('unit circle')
    get('#filter').press('Enter')
    expect(get('h1')).to_have_text('Unit circle')
    expect(get('canvas')).to_be_focused()
    expect(get('dialog')).to_be_hidden()
    get('#browse').click()
    page.keyboard.press('Escape')
    expect(get('dialog')).to_be_hidden()

    choose('The derivative')
    choose('Binary search')
    get('#reset').click()
    get('textarea').fill('pause at 99.9%')
    get('textarea').press('Enter')
    expect(get('#stats b').last).to_have_text('Go right')
    expect(get('#percent')).not_to_have_text('100%')
    expect(get('#thread article').last).to_contain_text(get('#percent').inner_text())
    get('#step').click()
    expect(get('#stats b').last).to_have_text('Index 6')
    expect(get('#percent')).to_have_text('100%')
    page.go_back()
    expect(get('h1')).to_have_text('The derivative')
    page.go_forward()
    expect(get('h1')).to_have_text('Binary search')

    get('#quiz').click()
    for button in get('.option').all():
        if button.is_enabled():
            button.click()
    page.get_by_role('button', name='Explore next lesson').click()
    expect(get('h1')).not_to_have_text('Binary search')
    page.go_back()
    expect(get('h1')).to_have_text('Binary search')

    choose('Sampling distribution')
    get('#time').press('End')
    get('#back').click()
    expect(get('#stats b').first).to_have_text('799')
    expect(get('#percent')).not_to_have_text('100%')
    get('#step').click()
    expect(get('#stats b').first).to_have_text('800')
    expect(get('#percent')).to_have_text('100%')


def touch(page):
    client = page.context.new_cdp_session(page)

    def swipe(dx, dy):
        for i in range(9):
            client.send('Input.dispatchTouchEvent', {
                'type': 'touchMove' if i else 'touchStart',
                'touchPoints': [{'x': 334 + dx*i/8, 'y': 280 + dy*i/8}],
            })
            page.wait_for_timeout(32)  # pace the gesture across compositor frames
        client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

    time = page.locator('#time')
    initial = time.input_value()
    assert page.evaluate('document.elementFromPoint(334,280).tagName') == 'CANVAS'
    swipe(200, 0)
    expect(time).not_to_have_value(initial)
    assert page.evaluate('scrollY') == 0
    scrubbed = time.input_value()
    swipe(0, -230)
    page.wait_for_function('scrollY > 0')
    expect(time).to_have_value(scrubbed)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    for width, height in [(1360, 820), (375, 812), (667, 320)]:
        mobile = width < 880
        page = browser.new_page(viewport=dict(width=width, height=height),
                                has_touch=mobile, is_mobile=mobile)
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.context.route('**/ask', lambda route: route.abort())
        page.goto(URL + '#flight')
        expect(page.locator('h1')).to_have_text('Projectile motion')
        if page.locator('.prediction-exit').count(): page.locator('.prediction-exit').click()
        expect(page.locator('canvas')).to_be_visible()
        if height == 320:
            touch(page)
        else:
            playback_and_drafts(page)
            navigation_and_progress(page)
        assert not errors, errors
        print(width, 'interaction checks passed', flush=True)
        page.close()
    browser.close()
