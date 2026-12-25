#!/usr/bin/env python3
"""Throwaway: share of ROUNDS each champion's side wins; a finer scale than matches. Last columns: close-range side against a ranged one, matches and rounds."""
import json,sys,os
C=['hargrim','durnhal','skerrow','ondrel','brimwick','quillon','ysmeer','wrenna','lumeth'];M=C[:3]
print(f"{'':30}"+''.join(f'{c[:7]:>8}' for c in C)+'   close v ranged: matches rounds')
for f in sys.argv[1:]:
    w={c:0 for c in C};n=dict(w);mw=mn=rw=rn=0
    for r in json.load(open(f))['rows']:
        if r['xWon'] is None: continue
        d=sum(q['draw'] for q in r['rounds']); lose=len(r['rounds'])-3-d
        for me,win in((r['x'],r['xWon']),(r['y'],not r['xWon'])):
            w[me]+=3 if win else lose; n[me]+=3+lose
        if (r['x'] in M)!=(r['y'] in M):
            win=r['xWon']==(r['x'] in M); mn+=1; mw+=win; rn+=3+lose; rw+=3 if win else lose
    print(f'{os.path.basename(f)[:-5]:30}'+''.join(f'{100*w[c]/n[c]:8.1f}' for c in C)+f'   {100*mw/mn:18.1f} {100*rw/rn:6.1f}')
