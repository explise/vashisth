"""Browser checks for the four-bar scene, composed plans and shared plan validation."""
import json, shutil
from playwright.sync_api import sync_playwright, expect

URL='http://127.0.0.1:8321/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(viewport={'width':1360,'height':820})
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    get=page.locator
    # Same schema module gives identical decisions in browser and Node.
    page.goto(URL+'#flight')
    if get('.prediction-exit').count(): get('.prediction-exit').click()
    decisions=page.evaluate("""async () => {
      const m=await import('/sceneplan.mjs');
      const plan={version:1,id:'circle-demo',title:'Circle sine trace',
        nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:90}}],
        outputs:[{id:'sine',node:'circle',key:'sine'}],
        views:[{id:'trace',type:'plot',node:'circle',output:'sine',axis:{kind:'angle',unit:'deg'},at:90,samples:12}],
        clock:{mode:'normalized',duration:10,steps:12,start:0}};
      const bad=structuredClone(plan);bad.title='https://example.com/x.png';
      const frame=m.applyScenePlan(plan);
      let rejected=false;const prev={id:'keep'};const r=m.tryApplyScenePlan(bad,prev);
      return {value:frame.views[0].current.y,version:frame.version,rejected:!r.ok&&r.frame===prev&&r.frame.id==='keep'};
    }""")
    assert decisions=={'value':1,'version':1,'rejected':True},decisions

    # Four-bar scene: full turn with crank 10 mm, limit stop with crank 60 mm.
    page.goto(URL+'#fourbar')
    expect(get('h1')).to_have_text('Four-bar linkage')
    expect(get('#browse')).to_contain_text('21')
    get('[aria-label="Crank"]').fill('60')
    get('#time').press('Home')
    get('#play').click()
    expect(get('#summary')).to_contain_text('Reached geometric limit',timeout=5000)
    expect(get('#percent')).to_have_text('25%')
    expect(get('#stats')).to_contain_text('At limit')
    expect(get('#stats')).to_contain_text('90°')
    get('[aria-label="Crank"]').fill('10')
    get('#time').press('End')
    expect(get('#percent')).to_have_text('100%')
    expect(get('#stats')).to_contain_text('360°')
    assert not errors,errors
    print('shared scene plan validation and four-bar limit passed',flush=True)

    # Composed view request and follow-up preserving unrelated values.
    page.goto(URL+'#flight');get=page.locator
    get('textarea').fill('Compose a unit circle with a sine trace at 90 degrees.')
    get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('Composed view ready',timeout=5000)
    expect(get('#formula')).to_have_text('Unit circle sine trace')
    get('#thread article').last.get_by_role('button',name='Return to lesson').click()
    expect(get('#formula')).not_to_have_text('Unit circle sine trace')
    get('textarea').fill('Show a four-bar linkage with ground 80 mm, crank 10 mm, coupler 55 mm and rocker 45 mm.')
    get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('Four-bar linkage',timeout=5000)
    get('textarea').fill('Change the crank to 60 mm and plot the rocker angular velocity on the four-bar linkage.')
    get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('Four-bar linkage and rocker rate',timeout=5000)
    get('textarea').fill('Plot a normalized voltage trace for a capacitor.')
    get('textarea').press('Enter')
    expect(get('#thread article').last).to_contain_text('I need resistance',timeout=5000)
    assert not errors,errors
    print('composed planner browser flow passed',flush=True)

    # Synchronized flight diagram/graph/equation views stay on one physical frame.
    page.goto(URL+'#flight');page.reload();get=page.locator
    get('#quiz').click()
    get('.synced-toggle').click()
    def seek(value):
        get('#time').evaluate("(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))}",value)
    seek(.25);expect(get('#synced-readout')).to_contain_text('Vertical velocity +')
    seek(.75);expect(get('#synced-readout')).to_contain_text('Vertical velocity -')
    get('#speed').select_option('0.5')
    seek(.5);expect(get('#synced-readout')).to_contain_text('Vertical velocity 0.00 m/s')
    expect(get('#synced-readout')).to_contain_text('playback 0.5×')
    get('#speed').select_option('1')
    seek(.5);expect(get('#synced-readout')).to_contain_text('Vertical velocity 0.00 m/s')
    expect(get('#synced-readout')).to_contain_text('playback 1×')
    seek(.75);seek(.25)
    expect(get('#synced-readout')).to_contain_text('Vertical velocity +')
    get('.synced-toggle').click()
    expect(get('#synced-readout')).to_be_hidden()
    assert not errors,errors
    print('synchronized flight views passed',flush=True)
    page.close()
    browser.close()
