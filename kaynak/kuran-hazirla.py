import json,re,unicodedata,os,sys
q=sys.argv[1]; out=sys.argv[2]
load=lambda e:[[a['text'].replace('\ufeff','').strip() for a in s['ayahs']] for s in json.load(open(f'{q}/{e}.json'))['data']['surahs']]
names="Fâtiha,Bakara,Âl-i İmrân,Nisâ,Mâide,En'âm,A'râf,Enfâl,Tevbe,Yûnus,Hûd,Yûsuf,Ra'd,İbrâhim,Hicr,Nahl,İsrâ,Kehf,Meryem,Tâhâ,Enbiyâ,Hac,Mü'minûn,Nûr,Furkân,Şuarâ,Neml,Kasas,Ankebût,Rûm,Lokmân,Secde,Ahzâb,Sebe',Fâtır,Yâsîn,Sâffât,Sâd,Zümer,Mü'min,Fussilet,Şûrâ,Zuhruf,Duhân,Câsiye,Ahkâf,Muhammed,Fetih,Hucurât,Kâf,Zâriyât,Tûr,Necm,Kamer,Rahmân,Vâkıa,Hadîd,Mücâdele,Haşr,Mümtehine,Saf,Cuma,Münâfikûn,Teğâbün,Talâk,Tahrîm,Mülk,Kalem,Hâkka,Meâric,Nûh,Cin,Müzzemmil,Müddessir,Kıyâme,İnsan,Mürselât,Nebe',Nâziât,Abese,Tekvîr,İnfitâr,Mutaffifîn,İnşikâk,Bürûc,Târık,A'lâ,Gâşiye,Fecr,Beled,Şems,Leyl,Duhâ,İnşirâh,Tîn,Alak,Kadir,Beyyine,Zilzâl,Âdiyât,Kâria,Tekâsür,Asr,Hümeze,Fîl,Kureyş,Mâûn,Kevser,Kâfirûn,Nasr,Tebbet,İhlâs,Felak,Nâs".split(',')
assert len(names)==114
bare=lambda t:''.join(c for c in unicodedata.normalize('NFD',t) if not unicodedata.combining(c) and c not in '\u0640').replace('ٱ','ا')
def strip(t):
    for i in range(1,114+1):
        if i in(1,9): continue
        w=t[i-1][0].split(' '); assert bare(' '.join(w[:4]))=='بسم الله الرحمن الرحيم' and len(w)>4,(i,bare(' '.join(w[:4])),len(w)); t[i-1][0]=' '.join(w[4:])
    assert not bare(t[8][0]).startswith('بسم')
    # A pause sign written after a space must never start a line.
    return [[re.sub(r' (?=[\u06d6-\u06db\u06de\u06e9](?: |$))','\u00a0',a) for a in s] for s in t]
M=str.maketrans({'ḥ':'h','ḫ':'h','ṣ':'s','ḍ':'d','ṭ':'t','ẓ':'z','ẕ':'z','ḳ':'k','ġ':'g','ŝ':'s','ż':'z','`':'’',"'":'’','ñ':'n','ḏ':'d','ṯ':'s','ʿ':'’','ʾ':'’'})
read=load('tr.transliteration')
raw=set(''.join(a for s in read for a in s)); 
read=[[a.translate(M) for a in s] for s in read]
print('okunuş harfleri:',''.join(sorted(raw)),'->',''.join(sorted(set(''.join(a for s in read for a in s)))))
d={'names':names,'ar':{'sade':strip(load('quran-simple')),'osmani':strip(load('quran-uthmani'))},'okunus':read,'meal':{'diyanet':load('tr.diyanet'),'vakfi':load('tr.vakfi'),'yazir':load('tr.yazir')}}
counts=[len(s) for s in read]
for g in(d['ar'],d['meal']):
    for k,t in g.items(): assert [len(s) for s in t]==counts,k
assert sum(counts)==6236
dump=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
# What is rarely chosen is kept apart, so that the first visit downloads less.
extra={'osmani':d['ar'].pop('osmani'),'diyanet':d['meal'].pop('diyanet'),'yazir':d['meal'].pop('yazir')}
for k,v in extra.items(): open(os.path.join(os.path.dirname(os.path.abspath(out)),'dil',f'kuran-{k}.js'),'w').write(f'(window.KURAN_EK??={{}}).{k}='+dump(v)+';\n')
open(out,'w').write('window.KURAN='+dump(d)+';\n')
print(os.path.getsize(out)//1024,'KB'); print(d['ar']['sade'][96][0],'|',extra['osmani'][94][0],'|',counts[13])
