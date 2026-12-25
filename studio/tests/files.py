"""Browser checks for local checkpoints, study sheets and scene-file exchange."""
import json, os, shutil, tempfile, urllib.request
from playwright.sync_api import sync_playwright, expect

URL='http://127.0.0.1:8321/'

def set_time(page,value):
    page.locator('#time').evaluate("(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))}",value)

def set_range(page,label,value):
    page.locator(f'[aria-label="{label}"]').evaluate("(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))}",value)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    context=browser.new_context(viewport={'width':1360,'height':820},accept_downloads=True)
    page=context.new_page()
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator

    # #40 save, reload, restore and delete flight checkpoint.
    page.goto(URL+'#flight')
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    set_range(page,'Angle',55)
    set_time(page,.5)
    get('#speed').select_option('0.5')
    get('.save-checkpoint').click()
    expect(get('#checkpoint-status')).to_contain_text('saved')
    saved_stats=get('#stats').inner_text()
    page.reload()
    expect(get('h1')).to_have_text('Projectile motion')
    expect(get('[aria-label="Angle"]')).not_to_have_value('55')
    get('.restore-checkpoint').click()
    expect(get('#checkpoint-preview')).to_be_visible()
    expect(get('#checkpoint-preview')).to_contain_text('Projectile motion')
    expect(get('#checkpoint-preview')).to_contain_text('55')
    expect(get('#checkpoint-preview')).to_contain_text('playback 0.5×')
    get('.confirm-restore').click()
    expect(get('[aria-label="Angle"]')).to_have_value('55')
    expect(get('#time')).to_have_value('0.5')
    expect(get('#speed')).to_have_value('0.5')
    assert ''.join(get('#stats').inner_text().split())==''.join(saved_stats.split()),get('#stats').inner_text()
    expect(get('#checkpoint-status')).to_contain_text('restored')
    get('.delete-checkpoint').click()
    expect(get('#checkpoint-status')).to_contain_text('deleted')
    page.reload()
    get('.restore-checkpoint').click()
    expect(get('#checkpoint-status')).to_contain_text('No checkpoint')
    # Binary search at a completed step.
    page.goto(URL+'#search')
    get('#time').press('End')
    expect(get('#percent')).to_have_text('100%')
    get('.save-checkpoint').click()
    page.reload()
    get('.restore-checkpoint').click();get('.confirm-restore').click()
    expect(get('#time')).to_have_value('1')
    expect(get('#percent')).to_have_text('100%')
    expect(get('#stats')).to_contain_text('Index 6')
    # Malformed checkpoint is rejected without changing the live scene.
    page.evaluate("localStorage.setItem('vashisth.checkpoint.v1', JSON.stringify({formatVersion:1,sceneVersion:'1',lessonId:'flight',params:{angle:999},t:0.5,rate:1}))")
    set_time(page,.2)
    get('.restore-checkpoint').click()
    expect(get('#checkpoint-status')).to_contain_text('bounds')
    expect(get('#time')).to_have_value('0.2')
    assert not errors,errors
    print('checkpoint save/reload/restore/delete passed',flush=True)
    page.close()

    # #42 study sheet preview, print stub and exceptional states.
    page=context.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#flight')
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    set_time(page,.5)
    page.evaluate("()=>{window.__printed=0; window.print=()=>{window.__printed++};}")
    get('.open-study-sheet').click()
    expect(get('#sheet-dialog')).to_be_visible()
    expect(get('#sheet-dialog')).to_contain_text('Study sheet preview')
    expect(get('#sheet-dialog')).to_contain_text('Projectile motion')
    expect(get('#sheet-dialog')).to_contain_text('Angle: 30°')
    expect(get('#sheet-dialog')).to_contain_text('Height: 5.1 m')
    expect(get('#sheet-dialog')).not_to_contain_text('SECRET')
    get('#sheet-dialog').get_by_role('button',name='Print or save as PDF').click()
    assert page.evaluate('window.__printed')==1
    get('#sheet-dialog').get_by_role('button',name='Cancel').click()
    expect(get('#time')).to_have_value('0.5')
    page.goto(URL+'#derivative')
    get('[aria-label="Curve"]').select_option('abs')
    set_range(page,'Point A',0);set_range(page,'Initial gap',0)
    get('.open-study-sheet').click()
    expect(get('#sheet-dialog')).to_contain_text('Tangent: No derivative')
    expect(get('#sheet-dialog')).to_contain_text('Secant: Undefined')
    get('#sheet-dialog').get_by_role('button',name='Cancel').click()
    page.goto(URL+'#search')
    set_range(page,'Target',16);get('#time').press('End')
    get('.open-study-sheet').click()
    expect(get('#sheet-dialog')).to_contain_text('Result: Absent')
    get('#sheet-dialog').get_by_role('button',name='Cancel').click()
    assert not errors,errors
    print('study sheet preview/print/exceptional states passed',flush=True)
    page.close()

    # #53 scene file export, import preview/accept and altered version rejection.
    page=context.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    page.goto(URL+'#flight')
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    set_range(page,'Angle',40);set_time(page,.5)
    with page.expect_download() as dl_info:
        get('.export-scene-file').click()
    download=dl_info.value
    path=download.path()
    raw=open(path,encoding='utf8').read()
    data=json.loads(raw)
    assert data['format']=='vashisth-scene' and data['lessonId']=='flight'
    assert 'chat' not in raw
    tmp=tempfile.mkdtemp(dir='/tmp/opencode')
    good=os.path.join(tmp,'good.json');open(good,'w').write(json.dumps(data))
    bad=os.path.join(tmp,'bad.json');open(bad,'w').write(json.dumps({**data,'version':99}))
    # Fresh lesson then import preview and explicitly accept.
    page.goto(URL+'#search')
    with page.expect_file_chooser() as fc:
        get('.import-scene-file').click()
    fc.value.set_files(good)
    expect(get('#checkpoint-preview')).to_be_visible()
    expect(get('#checkpoint-preview')).to_contain_text('Projectile motion')
    expect(get('#checkpoint-preview')).to_contain_text('40')
    get('.accept-scene-file').click()
    expect(get('h1')).to_have_text('Projectile motion')
    expect(get('[aria-label="Angle"]')).to_have_value('40')
    expect(get('#time')).to_have_value('0.5')
    # Altered version is refused without changing the open lesson.
    with page.expect_file_chooser() as fc:
        get('.import-scene-file').click()
    fc.value.set_files(bad)
    expect(get('#checkpoint-status')).to_contain_text('version')
    expect(get('h1')).to_have_text('Projectile motion')
    expect(get('[aria-label="Angle"]')).to_have_value('40')
    shutil.rmtree(tmp,ignore_errors=True)
    assert not errors,errors
    print('scene file export/import preview/reject passed',flush=True)
    page.close();context.close()

    # Provider status endpoint distinguishes configured/unavailable states without secrets.
    status=json.loads(urllib.request.urlopen(URL+'status').read())
    assert status['connected'] is True
    assert status['provider'] in ('deepseek','sarvam')
    assert status['states']['text']['state']=='configured'
    assert 'telemetry' in status and 'lastErrorCode' in status['telemetry']
    assert 'OPENCODE_API_KEY' not in json.dumps(status) and 'SARVAM_API_KEY' not in json.dumps(status)
    print('provider status endpoint passed',flush=True)
    browser.close()
