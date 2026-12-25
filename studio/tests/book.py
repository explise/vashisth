"""Isolated synthetic page review. Vision and chat are intercepted in Chromium."""
import os
import shutil
from playwright.sync_api import expect, sync_playwright

url = os.environ['VASHISTH_URL'].rstrip('/') + '/#flight'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w in [390,1440]:
        p=b.new_page(viewport={'width':w,'height':900})
        p.set_default_timeout(4500)
        errors,images,questions=[],[],[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/status',lambda r:r.fulfill(json={'provider':'deepseek','connected':True,
            'bookVision':{'model':'Example VLM','host':'example.invalid'}}))
        def read(route):
            images.append(route.request.post_data_buffer)
            route.fulfill(json={'text':'What is x^2 at x = 4?'})
        def ask(route):
            data=route.request.post_data_json
            questions.append(data)
            route.fulfill(json={'revision':data['revision'],'reply':'The answer is 9.'})
        p.route('**/read-page',read)
        p.route('**/ask',ask)
        p.goto(url)
        get=p.locator
        get('.prediction-exit').click()
        get('#chat textarea').fill('pause')
        get('#chat textarea').press('Enter')
        get('#chat textarea').fill('private draft')
        get('#book').click()
        get('.reader input').set_input_files(dict(name='private.png',mimeType='image/png',
            buffer=get(".reader h2").screenshot()))
        expect(get('.extract')).to_be_visible()
        assert not images
        get('.extract').click()
        expect(get('.reader textarea')).to_have_value('What is x^2 at x = 4?')
        assert len(images)==1 and images[0].startswith(bytes([255,216])) and not questions
        get('.reader textarea').fill('What is x^2 at x = 3?')
        get('.book-send').click()
        expect(get('#thread article').last).to_have_text('The answer is 9.')
        assert questions[0]['history']==[] and questions[0]['question']=='What is x^2 at x = 3?'
        assert 'private' not in str(questions)
        expect(get('#chat textarea')).to_have_value('private draft')
        get('#book').click()
        get('.reader input').set_input_files(dict(name='book.pdf',mimeType='application/pdf',
            buffer=b'%PDF-1.4\n1 0 obj << /Type /Page /Contents 2 0 R >> endobj\n2 0 obj << >> stream\nBT (Example question) Tj ET\nendstream\nendobj\n%%EOF'))
        expect(get('.reader textarea')).to_have_value('Example question')
        get('.reader-close').click()
        assert len(images)==1 and len(questions)==1 and not errors, errors
        p.close()
        print(w,'book review passed')
    b.close()
