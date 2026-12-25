"""No provider or participant needed. Advance the browser clock on a synthetic profile."""
import os, shutil
from playwright.sync_api import expect, sync_playwright

url=os.getenv('VASHISTH_URL','http://127.0.0.1:8321/')+'#derivative'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (375,1360):
        for case in ('unaided','assisted','dismiss','late'):
            ctx=browser.new_context(viewport=dict(width=width,height=820))
            ctx.add_init_script("""const actual=Date.now.bind(Date);
              Date.now=()=>actual()+Number(localStorage.getItem('simulatedHours')||0)*3600000;""")
            page=ctx.new_page()
            page.set_default_timeout(4000)
            page.goto(url)
            page.click('#quiz')
            page.locator('.derivative-practice summary').first.click()
            page.locator('.derivative-practice button').filter(has_text='Show hint').click()
            page.fill('.derivative-answer','12')
            page.get_by_text('Check derivative',exact=True).click()
            page.get_by_text('Schedule review',exact=True).click()
            page.evaluate("localStorage.setItem('simulatedHours','47')")
            page.close()
            page=ctx.new_page()
            page.set_default_timeout(4000)
            page.goto(url)
            page.click('#quiz')
            review=page.locator('.delayed-review')
            expect(review).to_contain_text('Return in')
            page.evaluate("localStorage.setItem('simulatedHours','48')")
            page.click('#quiz')
            if case=='dismiss':
                review.get_by_text('Dismiss').click()
                page.click('#quiz')
                expect(review).to_contain_text('skipped')
            else:
                review.get_by_text('Start review').click()
                expect(review).to_contain_text('x = 4')
                if case=='late':
                    page.evaluate("localStorage.setItem('simulatedHours','73')")
                review.locator('input').fill('0' if case=='assisted' else '8')
                review.locator('input').press('Enter')
                if case=='assisted':
                    review.get_by_text('Show hint').click()
                    review.locator('input').fill('8')
                    review.locator('input').press('Enter')
                page.reload()
                page.click('#quiz')
                expect(review).to_contain_text({'assisted':'after help','unaided':'without help','late':'window closed'}[case])
            page.locator('details.revision summary').click()
            page.get_by_text('Erase practice record',exact=True).click()
            expect(review).to_have_count(0)
            assert page.evaluate("localStorage.getItem('vashisth.practice.review.v1')")==None
            ctx.close()
            print(width,case,'passed',flush=True)
    browser.close()
