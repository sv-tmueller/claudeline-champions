import json,sys,itertools
# 16-run two-level design, 12 factors
sys.path.insert(0,'.')
R=['ondrel','brimwick','quillon','ysmeer','wrenna','lumeth']; M=['hargrim','durnhal','skerrow']
A={'hargrim':['Q','R','SPACE'],'durnhal':['SPACE','R'],'skerrow':['SPACE']}
F={
'm1dmg':{'kits':{'hargrim.M1.effects.0.effects.0.amount':18,'durnhal.M1.effects.0.effects.0.amount':15,'skerrow.M1.effects.0.effects.0.amount':14}},
'shield':{'kits':{'hargrim.R.effects.0.absorb':60,'hargrim.R.cooldownTicks':480,'durnhal.R.effects.0.effects.0.absorb':45,'durnhal.R.cooldownTicks':480,'skerrow.maxHealth':160}},
'dashcd':{'kits':{'hargrim.SPACE.cooldownTicks':240,'durnhal.SPACE.cooldownTicks':240,'skerrow.SPACE.cooldownTicks':210}},
'hold':{'kits':{'hargrim.E.cooldownTicks':300,'hargrim.M2.effects.0.effects.1.status.percent':50,'durnhal.E.effects.0.effects.2.status.percent':50,'durnhal.E.cooldownTicks':300,'skerrow.M2.effects.0.effects.1.status.percent':50}},
'speed':{'kits':{c+'.moveSpeed':6.3 for c in M}},
'rdmg':{'kits':{'ondrel.M1.effects.0.effects.0.amount':8,'brimwick.M1.effects.0.effects.0.amount':8,'quillon.M1.effects.0.effects.0.amount':9,'ysmeer.M1.effects.0.effects.0.amount':8,'wrenna.M1.effects.0.effects.0.amount':9,'lumeth.M1.effects.0.effects.0.amount':8}},
'rreach':{'kits':{'ondrel.M1.effects.0.lifetimeTicks':24,'brimwick.M1.effects.0.lifetimeTicks':27,'quillon.M1.effects.0.lifetimeTicks':32,'ysmeer.M1.effects.0.lifetimeTicks':27,'wrenna.M1.effects.0.lifetimeTicks':30,'lumeth.M1.effects.0.lifetimeTicks':30}},
'rwalk':{'kits':{**{c+'.M1.movement':'slowed' for c in R},'hargrim.M1.movement':'free','durnhal.M1.movement':'free'}},
'rescape':{'kits':{'ondrel.SPACE.cooldownTicks':720,'brimwick.SPACE.cooldownTicks':900,'quillon.SPACE.cooldownTicks':810,'ysmeer.SPACE.cooldownTicks':810,'wrenna.SPACE.cooldownTicks':810,'lumeth.SPACE.cooldownTicks':720}},
'approach':{'spike':{'approach':A}},
'noretreat':{'spike':{'noRetreat':M}},
'lumheal':{'kits':{'lumeth.M1.effects.0.allyEffects.0.amount':8,'lumeth.M2.effects.0.allyEffects.0.amount':8,'lumeth.M1.cooldownTicks':42}},
}
def rows():
    # columns: products of 4 basic factors, masks 1..15
    masks=[1,2,4,8,15,7,11,13,14,3,5,9]
    out=[]
    for r in range(16):
        out.append([1-2*(bin(r&m).count('1')%2) for m in masks])
    return out
def merge(names,extra=None):
    v={'kits':{},'spike':{'meleeMargin':.5}}
    for n in names:
        for k in('kits','spike'): v[k].update(F[n].get(k,{}))
    return v
if __name__=='__main__':
    vs=[dict(name=f'run{i:02}',**merge([n for n,s in zip(F,r) if s>0])) for i,r in enumerate(rows())]
    json.dump(dict(arenas=['size42'],modes=['2v2'],seeds=[int(sys.argv[2])],tag=sys.argv[1],variants=vs),open(sys.argv[1]+'.json','w'))
