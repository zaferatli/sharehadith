"""İngilizce metinleri dil/ klasörüne yazar.
Kullanım: python3 ingilizce-hazirla.py <quran.com çeviri 20> <quran-json en> <okunuş ara-quran-la1> <eng-bukhari> <çıktı klasörü>
"""
import html,json,re,sys
import os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from noktalama import close
saheeh,chapters,reading,hadith,out=sys.argv[1:]
C=json.load(open(chapters)); counts=[len(s['verses']) for s in C]
flat=[re.sub(r'\s+',' ',html.unescape(re.sub(r'<sup[^>]*>.*?</sup>','',t['text']))).strip() for t in json.load(open(saheeh))['translations']]
assert len(flat)==6236 and all(flat) and not any('<' in t for t in flat),[t for t in flat if '<' in t][:3]
meal=[]; at=0
for n in counts: meal.append(flat[at:at+n]); at+=n
R={(v['chapter'],v['verse']):v['text'].strip() for v in json.load(open(reading))['quran']}
okunus=[[R[s+1,v+1] for v in range(n)] for s,n in enumerate(counts)]
dump=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
open(out+'/kuran-en.js','w').write('window.KURAN_EN='+dump({'names':[s['transliteration'] for s in C],'okunus':okunus,'meal':meal})+';\n')
def clean(t):
    t=re.sub(r'\s*\(\s*[Ss]ee [Hh]adith[^)]*\)?\.?\s*$','',re.sub(r'\s+',' ',t)).strip()
    t=re.sub(r'(Narrated [^:]{2,60}):(?=\S)','\\1: ',t).replace('`',"'")
    return close(t)
T={('%g'%h['hadithnumber']):clean(h['text']) for h in json.load(open(hadith))['hadiths'] if h['text'].strip()}
open(out+'/bukhari-en.js','w').write('(window.HADIS_EN??={}).bukhari='+dump(T)+';\n')
print(len(flat),'ayet,',len(T),'hadis |',meal[13][39],'|',meal[111][0],'|',okunus[0][0],'|',T['6018'][-160:])
