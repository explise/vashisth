"""Synthetic #64 rehearsal. Run only against an isolated fixture server."""
from playwright.sync_api import sync_playwright,expect
import os,shutil
url=os.environ['VASHISTH_URL']
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (375,1360):
        for variant,n in [('A',2),('B',3)]:
            ctx=browser.new_context(viewport=dict(width=width,height=820))
            ctx.set_default_timeout(4000)
            posts=[]
            ctx.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
            page=ctx.new_page()
            page.goto(url+'studies/worksheet.html?set='+variant)
            page.get_by_text('Sample ID',exact=False).click()
            page.click('form button')
            expect(page.locator('[role=status]')).to_contain_text('Nothing sent')
            page.locator('#page button').filter(has_text='Q2.').click()
            page.click('form button')
            expect(page.locator('#result')).to_be_hidden()
            page.fill('#draft',page.input_value('#draft').replace('^4','^-4'))
            page.click('form button')
            expect(page.locator('#values')).to_contain_text('0.'+str(n)+'0 s')
            page.click('#save')
            assert not posts
            saved=page.evaluate('JSON.stringify(localStorage)')
            assert 'DEMO' not in saved and 'Q2' not in saved
            page.close()
            page=ctx.new_page()
            page.goto(url+'#rc')
            page.click('.restore-checkpoint')
            page.click('.confirm-restore')
            expect(page.locator('[aria-label="Resistance"]')).to_have_value(str(n))
            expect(page.locator('#time')).to_have_value('0.2')
            expect(page.locator('#live')).to_contain_text('Paused')
            ctx.close()
            print(width,variant,'passed')
    browser.close()
