import json,sys,math
from fac import F,rows
C=['hargrim','durnhal','skerrow','ondrel','brimwick','quillon','ysmeer','wrenna','lumeth'];M=C[:3]
D='/home/claude/github/claudeline-alpha-assessment/Balance-Study/data/'
Y=[]
for i in range(16):
    w={c:[0,0] for c in C+['CvR']}
    for tag in sys.argv[1:]:
      for r in json.load(open(f'{D}{tag}-run{i:02}.json'))['rows']:
        if r['xWon'] is None: continue
        lose=len(r['rounds'])-3-sum(q['draw'] for q in r['rounds'])
        ks=[(r['x'],r['xWon']),(r['y'],not r['xWon'])]
        if (r['x'] in M)!=(r['y'] in M): ks.append(('CvR',r['xWon']==(r['x'] in M)))
        for k,win in ks: w[k][0]+=3 if win else lose; w[k][1]+=3+lose
    Y.append({k:100*a/b for k,(a,b) in w.items()})
K=C+['CvR']
print(f"{'rounds won %':14}"+''.join(f'{k[:7]:>8}' for k in K))
print(f"{'mean':14}"+''.join(f'{sum(y[k] for y in Y)/16:8.1f}' for k in K))
for j,n in enumerate(F): print(f'{n:14}'+''.join(f'{sum(y[k]*r[j] for y,r in zip(Y,rows()))/8:+8.1f}' for k in K))
