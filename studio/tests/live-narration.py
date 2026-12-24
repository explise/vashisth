"""Optional live audit. Sends nine synthetic prompts through the configured provider."""
import asyncio
import shutil
import sys
from playwright.async_api import async_playwright

async def replay(browser, language):
    results = []
    for progress in (25, 50, 75):
        page = await browser.new_page(viewport={'width': 375 if language == 'hi' else 1360, 'height': 820})
        await page.goto('http://127.0.0.1:8321/#flight')
        question = {
            'en': f'Set the launch angle to 55 degrees, playback speed to 0.5×, pause at {progress}% of flight and explain whether we are at the apex.',
            'hi': f'प्रक्षेपण कोण 55 डिग्री और प्लेबैक गति 0.5× करो, उड़ान के {progress}% पर रोक दो और बताओ क्या अभी शीर्ष पर हैं?',
            'hinglish': f'Launch angle 55 degrees aur playback speed 0.5× karo, flight ke {progress}% par pause karo aur batao kya abhi apex par hai?',
        }[language]
        await page.fill('textarea', question)
        await page.press('textarea', 'Enter')
        await page.wait_for_selector('#send[aria-label="Send question"]', timeout=100000)
        frame = (await page.input_value('[aria-label="Angle"]') == '55'
                 and float(await page.input_value('#time')) == progress/100
                 and await page.inner_text('#live') == 'Paused · 0.5×')
        answer = await page.locator('#thread article').last.inner_text()
        # Check only narration, never give credit for values in the receipt.
        message = page.locator('#thread article').last.locator('.answer')
        narration = await message.inner_text() if await message.count() else ''
        vertical = {25: '8.192', 50: '0', 75: '-8.192'}[progress]
        facts = f'vᵧ = {vertical} m/s' in narration and f'0.5× · {progress}%' in narration
        print(language, progress, 'frame', frame, 'narration facts', facts, answer, flush=True)
        results.append(frame and facts)
        await page.close()
    return results

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which('chromium'))
        scores = await asyncio.gather(*(replay(browser, lang) for lang in ('en', 'hi', 'hinglish')))
        await browser.close()
        assert all(all(group) for group in scores), scores

if __name__ == '__main__':
    if '--live' not in sys.argv:
        sys.exit('Pass --live to run the nine provider requests.')
    asyncio.run(main())
