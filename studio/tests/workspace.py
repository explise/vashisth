"""Offline checks for the prediction, lesson bar and library on phone and desktop."""
import os
import shutil

from playwright.sync_api import expect, sync_playwright

url = os.getenv('VASHISTH_URL', 'http://127.0.0.1:8321/').rstrip('/') + '/#flight'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width, height in [(320, 720), (390, 844), (1024, 768), (1440, 900)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.set_default_timeout(4000)
        page.goto(url)
        get = page.locator
        expect(get('#file-tools')).to_be_hidden()
        expect(get('#prediction-panel')).not_to_contain_text('35.31')
        get('[data-angle="60"] text').click()
        expect(get('input[value="60"]')).to_be_checked()
        expect(get('#prediction-panel')).not_to_contain_text('35.31')
        get('.prediction-option').last.click()
        get('#prediction-submit').click()
        expect(get('.launch-sketch')).to_contain_text('35.31 m')
        get('.prediction-continue').click()
        expect(get('.save-checkpoint')).to_be_visible()
        assert get('#focus').bounding_box()['y'] < 25
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        get('#browse').click()
        expect(get('#list button')).to_have_count(21)
        page.get_by_role('button', name='Engineering', exact=True).click()
        expect(get('#list button')).to_have_count(5)
        get('#filter').fill('four-bar')
        expect(get('#list button')).to_have_count(1)
        get('#close').click()
        get('#browse').click()
        expect(get('#list button')).to_have_count(21)
        get('#close').click()
        get('#play').click()
        get('.jump-apex').press('Enter')
        expect(get('#time')).to_have_value('0.5')
        expect(get('#play')).to_have_attribute('aria-label', 'Play')
        get('#focus').click()
        expect(get('.deck #params')).to_be_visible()
        get('#focus').click()
        if width > 880:
            expect(get('#inspector #params')).to_be_visible()
        page.close()
        print(width, 'workspace passed')
    browser.close()
