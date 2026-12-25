#!/usr/bin/env python3
"""Throwaway: what each champion does, from a result file with metrics. Per champion and round unless it says otherwise."""
import json,sys
C=['hargrim','durnhal','skerrow','ondrel','brimwick','quillon','ysmeer','wrenna','lumeth']
CD=dict(hargrim=36,durnhal=36,skerrow=24,ondrel=36,brimwick=36,quillon=30,ysmeer=42,wrenna=42,lumeth=36)
A=sys.argv[1:]; ALONE=A[0]=='-a'
if ALONE: A=A[1:]
for f in A:
    d=json.load(open(f)); S=d['sums']; print('==',f.split('/')[-1])
    g=lambda c,k:S[c+'@alone' if ALONE else c].get(k,0)
    def row(name,fn,fmt='{:8.1f}'): print(f'{name:34}'+''.join(fmt.format(fn(c)) for c in C))
    print(f"{'':34}"+''.join(f'{c[:7]:>8}' for c in C))
    R=lambda k:(lambda c:g(c,k)/g(c,'rounds'))
    sec=lambda k:(lambda c:g(c,k)/60/g(c,'rounds'))
    row('rounds won %',lambda c:100*g(c,'roundsWon')/g(c,'rounds'))
    row('alive s',sec('alive')); row('s an enemy in M1 reach',sec('inReach'))
    row('  share of life %',lambda c:100*g(c,'inReach')/g(c,'alive'))
    row('M1 casts',R('cast.M1')); row('  of possible in reach %',lambda c:100*g(c,'cast.M1')/(g(c,'inReach')/CD[c]))
    row('M1 dealt',R('dealt.M1')); row('dealt',R('dealt')); row('taken+soaked',lambda c:(g(c,'taken')+g(c,'soaked'))/g(c,'rounds'))
    row('  soaked by shields',R('soaked')); row('ring damage',R('taken.ring'))
    row('dealt / alive s',lambda c:g(c,'dealt')*60/g(c,'alive')); row('taken / alive s',lambda c:(g(c,'taken')+g(c,'soaked'))*60/g(c,'alive'))
    row('heals given',R('healed')); row('heals got',R('healedFrom'))
    for b,n in enumerate(['0-3','3-6','6-10','10+']):
        row(f'nearest enemy {n} m: % of life',lambda c:100*g(c,f'at{b}')/g(c,'alive'))
        row(f'   dealt per s there',lambda c:g(c,f'dealtAt{b}')*60/max(1,g(c,f'at{b}'))); row(f'   taken per s there',lambda c:g(c,f'takenAt{b}')*60/max(1,g(c,f'at{b}')))
    for i in('engage','kite','retreat','idle'): row(f'intent {i} %',lambda c:100*g(c,f'intent.{i}')/g(c,'alive'))
    row('enemies on it (mean)',lambda c:g(c,'targetedBy')/g(c,'alive'),'{:8.2f}')
    row('  per living enemy',lambda c:g(c,'targetedBy')/g(c,'enemyTicks'),'{:8.2f}')
    row('dies %',lambda c:100*g(c,'deaths')/g(c,'rounds')); row('dies first %',lambda c:100*g(c,'firstDeath')/g(c,'rounds')); row('death at s',lambda c:g(c,'deathAt')/60/max(1,g(c,'deaths')))
    for i in('engage','kite','retreat','idle'): row(f'  dying on {i} %',lambda c:100*g(c,f'deathIntent.{i}')/max(1,g(c,'deaths')))
    for b,n in enumerate(['0-3','3-6','6-10','10+']): row(f'  dying at {n} m %',lambda c:100*g(c,f'deathDist{b}')/max(1,g(c,'deaths')))
    row('  hit by two in last 3 s %',lambda c:100*g(c,'deathByTwo')/max(1,g(c,'deaths'))); row('  by ring %',lambda c:100*g(c,'deathByRing')/max(1,g(c,'deaths'))); row('  energy left',lambda c:g(c,'deathEnergy')/max(1,g(c,'deaths')))
    for t in('stun','root','silence','slow'): row(f'{t} % of life',lambda c:100*g(c,t)/g(c,'alive'))
    for s in('M2','M2+','SPACE','SPACE+','Q','E','E+','R','R+','F'): row(f'cast {s}',R('cast.'+s),'{:8.2f}')
    for s in('M2','M2+','M2dot','SPACE','SPACE+','Q','E','E+','Edot','F'): row(f'dealt {s}',R('dealt.'+s))
    row('arc hit %',lambda c:100*g(c,'arcHit')/max(1,g(c,'arcHit')+g(c,'arcMiss')))
