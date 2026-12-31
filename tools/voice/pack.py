# Turns the spoken lines into three packs of fixed size MP3 frames, and an index of where each line starts.
#   python3 pack.py 3    (the same voice name that speak.py was given)
import json,sys,os,subprocess,hashlib,numpy as np,soundfile as sf
who=sys.argv[1] if len(sys.argv)>1 else '3'; SRC=f'/tmp/voice/wav-{who}'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','voice'); os.makedirs(OUT,exist_ok=True); L=json.load(open('/tmp/voice/lines.json')); BYTES=144
def enc(a,sr):   # a light touch only: rumble out, gentle levelling, no clipping
    sf.write('/tmp/voice/_t.wav',a,sr,subtype='PCM_16'); subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/voice/_t.wav','-af','highpass=f=70,acompressor=threshold=-18dB:ratio=1.8:attack=12:release=180:makeup=1.5dB,alimiter=limit=0.9:level=false','-ac','1','-ar','24000','-c:a','libmp3lame','-b:a','48k','-reservoir','0','-write_xing','0','-id3v2_version','0','-f','mp3','/tmp/voice/_t.mp3'],check=True); b=open('/tmp/voice/_t.mp3','rb').read()
    assert len(b)%BYTES==0,len(b)%BYTES; F=[b[i:i+BYTES] for i in range(0,len(b),BYTES)]; assert all(f[0]==0xff and f[1]&0xe0==0xe0 for f in F); return F
def level(a,sr):
    n=len(a)//(sr//50); e=np.sqrt((a[:n*(sr//50)].reshape(n,sr//50)**2).mean(1)); act=e[e>max(e)*0.12]; return np.clip(a*(0.12/np.sqrt((act**2).mean())),-0.99,0.99)
idx={}; sha={}; size={}; lead=json.load(open(SRC+'/lead.json')); quiet=enc(np.zeros(24000,dtype='float32'),24000)[20]
for pack in ('base','mi','km'):
    data=[quiet] if pack=='base' else []; idx[pack]={}
    for id,_ in L[pack]:
        a,sr=sf.read(f'{SRC}/{pack}-{id}.wav',dtype='float32'); a=level(a,sr)
        F=enc(a,sr); idx[pack][id]=[len(data),len(F)]; data+=F
    b=b''.join(data); open(f'{OUT}/{pack}.mp3','wb').write(b); sha[pack]=hashlib.sha256(b).hexdigest(); size[pack]=len(b)
js='// Written by tools/voice/pack.py: where each line starts in its pack, in frames of 24 ms.\n(function (r) { r.Voice = '+json.dumps({**idx,'quiet':0,'lead':lead,'sha':sha,'size':size},separators=(',',':'))+"; if (typeof module !== 'undefined') module.exports = r.Voice; })(typeof window !== 'undefined' ? window : globalThis);\n"
open(OUT+'/index.js','w').write(js); print(size,{k:len(v) for k,v in idx.items()},lead,len(js))
