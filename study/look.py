import sys; from common import *
O,X,T,S=load(sys.argv[1]); print(len(O),len(T),X.shape, np.isfinite(X).all())
f=O['end']==1; pay=np.where(f,np.nan_to_num(O['pay10'])+REBATE,0)
print('place  fill%  net/fill(10s)  net/order  1s  60s')
for k in range(10):
    m=O['place']==k; g=m&f
    if m.any(): print(k, f"{f[m].mean():.2f} {pay[g].mean():+.3f} {pay[m].mean():+.3f}  {np.nanmean(O['pay1'][g])+.2:+.3f} {np.nanmean(O['pay60'][g])+.2:+.3f}  secs {np.median((O['t1']-O['t0'])[m])/1e9:.0f} ahead {np.median(O['ahead0'][m]):.0f} n {m.sum()}")
for s in np.unique(S):
    print(s,*[f"{pay[(S==s)&(O['place']==k)].mean():+.3f}" for k in np.unique(O['place'])])
