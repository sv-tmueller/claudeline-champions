#!/usr/bin/env python3
"""Throwaway: the intended counters (roster-v1 to v3) in a set of pooled result files: the favourite's match win rate."""
import json,sys
W={'hargrim':['skerrow','lumeth','ysmeer'],'quillon':['hargrim','durnhal','ysmeer'],'skerrow':['quillon','lumeth','ysmeer','wrenna'],
'lumeth':['quillon','wrenna'],'ondrel':['hargrim','skerrow','brimwick','durnhal','wrenna'],'brimwick':['quillon','lumeth','durnhal','ysmeer'],
'durnhal':['lumeth','skerrow','hargrim'],'wrenna':['hargrim','quillon','brimwick','durnhal','ysmeer'],'ysmeer':['durnhal','ondrel','lumeth']}
V1={'hargrim':['brimwick'],'quillon':['ondrel'],'lumeth':['ondrel'],'skerrow':['brimwick']}
for k,v in V1.items(): W[k]=W[k]+v
groups=[g.split(',') for g in sys.argv[1:]]
def cell(fs):
    c={}
    for f in fs:
        for r in json.load(open(f))['rows']:
            if r['xWon'] is None: continue
            for me,o,w in((r['x'],r['y'],r['xWon']),(r['y'],r['x'],not r['xWon'])):
                a=c.setdefault((me,o),[0,0]); a[0]+=w;a[1]+=1
    return c
cs=[cell(g) for g in groups]
tot=[[0,0,0] for _ in groups]
for w,ls in W.items():
    for l in ls:
        line=''
        for i,c in enumerate(cs):
            a=c[w,l]; p=100*a[0]/a[1]; line+=f'{p:8.0f}'; tot[i][0 if p>=50 else 1 if p>=40 else 2]+=1
        print(f'{w+" beats "+l:26}{line}')
print('right way / 40-50 / upside down (<40):',tot,'matches a cell',[c['hargrim','lumeth'][1] for c in cs])
