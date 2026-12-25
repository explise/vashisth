"""Protected preview and language controls. This test uses no real credentials."""
import os,shutil,secrets,subprocess,time
import urllib.request,urllib.error,base64
from playwright.sync_api import sync_playwright,expect

password=secrets.token_urlsafe(24)
env={'PATH':os.environ['PATH'],'OPENCODE_API_KEY':'fixture','OPENCODE_API_URL':'http://127.0.0.1:1/disabled','PREVIEW_PASSWORD':password}
url='http://127.0.0.1:18381/'
process=subprocess.Popen(['node','deploy/preview.mjs'],env=env,stdout=subprocess.PIPE)
try:
 assert b'ready' in process.stdout.readline()
 for where,status,headers in [('',401,{}),('frame',403,{'Authorization':'Basic '+base64.b64encode(('judge:'+password).encode()).decode(),'Origin':'https://example.org'})]:
  try: urllib.request.urlopen(urllib.request.Request(url+where,data=b'{}' if where else None, headers=headers));raise AssertionError()
  except urllib.error.HTTPError as e:assert e.code==status
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=shutil.which('chromium'))
  for width in [375,1440]:
   p=b.new_page(viewport={'width':width,'height':900},http_credentials={'username':'judge','password':password},reduced_motion='reduce')
   p.set_default_timeout(6000)
   errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.route('**/status',lambda r:r.fulfill(json={'connected':True,'indic':True,'provider':'sarvam','animation':{'provider':'deepseek'}}))
   p.route('**/language',lambda r:r.fulfill(json={'text':'नमस्ते' if r.request.post_data_json['action']=='transliterate' else 'दूरी'}))
   p.goto(url+'#flight')
   g=p.locator
   p.click('.prediction-exit')
   expect(g('#status')).to_contain_text('DeepSeek edits')
   for target in ['hi','mr','ta','te','bn','pa','gu','od','kn','ml']:
    p.select_option('#locale',target+'-IN')
    assert g('form textarea').get_attribute('lang')==target+'-IN'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   p.select_option('#locale','hi-IN');p.click('#script-tools summary')
   p.click('#translate');expect(g('#script-note')).to_have_text('दूरी')
   p.fill('form textarea','namaste');p.click('#convert')
   expect(g('#script-note')).to_have_text('नमस्ते')
   expect(g('form textarea')).to_have_value('namaste')
   p.click('#use-script');expect(g('form textarea')).to_have_value('नमस्ते')
   p.check('#lite')
   for name in ['flight','beam','pendulum']:
    if name!='flight':p.goto(url+'#'+name)
    expect(g('#space')).to_have_attribute('aria-pressed','false')
    p.click('#space');before=g('#stats').inner_text()
    g('#view-angle').press('ArrowLeft')
    assert before==g('#stats').inner_text()
    g('canvas').press('ArrowRight')
    assert g('#stats').inner_text()!=before
    p.click('#reset');expect(g('#orbit-label')).to_be_hidden()
   assert not errors,errors
   print(width,'private preview, ten languages and spatial views passed',flush=True)
   p.close()
  b.close()
finally:
 process.terminate();process.wait(timeout=8)
