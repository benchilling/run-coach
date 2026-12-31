# Listens to every line, and records the unclear ones again until a speech recogniser hears the right words.
#   SUPERTONIC=... WHISPER=path/to/sherpa-onnx-whisper-base.en python3 retake.py s3
import json,os,sys,re,difflib,numpy as np,soundfile as sf,sherpa_onnx as s
who=sys.argv[1]; out=f'/tmp/voice/wav-{who}'; L=json.load(open('/tmp/voice/lines.json')); W=os.environ['WHISPER'].rstrip('/')+'/base.en-'; d=os.environ['SUPERTONIC'].rstrip('/')+'/'
ear=s.OfflineRecognizer.from_whisper(encoder=W+'encoder.int8.onnx',decoder=W+'decoder.int8.onnx',tokens=W+'tokens.txt',num_threads=2)
t=s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=d+'duration_predictor.int8.onnx',text_encoder=d+'text_encoder.int8.onnx',vector_estimator=d+'vector_estimator.int8.onnx',vocoder=d+'vocoder.int8.onnx',tts_json=d+'tts.json',unicode_indexer=d+'unicode_indexer.bin',voice_style=d+'voice.bin'),num_threads=2)))
ONE='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TEN={20:'twenty',30:'thirty',40:'forty',50:'fifty',60:'sixty',70:'seventy',80:'eighty',90:'ninety'}
def word(n): return ONE[n] if n<20 else TEN[n//10*10]+(' '+ONE[n%10] if n%10 else '') if n<100 else (word(n//100)+' '+('oh ' if 0<n%100<10 else '')+(word(n%100) if n%100 else 'minutes'))
norm=lambda x: re.sub(r"[^a-z' ]",' ',re.sub(r'\d+',lambda m:' '+word(int(m.group()))+' ',x.lower().replace('all right','alright').replace("would've",'would have').replace('1st','first').replace('#','number ').replace(':','').replace('-',' '))).split()
def heard(a,sr,text):   # said twice in a row, because the recogniser stumbles over very short clips
    z=np.zeros(sr//3,'float32'); x=np.concatenate([z,a,z]+([np.zeros(sr//2,'float32'),a,z] if len(a)<sr*2.2 else [])); q=ear.create_stream(); q.accept_waveform(sr,x); ear.decode_stream(q); h=norm(q.result.text); w=norm(text); return max(difflib.SequenceMatcher(None,w,h).ratio(),difflib.SequenceMatcher(None,w+w,h).ratio()),q.result.text.strip()
def one(text,speed,steps):
    c=s.GenerationConfig(); c.sid=int(who[1:]); c.speed=speed; c.num_steps=steps; c.extra={'lang':'en'}; c.silence_scale=0.8; r=t.generate(text,c); a=np.array(r.samples,dtype='float32'); k=np.where(np.abs(a)>0.01*max(1e-6,np.abs(a).max()))[0]; q=r.sample_rate//50; return a[max(0,k[0]-q):k[-1]+3*q],r.sample_rate
def take(text,speed,steps):   # sentences apart, with a breath between them
    P=re.split(r'(?<=[.?!])\s+',text); out=[]
    for i,p in enumerate(P):
        a,sr=one(p,speed,steps); out+=[a]+([np.zeros(int(sr*0.26),'float32')] if i<len(P)-1 else [])
    return np.concatenate(out),sr
bad=0; calls=lambda id: re.match(r'(first_|last_|n\d+_|block)',id)
for pack in sys.argv[2:] or ('base','mi','km'):
    for i,(id,text) in enumerate(L[pack]):
        if id.startswith('count'): continue
        f=f'{out}/{pack}-{id}.wav'
        if calls(id) and not os.path.exists(f+'.ok'): a,sr=take(text,0.95,14); sf.write(f,a,sr); open(f+'.ok','w').close()
        if os.path.exists(f+'.heard'): continue
        a,sr=sf.read(f,dtype='float32'); best=heard(a,sr,text); keep=None
        for sp,st in ((0.95,20),(0.9,16),(1.0,18),(0.86,20),(0.92,24),(0.98,12),(0.88,14)):
            if best[0]>=0.93: break
            b,sr=take(text,sp,st); h=heard(b,sr,text)
            if h[0]>best[0]: best,keep=h,b
        if keep is not None: sf.write(f,keep,sr)
        if best[0]>=0.9: open(f+'.heard','w').close()
        else: bad+=1; print(f'{pack} {id} {best[0]:.2f}  {text[:80]}  ->  {best[1][:100]}',flush=True)
    print(pack,'checked',flush=True)
print('still unclear:',bad)
