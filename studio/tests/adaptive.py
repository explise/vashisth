"""Browser regressions for adaptive practice, hints, reasoning, storage and clarification."""
import json, shutil
from playwright.sync_api import sync_playwright, expect

URL='http://127.0.0.1:8321/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (1360,375):
        page=browser.new_page(viewport={'width':width,'height':820})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        get=page.locator
        page.goto(URL+'#rc')
        get('#quiz').click()
        expect(get('#exercise h3')).to_contain_text('one time constant')
        get('.option').filter(has_text='37%').click()
        expect(get('.followup-question')).to_be_visible()
        q37=get('.followup-question').inner_text()
        get('.option').filter(has_text='90%').click()
        expect(get('.followup-question')).not_to_have_text(q37)
        q90=get('.followup-question').inner_text()
        assert '63%' not in q37 and '0.632' not in q37,(q37)
        assert '63%' not in q90 and '0.632' not in q90,(q90)
        get('.followup-option').filter(has_text='not sure').click()
        expect(get('.followup-feedback')).to_contain_text('neutral')
        get('.followup-option').filter(has_text='correct my reasoning').click()
        expect(get('.followup-feedback')).to_contain_text('63%')

        # Hints are progressive and withhold the final value until Explain.
        get('details.hints summary').click()
        get('.hint-controls').get_by_role('button',name='Hint',exact=True).click()
        hint1=get('.hint-box').inner_text()
        assert '63%' not in hint1 and '0.632' not in hint1,hint1
        get('.hint-controls button').filter(has_text='Another hint').click()
        hint2=get('.hint-box').inner_text()
        assert '63%' not in hint2 and '0.632' not in hint2,hint2
        get('.hint-controls button').filter(has_text='Explain').click()
        expect(get('.hint-box')).to_contain_text('63%')
        get('.hint-controls button').filter(has_text='Back to problem').click()
        expect(get('.hint-box')).to_contain_text('Back at the practice question')

        # Fresh case locks the first number and hides correctness until a reason.
        get('.fresh-case').click()
        expect(get('#exercise h3')).to_have_text('Fresh case')
        get('input.reasoning-input').fill('82')
        get('button').filter(has_text='Lock answer').click()
        expect(get('#exercise')).to_contain_text('Answer locked')
        assert 'Correct' not in get('#exercise').inner_text()
        assert 'Now judged' not in get('#exercise').inner_text()
        get('textarea.reasoning-input').fill('Because 18% is unfilled, so the remaining 82% is filled.')
        get('button').filter(has_text='Submit reason').click()
        expect(get('#exercise')).to_contain_text('result')
        expect(get('#exercise')).to_contain_text('82%')
        get('button').filter(has_text='Back to practice').click()
        expect(get('#exercise h3')).to_contain_text('one time constant')

        # Explicit device-only retention and erase.
        get('details.revision summary').click()
        expect(get('details.revision')).to_contain_text('shared device')
        get('button').filter(has_text='keep on this device').click()
        expect(get('.revision-status')).to_contain_text('Kept on this device')
        get('button').filter(has_text='Erase practice record').click()
        expect(get('.revision-list')).to_contain_text('No saved practice records')
        assert not errors,(width,errors)
        print(width,'adaptive capacitor/hints/reasoning/revision passed',flush=True)
        page.close()

    # Derivative bank, prerequisite map and evidence UI.
    page=browser.new_page(viewport={'width':375,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(URL+'#derivative');get=page.locator
    get('#quiz').click()
    get('details.derivative-practice summary').first.click()
    expect(get('.concept-map')).to_contain_text('Limiting slope')
    expect(get('.concept-map')).to_contain_text('Instantaneous velocity')
    expect(get('.derivative-evidence')).to_contain_text('0/2 first-try successes')
    get('input.derivative-answer').fill('12')
    get('button').filter(has_text='Check derivative').click()
    expect(get('.derivative-feedback')).to_contain_text('Correct')
    expect(get('.derivative-evidence')).to_contain_text('1/2 first-try successes')
    get('button').filter(has_text='Next:').click()
    expect(get('.derivative-practice')).to_contain_text('instantaneous velocity')
    assert not errors,errors
    print('derivative bank and evidence passed',flush=True)
    page.close()

    # Real server deterministic clarification flow plus local control commands.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(URL+'#flight');get=page.locator
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    expect(get('canvas')).to_be_visible()
    get('#reset').click()
    get('textarea').fill('double the speed');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('launch speed')
    expect(get('#thread article').last).to_contain_text('playback rate')
    expect(get('.clarify-option')).to_have_count(3)
    get('.clarify-option').filter(has_text='Launch speed').click()
    expect(get('[aria-label="Speed"]')).to_have_value('40')
    expect(get('[aria-label="Angle"]')).to_have_value('30')
    expect(get('#speed')).to_have_value('1')
    expect(get('#thread article').last).to_contain_text('Launch speed set to 40 m/s')
    assert not errors,errors
    print('clarification browser flow passed',flush=True)
    page.close()

    # Active attempt survives four local control turns and clears on Reset.
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(URL+'#rc');get=page.locator
    get('#quiz').click()
    get('.option').filter(has_text='37%').click()
    get('button').filter(has_text='Ask Vashisth about this answer').click()
    expect(get('textarea')).to_have_value('Why was my answer wrong?')
    captured=[]
    def tutor(route):
        body=route.request.post_data_json
        captured.append(body)
        route.fulfill(json={'revision':body['revision'],'mode':'answer','command':None,'reply':'Because 37% is the missing fraction.','evidence':'','checks':[]})
    page.route('**/ask',tutor)
    for command in ['pause','resume','pause','resume']:
        get('textarea').fill(command);get('textarea').press('Enter')
        expect(get('#send')).to_have_attribute('aria-label','Send question')
    get('textarea').fill('Why was my answer wrong?');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('missing fraction')
    body=captured[-1]
    assert '37' in body.get('attempt',{}).get('chosen',''),body
    assert body.get('attempt',{}).get('lessonId')=='rc',body
    assert '63%' not in json.dumps(body.get('attempt')),body
    assert len(captured)==1,captured
    get('#reset').click()
    get('textarea').fill('Why was my answer wrong?');get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('missing fraction')
    assert 'attempt' not in captured[-1],captured[-1]
    page.unroute('**/ask',tutor)
    assert not errors,errors
    print('active attempt detour passed',flush=True)
    page.close()
    browser.close()
