# Petit beat trap/sport à 120 BPM, libre de droits (synthétisé), 16 s, avec montée, impact et whooshs
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, lfilter
SR=44100; BPM=120; B=60/BPM; DUR=16.0
n=int(SR*DUR); L=np.zeros(n); R=np.zeros(n)
t=lambda d: np.arange(int(SR*d))/SR
def add(sig,at,gain=1.0,pan=0.0):
    i=int(at*SR); j=min(n,i+len(sig)); s=sig[:j-i]*gain
    L[i:j]+=s*(1-max(pan,0)); R[i:j]+=s*(1+min(pan,0))
def kick():
    x=t(0.45); f=50+120*np.exp(-x*28); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-x*6.5)+0.3*np.sin(ph)*np.exp(-x*40)
def sub(freq,d):
    x=t(d); env=np.minimum(1,x*60)*np.exp(-x*1.6); return np.tanh(2.2*np.sin(2*np.pi*freq*x))*env*0.55
def bp(sig,lo,hi):
    b,a=butter(2,[lo/(SR/2),hi/(SR/2)],'band'); return lfilter(b,a,sig)
def hp(sig,f):
    b,a=butter(2,f/(SR/2),'high'); return lfilter(b,a,sig)
def clap():
    x=t(0.3); nz=np.random.randn(len(x)); env=np.exp(-x*18)
    for k in (0.01,0.02): env+= (x>k)*np.exp(-(x-k)*60)*0.6
    return bp(nz,900,3500)*env*0.9
def hat(o=False):
    x=t(0.25 if o else 0.06); return hp(np.random.randn(len(x)),7000)*np.exp(-x*(12 if o else 70))*0.35
def whoosh(d=0.5,up=True):
    x=t(d); nz=np.random.randn(len(x)); env=(x/d)**2 if up else (1-x/d)**2
    out=np.zeros_like(nz); seg=len(x)//8
    for k in range(8):
        f=400+ (k/7)*5000 if up else 5400-(k/7)*5000
        out[k*seg:(k+1)*seg]=bp(nz[k*seg:(k+1)*seg],max(200,f*0.6),min(19000,f*1.4))
    return out*env*0.6
def impact():
    x=t(1.6); boom=np.sin(2*np.pi*(38+40*np.exp(-x*8))*x)*np.exp(-x*2.2)
    nz=bp(np.random.randn(len(x)),60,800)*np.exp(-x*5)*0.5
    return (boom+nz)*1.1
# Intro 0-2 s : montée (riser) + tic-tac
riser=bp(np.random.randn(int(SR*2.0)),300,6000)*np.linspace(0,1,int(SR*2.0))**2*0.5
add(riser,0.0)
for k in range(4): add(hat(),k*B,0.8); add(sub(55,0.2),k*B,0.25)
add(whoosh(0.45,True),1.55,0.9)
# Le drop à 2 s
DROP=2.0; add(impact(),DROP,0.9)
notes=[55,55,65.4,49]  # La, La, Do, Sol (graves)
bars=int((DUR-DROP-1.6)/(4*B))
for bar in range(bars+1):
    t0=DROP+bar*4*B
    if t0>DUR-1.6: break
    for beat in range(4):
        tb=t0+beat*B
        if beat in (0,2): add(kick(),tb,1.0)
        if beat==3 and bar%2==1: add(kick(),tb+B/2,0.7)
        if beat in (1,3): add(clap(),tb,0.8)
        for s in range(4 if bar%2 else 2):
            add(hat(s==3 and bar%2==0),tb+s*B/(4 if bar%2 else 2),0.7,pan=0.3 if s%2 else -0.3)
    add(sub(notes[bar%4],4*B*0.95),t0,1.0)
    add(whoosh(0.35,True),t0+4*B-0.35,0.5)
# Fin : impact + queue
add(impact(),DUR-1.6,0.7)
mix=np.stack([L,R],1); mix=np.tanh(mix*0.9); mix/=np.abs(mix).max()*1.05
wavfile.write('beat.wav',SR,(mix*32767).astype(np.int16)); print('beat ok', DUR)
