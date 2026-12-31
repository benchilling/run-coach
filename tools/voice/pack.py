# Turns the spoken lines into three packs of fixed size MP3 frames, and an index of where each line starts.
import json,sys,os,subprocess,hashlib,numpy as np,soundfile as sf
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','voice'); os.makedirs(OUT,exist_ok=True); L=json.load(open('/tmp/voice/lines.json')); BYTES=96; partial='--partial' in sys.argv
def enc(a):
    sf.write('/tmp/voice/_t.wav',a,24000,subtype='PCM_16'); subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/voice/_t.wav','-af','highpass=f=90,acompressor=threshold=-22dB:ratio=3:attack=5:release=80:makeup=4dB,alimiter=limit=0.89:level=false','-ac','1','-ar','24000','-c:a','libmp3lame','-b:a','32k','-reservoir','0','-write_xing','0','-id3v2_version','0','-f','mp3','/tmp/voice/_t.mp3'],check=True); b=open('/tmp/voice/_t.mp3','rb').read()
    assert len(b)%BYTES==0,len(b)%BYTES; F=[b[i:i+BYTES] for i in range(0,len(b),BYTES)]; assert all(f[0]==0xff and f[1]&0xe0==0xe0 for f in F); return F
def loud(a):
    n=len(a)//480; e=np.sqrt((a[:n*480].reshape(n,480)**2).mean(1)); act=e[e>max(e)*0.1]; r=np.sqrt((act**2).mean()); return np.clip(a*(0.13/r),-0.99,0.99)
idx={}; sha={}; size={}
sil=enc(np.zeros(24000,dtype='float32')); quiet=sil[20]
for pack in ('base','mi','km'):
    data=[quiet] if pack=='base' else []; idx[pack]={}
    for id,_ in L[pack]:
        f=f'/tmp/voice/wav/{pack}-{id}.wav'
        if not os.path.exists(f):
            if partial: continue
            raise SystemExit('missing '+f)
        a,_sr=sf.read(f,dtype='float32'); F=enc(loud(a)); idx[pack][id]=[len(data),len(F)]; data+=F
    b=b''.join(data); open(f'{OUT}/{pack}.mp3','wb').write(b); sha[pack]=hashlib.sha256(b).hexdigest(); size[pack]=len(b)
js='// Written by the voice build: where each line starts in its pack, in frames of 24 ms. Voice: Kokoro 82M, Apache 2.0.\n(function (r) { r.Voice = '+json.dumps({**idx,'quiet':0,'sha':sha,'size':size},separators=(',',':'))+"; if (typeof module !== 'undefined') module.exports = r.Voice; })(typeof window !== 'undefined' ? window : globalThis);\n"
open(OUT+'/index.js','w').write(js); print(size,{k:len(v) for k,v in idx.items()},len(js))
