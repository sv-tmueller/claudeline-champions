#!/usr/bin/env python3
"""Throwaway: win rates per champion of result files. table.py [-b base.json] [-p] files..."""
import json,sys,math
from collections import defaultdict
C=['hargrim','durnhal','skerrow','ondrel','brimwick','quillon','ysmeer','wrenna','lumeth']
a=sys.argv[1:]; base=None; pairs=False
if a[0]=='-b': base=a[1]; a=a[2:]
if a[0]=='-p': pairs=True; a=a[1:]
def load(f):
    d=json.load(open(f)); import os; md=os.environ.get('MODE'); d['rows']=[r for r in d['rows'] if not md or (md=='3v3')==('+' in r['fill'])]; w=defaultdict(float); n=defaultdict(int); cell=defaultdict(lambda:[0,0]); un=0
    for r in d['rows']:
        if r['xWon'] is None: un+=1; continue
        for me,win in((r['x'],r['xWon']),(r['y'],not r['xWon'])):
            w[me]+=win;n[me]+=1
        for me,o,win in((r['x'],r['y'],r['xWon']),(r['y'],r['x'],not r['xWon'])):
            cell[me,o][0]+=win;cell[me,o][1]+=1
    L=[x['length'] for r in d['rows'] for x in r['rounds']]
    sd=[x['suddenDeath'] for r in d['rows'] for x in r['rounds']]
    p={c:100*w[c]/n[c] for c in C}
    se={c:100*math.sqrt(sum((cell[c,o][0]+.5)/(cell[c,o][1]+1)*(1-(cell[c,o][0]+.5)/(cell[c,o][1]+1))*cell[c,o][1] for o in C if o!=c and cell[c,o][1]))/n[c] for c in C}
    return p,se,cell,un,sum(L)/len(L)/60,100*sum(sd)/len(sd),len(d['rows']),n
b=load(base) if base else None
print(f"{'':26}"+''.join(f'{c[:7]:>8}' for c in C)+'  spread out40-60 round  sd%  n')
for f in a:
    p,se,cell,un,rl,sd,m,n=load(f); name=f.split('/')[-1][:-5]
    miss=sum(max(0,40-p[c],p[c]-60) for c in C)
    print(f'{name[:26]:26}'+''.join(f'{p[c]:8.1f}' for c in C)+f'  {max(p.values())-min(p.values()):5.1f} {miss:6.1f}  {rl:5.1f} {sd:4.1f}  {m}'+(f' unfinished {un}' if un else ''))
    if b: print(f"{'':26}"+''.join(f'{p[c]-b[0][c]:+8.1f}' for c in C))
    if pairs:
        print(f"{'  +-95%':26}"+''.join(f'{1.96*se[c]:8.1f}' for c in C))
        for c in C: print(f'  {c:24}'+''.join('       .' if c==o else f'{100*cell[c,o][0]/max(1,cell[c,o][1]):8.0f}' for o in C))
