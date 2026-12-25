"""Offline browser verification for the prediction pilot and range assessment."""
import json, shutil
from playwright.sync_api import sync_playwright, expect

URL='http://127.0.0.1:8321/'

def aria_tree(page):
    try:
        return page.locator('body').aria_snapshot()
    except Exception as exc:
        return ''

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    # #21/#23 all three choices at both widths, no early cue, keyboard and language.
    for width in (1360,375):
        for choice,label in [('30','30°'),('60','60°'),('equal','Equal horizontal distance')]:
            page=browser.new_page(viewport={'width':width,'height':820})
            errors=[];asks=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('request',lambda r: asks.append(r.url) if '/ask' in r.url else None)
            page.route('**/ask',lambda route: route.abort())
            get=page.locator
            page.goto(URL+'#flight')
            expect(get('#prediction-panel')).to_be_visible()
            expect(get('#prediction-heading')).to_have_text('Predict before you play')
            panel_text=get('#prediction-panel').inner_text()
            assert '20 m/s' in panel_text and '9.81 m/s²' in panel_text
            assert '35.31' not in panel_text and 'longer flight' not in panel_text
            assert get('#stats').is_hidden() and get('.stage').is_hidden()
            assert get('aside').is_hidden() and get('#formula').is_hidden()
            assert get('textarea').is_disabled()
            assert get('input[name="pilot-choice"]:checked').count()==0
            assert get('.prediction-submit').is_disabled()
            tree=aria_tree(page)
            assert '35.31' not in tree and 'horizontal speed is lower' not in tree and 'Both 30' not in tree,tree[:800]
            # Keyboard: focus first radio, choose with Space, move with ArrowRight.
            first=get('input[name="pilot-choice"][value="30"]')
            first.focus()
            page.keyboard.press('Space')
            expect(get('#prediction-status')).to_contain_text('Selected choice: 30°')
            assert '35.31' not in get('#prediction-panel').inner_text()
            page.keyboard.press('ArrowRight')
            expect(get('input[name="pilot-choice"][value="60"]')).to_be_checked()
            expect(get('#prediction-status')).to_contain_text('Selected choice: 60°')
            # Select the requested choice explicitly and submit via keyboard.
            target=get(f'input[name="pilot-choice"][value="{choice}"]')
            target.check()
            expect(get('.prediction-submit')).to_be_enabled()
            get('.prediction-submit').focus()
            page.keyboard.press('Enter')
            expect(get('#prediction-heading')).to_have_text('Reveal')
            expect(get('.prediction-reveal')).to_contain_text('35.31 m')
            expect(get('.prediction-reveal')).to_contain_text('longer')
            expect(get('.prediction-reveal')).to_contain_text('horizontal speed is lower')
            expect(get('.prediction-choice-locked')).to_contain_text(label)
            expect(get('#prediction-status')).to_contain_text('Prediction locked')
            assert get('#prediction-language').count()==1
            # Reset during the activity must not overwrite the locked first choice.
            locked_text=get('.prediction-choice-locked').inner_text()
            get('#reset').click()
            expect(get('.prediction-choice-locked')).to_have_text(locked_text)
            expect(get('#prediction-heading')).to_have_text('Reveal')
            # Language switch localizes the same locked state and reveal.
            if width==375:
                get('#prediction-language').select_option('hi')
                expect(get('#prediction-panel')).to_contain_text('35.31 m')
                expect(get('#prediction-panel')).to_contain_text('अधिक देर')
                expect(get('.prediction-choice-locked')).to_contain_text('आपका विकल्प')
                get('#prediction-language').select_option('hinglish')
                expect(get('#prediction-panel')).to_contain_text('35.31 m')
                expect(get('#prediction-panel')).to_contain_text('zyada der')
            get('.prediction-continue').click()
            expect(get('.stage')).to_be_visible()
            expect(get('#stats')).to_be_visible()
            expect(get('aside')).to_be_visible()
            expect(get('#formula')).to_contain_text('R = v₀² sin(2θ) / g')
            # Ordinary lesson exploration still works after the activity.
            get('#time').press('End')
            expect(get('#percent')).to_have_text('100%')
            assert not asks,asks
            assert not errors,errors
            page.close()
            print(width,choice,'pilot passed',flush=True)

    # #22/#26 assessment set A then follow-up set B at both widths and all languages.
    titles={'en':'Equal or unequal ranges?','hi':'दूरी बराबर है या अलग?','hinglish':'Ranges equal hain ya alag?'}
    score_text={(lang,n):(
      f'{n} of 2 correct' if lang=='en' else
      f'2 में से {n} सही' if lang=='hi' else
      f'2 mein se {n} sahi') for lang in ('en','hi','hinglish') for n in (1,2)}
    sep_word={'en':'separate','hi':'सेट','hinglish':'alag'}
    for width in (1360,375):
      for language in ('en','hi','hinglish'):
        page=browser.new_page(viewport={'width':width,'height':820})
        errors=[];asks=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r: asks.append(r.url) if '/ask' in r.url else None)
        page.route('**/ask',lambda route: route.abort())
        get=page.locator
        page.goto(URL+'#flight')
        get('.prediction-exit').click()
        expect(get('.stage')).to_be_visible()
        assert get('textarea').is_enabled()
        get('.open-range-check').click()
        expect(get('#prediction-heading')).to_have_text('Equal or unequal ranges?')
        expect(get('#prediction-panel')).to_contain_text('20 m/s')
        if language!='en':
            get('#prediction-language').select_option(language)
            expect(get('#prediction-heading')).to_have_text(titles[language])
            expect(get('#prediction-panel')).to_contain_text('20 m/s')
        get('.assessment-start').click()
        expect(get('.assessment-item')).to_have_count(2)
        # Item order may vary; lock one explicit choice per item without feedback.
        items=get('.assessment-item input[type=radio]')
        for item_idx in range(2):
            options=get(f'.assessment-item').nth(item_idx).locator('input[type=radio]')
            label=get('.assessment-item').nth(item_idx).inner_text()
            if '25°' in label or '20°' in label:
                # Unequal item: choose equal deliberately to test scoring later.
                text=options.evaluate_all("els=>els.map(e=>e.value)")
                # value equal is present; choose it.
                get(f'.assessment-item').nth(item_idx).locator('input[value="equal"]').check()
            else:
                get('.assessment-item').nth(item_idx).locator('input[value="a"]').check()
            assert get('#prediction-panel').inner_text().count('31.24')==0
        expect(get('.assessment-reveal')).to_be_enabled()
        assert '38.32' not in get('#prediction-panel').inner_text()
        assert '31.24' not in get('#prediction-panel').inner_text()
        get('.assessment-reveal').click()
        expect(get('.assessment-score')).to_contain_text(score_text[(language,1)])
        expect(get('#prediction-panel')).to_contain_text('31.24')
        expect(get('#prediction-panel')).to_contain_text('38.32')
        expect(get('#prediction-panel')).to_contain_text(sep_word[language])
        assert get('button').filter(has_text='Try again').count()==0
        recorded=page.evaluate("JSON.parse(sessionStorage.getItem('vashisth.prediction.assessment.v1'))")
        assert recorded['assignedVersion']=='A' and recorded['revealed'] is True
        practice_storage=page.evaluate("[sessionStorage.getItem('vashisth.practice.v1.flight'),localStorage.getItem('vashisth.practice.v2')]")
        assert practice_storage==[None,None],practice_storage
        get('.assessment-follow-up').click()
        expect(get('.assessment-item')).to_have_count(2)
        # Follow-up uses the unused set B: choose equal for the tie and 40° (option b) for unequal.
        for item_idx in range(2):
            label=get('.assessment-item').nth(item_idx).inner_text()
            option='equal' if ('20°' in label and '70°' in label) else 'b'
            get('.assessment-item').nth(item_idx).locator(f'input[value="{option}"]').check()
        get('.assessment-reveal').click()
        expect(get('.assessment-score')).to_contain_text(score_text[(language,2)])
        expect(get('#prediction-panel')).to_contain_text('26.21')
        expect(get('#prediction-panel')).to_contain_text('40.16')
        recorded=page.evaluate("JSON.parse(sessionStorage.getItem('vashisth.prediction.assessment.v1'))")
        assert recorded['assignedVersion']=='B'
        get('.assessment-return').click()
        expect(get('.stage')).to_be_visible()
        assert not asks,asks
        assert not errors,errors
        page.close()
        print(width,language,'assessment sets A+B passed',flush=True)
    browser.close()
