"""Generate built-in fictional samples, not any customer data."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
from io import BytesIO
import base64,json
out=Path(__file__).resolve().parent
specs={
'bill':{'title':'SAMPLE MATERIAL BILL','party':'DEMO SUPPLY','amount':'285.50','date':'2027-01-02','currency':'SAR','lines':['Gypsum board      200.00','Fixings            48.26','VAT                37.24']},
'receipt':{'title':'SAMPLE BANK RECEIPT','party':'DEMO BANK','amount':'500.00','date':'2027-01-02','currency':'SAR','lines':['Transfer completed','Recipient: fictional demo']}}
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
for spec in specs.values():
    im=Image.new('RGB',(650,440),'white')
    d=ImageDraw.Draw(im)
    def line(text,x,y,size,color='#182d28'):
        d.text((x,y),text,fill=color,font=ImageFont.truetype(font,size))
    d.rectangle((0,0,649,70),fill='#064e3b')
    line('FICTIONAL SAMPLE - NOT REAL',25,22,26,'white')
    line(spec['title'],34,88,30)
    line(spec['party'],34,136,26)
    line('Date: '+spec['date'],34,174,24)
    for i,s in enumerate(spec.pop('lines')):line(s,34,217+33*i,22)
    d.line((34,333,616,333),fill='#bcc6c1',width=2)
    line('TOTAL: '+spec['currency']+' '+spec['amount'],34,348,35)
    b=BytesIO();im.save(b,format='PNG',optimize=True)
    spec['png']=base64.b64encode(b.getvalue()).decode()
(out/'fixtures.js').write_text("'use strict';\n// Built-in fictional sample images; no user or financial records.\n(function(root){ const samples="+json.dumps(specs,separators=(',',':'))+"; if(typeof module==='object'&&module.exports)module.exports=samples; else root.BuraqGeminiSamples=samples; })(globalThis);\n")
