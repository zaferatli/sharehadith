"""The hadith source drops whatever closes a text: its last full stop and quotation mark."""
import re
END='.!?…:;'
def close(t):
    t=t.rstrip()
    if not t: return t
    quote=''
    straight=[m.start() for m in re.finditer('"',t)]
    # An odd mark left open belongs at the end only if it really opens a quotation: a space or bracket before it, a word after it.
    if len(straight)%2 and straight[-1]<len(t)-1 and (straight[-1]==0 or t[straight[-1]-1] in ' (:[') and t[straight[-1]+1]!=' ': quote='"'
    for a,b in ('“”','«»'):
        if t.rfind(a)>t.rfind(b): quote=b
    last=t.rstrip('"”»\')]')[-1:]
    # These end where the source breaks off in the middle of a sentence; a full stop would hide that.
    broken=re.search(r'(?:\bve|\bile|\bki|,|\b[Ss]ellem|\band|\bthe|\bof|-)$',t)
    stop='' if last in END or (broken and not quote) or t[-1] in END else '.'
    return t+stop+quote
