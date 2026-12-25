#!/usr/bin/env python3
"""Throwaway: damage per second and survival from kit data alone (one target, everything hits, no EX, no ultimate)."""
import json
C=['hargrim','durnhal','skerrow','ondrel','brimwick','quillon','ysmeer','wrenna','lumeth']
def dmg(es,k,near):
    t=0
    for e in es:
        if e['type']=='damage': t+=e['amount']
        if e['type']=='applyStatus' and e['status']['type']=='dot': t+=e['status']['perPulse']*(e['status']['ticks']//30)
        n=1
        if e['type']=='area':
            if e['targets']!='enemies': continue
            n=-(-e['durationTicks']//e['intervalTicks'])
        if 'effects' in e and e['type'] in('area','projectile','meleeArc'): t+=n*dmg(e['effects'],k,near)
        if e['type']=='dash': t+=dmg(e['then'],k,near)
    return t
def reach(s):
    e=s['effects'][0]
    if e['type']=='projectile': return e['speed']*e['lifetimeTicks']/60+e['radius']+.5
    if e['type']=='meleeArc': return e['radius']+.5
    if e['type']=='area': return e['placement'].get('range',e['placement'].get('distance',0))+e['radius']+.5
    return 0
print(f"{'':9} hp  M1/s  all/s  M1 reach  own shields")
R={}
for c in C:
    k=json.load(open(f'/home/claude/github/claudeline-champions-balance-spike/data/kits/{c}.json')); s=k['slots']
    m1=s['M1']; used=0; tot=0
    for n in('M2','Q','E'):
        d=dmg(s[n]['effects'],k,1)
        if d: tot+=d/s[n]['cooldownTicks']*60; used+=(s[n]['windupTicks'])/s[n]['cooldownTicks']
    m=dmg(m1['effects'],k,1)/m1['cooldownTicks']*60
    sh=sum(e.get('absorb',0) for e in s['R']['effects'])+sum(x.get('absorb',0) for e in s['R']['effects'] if e['type']=='area' for x in e['effects'])
    R[c]=(k['maxHealth'],m,tot+m*(1-used),reach(m1),sh)
    print(f"{c:9}{k['maxHealth']:4}{m:6.1f}{tot+m*(1-used):7.1f}{reach(m1):8.1f}{sh:8}")
print('\nDuel at close range: seconds the melee needs to kill (rows) / survives (health and one own shield, both sides)')
print(' '*9+''.join(f'{o[:8]:>14}' for o in C[3:]))
for c in C[:3]:
    print(f'{c:9}'+''.join(f'{(R[o][0]+R[o][4])/R[c][2]:7.1f}/{(R[c][0]+R[c][4])/R[o][2]:<6.1f}' for o in C[3:]))
print('\nHealth lost walking in from the enemy M1 reach to the own one, enemy standing, 5.5 m/s, all abilities')
for c in C[:3]: print(f'{c:9}'+''.join(f'{(R[o][3]-R[c][3])/5.5*R[o][2]:14.0f}' for o in C[3:]))
