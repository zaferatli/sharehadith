"""Bir hadis kitabını hadis/<id>.js dosyasına çevirir.
Kullanım: python3 hadis-hazirla.py <id> "<Ad>" <arapça.json> <türkçe.json> <bolumler.json> <çıktı.js>
Kaynak: github.com/fawazahmed0/hadith-api, editions/ara-<id>.min.json ve tur-<id>.min.json
"""
import json,re,sys
import os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from noktalama import close
book,name,ara,tur,sections,out=sys.argv[1:]
load=lambda f:{h['hadithnumber']:h['text'] for h in json.load(open(f))['hadiths']}
A,T=load(ara),load(tur)
BOOK={h['hadithnumber']:h['reference']['book'] for h in json.load(open(ara))['hadiths']}
# A few records carry no section; the one both neighbours share is theirs.
numbers=sorted(BOOK)
for i,n in enumerate(numbers):
    if not BOOK[n]:
        before=next((BOOK[m] for m in reversed(numbers[:i]) if BOOK[m]),0); after=next((BOOK[m] for m in numbers[i+1:] if BOOK[m]),0)
        BOOK[n]=before if before==after else 0
# Footnotes and commentary that the source glued to the end of the translation.
TAIL=re.compile(r"(?:\d+\s*nolu\s*)?Hadisin geçtiği|(?<=[.!?\x22”»)\]] )\d{3,4}\s*Tekrar\w*\s*[:;]|Tekrar\.\s*\d|\(?\s*Bu [Hh]adis\w*\s+\d+\s+numara[^.]{0,40}\.?\s*(?=$|\(?Diğer|Tekrar|Fethu|AÇIK)|\(?\s*(?:Hadisin\s+)?Tekrar\w*\s*[:;(]|\(?\s*(?:Diğer\s+)?[Tt]ahr[iîı]c\w*\s*(?:eden\w*)?\s*[:;(]|\(?\s*Diğer\s+[Tt]ahr[iîı]c|AÇIKLAMA|Açıklama\s*[:;]|Fethu'?l|Hadisten Çıkan|Hadisin geçtiği|Geçtiği yer|İ(?:zah|ZAH)\s*:")
SCAN=[(r'\bAııah',"Allah"),(r'\bVaııahi','Vallahi'),(r'(?<=[a-zü])uııah\b','ullah'),(r'\b([Ss])allaııahu','\\1allallahu'),(r'\b([Ss])aııallahu','\\1allallahu'),(r'\b([Rr])ad[ıi]yaııahu','\\1adıyallahu'),(r'\bseııem\b','sellem'),(r'\bRes[ıu]+l','Resul'),(r'\bRasııl','Rasul')]
def own_part(t,n):
    """Some records hold several hadiths one after another, each behind its number as [-3737-]; only this one's is kept."""
    marks=list(re.finditer(r'\[\s*-?\s*(\d+)\s*-?\s*\]',t))
    marks=[m for m in marks if '-' in m[0]]
    for i,m in enumerate(marks):
        if int(m[1])==n: return t[m.end():marks[i+1].start() if i+1<len(marks) else len(t)]
    return t[:marks[0].start()] if marks and len(t[:marks[0].start()].strip())>40 else t
def turkish(t,n):
    t=own_part(t,n)
    m=TAIL.search(t)
    if m: t=t[:m.start()]
    for a,b in SCAN: t=re.sub(a,b,t)
    t=re.sub(r'^<|<[;.]*(?=\s)','',re.sub(r'\s+',' ',t)).strip().rstrip('( ')
    # What is left hanging after the last sentence: a stray "Tekrar", dashes, commas.
    t=re.sub(r'(?:[\s;,]|-{2,}|(?<=[.!?\x22])\s*Tekrar\w*\.?|(?<=[\x22»”])\s*\.(?=\s*[;,]))+$','',t)
    return close(t)
def arabic(t):
    t=re.sub(r'[\u200e\u200f\ufeff\u200c]','',t).replace('ـ','')
    t=re.sub(r'\s+',' ',t).strip()
    # Straight quotes carry no direction; they become the pair Arabic uses.
    state=[0]
    def pair(_): state[0]^=1; return '«' if state[0] else '»'
    t=re.sub(r'["“”]',pair,t)
    if state[0]: t+='»'
    t=re.sub(r'«\s+','«',re.sub(r'\s+»','»',t))
    return re.sub(r'\s+([،.:؛؟])','\\1',t).strip()
SAID=re.compile(r'(?:رسول الله|النبي|رسول اله)\s*(?:صلى الله عليه وسلم|ﷺ)?\s*[،,]?\s*(?:أنه|انه)?\s*(?:قال|يقول|أنه قال)?\s*[:،]?\s*$')
STORY=re.compile(r'\b(?:فقال|فقلت|فقالت|بينما|بينا|كنا|كنت|خرج|جاء|دخل|أتى|لما|سئل|سأل)\b')
bare=lambda t:re.sub(r'[\u064b-\u065f\u0670]','',t)
def saying(t):
    """Where the Prophet's words start and end when only the chain of narrators stands before them, else None."""
    a,b=t.find('«'),t.rfind('»')
    if a<1 or b<a or t.count('«')!=1: return None
    before=bare(t[:a]); after=bare(t[b+1:]).strip(' .،')
    # What Bukhari adds after the saying is about other chains, not part of it.
    note=not after or re.match(r'(?:قال أبو|وقال|تابعه|وتابعه|رواه|ورواه|قال وأقرأ)',after)
    return [a,b+1] if note and SAID.search(before) and not STORY.search(before) else None
rows=[]
for n in sorted(A):
    ar,tr=arabic(A[n]),turkish(T.get(n,''),n)
    if ar or tr: rows.append([n if n!=int(n) else int(n),ar,tr,saying(ar),BOOK[n]])
open(out,'w').write(f'(window.HADIS??={{}}).{book}='+json.dumps({'ad':name,'bolumler':json.load(open(sections)),'hadisler':rows},ensure_ascii=False,separators=(',',':'))+';\n')
print(name,len(rows),'hadis; Türkçesi olmayan',sum(not r[2] for r in rows),'; Arapçası olmayan',sum(not r[1] for r in rows),'; yalnız söz ayrılabilen',sum(bool(r[3]) for r in rows))
