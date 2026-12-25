"""Exercise a complete voice turn with a synthetic microphone and mocked HTTP only."""
import io
import os
import shutil
import wave
from playwright.sync_api import expect, sync_playwright

url = os.environ['VASHISTH_URL'].rstrip('/') + '/#flight'
wav = io.BytesIO()
with wave.open(wav, 'wb') as clip:
    clip.setparams((1, 2, 16000, 0, 'NONE', ''))
    clip.writeframes(bytes(160000))

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'), args=[
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    for width in [375, 1440]:
        p = b.new_page(viewport={'width': width, 'height': 900})
        p.set_default_timeout(4500)
        errors, uploads, questions, voices = [], [], [], []
        p.on('pageerror', lambda e: errors.append(str(e)))
        def transcribe(route):
            uploads.append(len(route.request.post_data_buffer or b''))
            route.fulfill(json={'transcript':'Why is it moving at 45 degrees?'})
        def answer(route):
            data = route.request.post_data_json
            questions.append(data['question'])
            route.fulfill(json={'revision':data['revision'], 'reply':'Horizontal speed remains constant.'})
        def synthesize(route):
            voices.append(route.request.post_data_json)
            route.fulfill(body=wav.getvalue(), content_type='audio/wav')
        p.route('**/status',lambda r:r.fulfill(json={'provider':'sarvam','connected':True,'lessonVoice':True}))
        p.route('**/listen',transcribe)
        p.route('**/ask',answer)
        p.route('**/speak',synthesize)
        p.goto(url)
        get = p.locator
        expect(get('#mic')).to_be_hidden()
        get('.prediction-exit').click()
        get('#play').click()
        get('#mic').click()
        expect(get('#mic')).to_have_text('Finish')
        expect(get('#play')).to_have_attribute('aria-label','Play')
        get('#discard').click()
        assert not uploads
        get('#mic').click()
        expect(get('#mic')).to_have_text('Finish')
        p.wait_for_timeout(400)
        get('#mic').click()
        expect(get('textarea')).to_have_value('Why is it moving at 45 degrees?')
        assert len(uploads)==1 and uploads[0] and not questions
        get('textarea').fill('Why is it moving at 30 degrees?')
        get('#send').click()
        expect(get('#voice-note')).to_have_text('Speaking…')
        assert questions==['Why is it moving at 30 degrees?']
        assert voices==[{'text':'Horizontal speed remains constant.', 'language':'en-IN'}]
        get('#time').press('ArrowLeft')
        expect(get('#voice-note')).to_be_empty()
        expect(get('#discard')).to_be_hidden()
        assert not errors, errors
        p.close()
        print(width, 'voice flow passed')
    b.close()
