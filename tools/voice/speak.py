# Speaks every line in /tmp/voice/lines.json into /tmp/voice/wav-<voice>. Lines already there are kept.
#   KOKORO=path/to/kokoro-multi-lang-v1_0 python3 speak.py 3        (3 is the voice "heart")
#   SUPERTONIC=path/to/sherpa-onnx-supertonic-3-... python3 speak.py s3   (another engine, voice 3)
import json,os,sys,numpy as np,soundfile as sf,sherpa_onnx as s
who=sys.argv[1] if len(sys.argv)>1 else '3'; out=f'/tmp/voice/wav-{who}'; os.makedirs(out,exist_ok=True); L=json.load(open('/tmp/voice/lines.json')); cfg=s.GenerationConfig()
if who[0]=='s':
    d=os.environ['SUPERTONIC'].rstrip('/')+'/'; m=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=d+'duration_predictor.int8.onnx',text_encoder=d+'text_encoder.int8.onnx',vector_estimator=d+'vector_estimator.int8.onnx',vocoder=d+'vocoder.int8.onnx',tts_json=d+'tts.json',unicode_indexer=d+'unicode_indexer.bin',voice_style=d+'voice.bin'),num_threads=2); cfg.sid=int(who[1:]); cfg.num_steps=14; cfg.extra={'lang':'en'}; PACE=0.95
else:
    d=os.environ['KOKORO'].rstrip('/')+'/'; m=s.OfflineTtsModelConfig(kokoro=s.OfflineTtsKokoroModelConfig(model=d+'model.onnx',voices=d+'voices.bin',tokens=d+'tokens.txt',data_dir=d+'espeak-ng-data',lexicon=d+'lexicon-us-en.txt,'+d+'lexicon-zh.txt'),num_threads=2); cfg.sid=int(who); PACE=1.0
t=s.OfflineTts(s.OfflineTtsConfig(model=m,max_num_sentences=1)); cfg.silence_scale=0.6
def say(text,speed):
    cfg.speed=speed; r=t.generate(text,cfg); a=np.array(r.samples,dtype='float32'); k=np.where(np.abs(a)>0.01*max(1e-6,np.abs(a).max()))[0]; q=r.sample_rate//50; return (a[max(0,k[0]-q):k[-1]+3*q] if len(k) else a),r.sample_rate
# Countdowns are said word by word and set a steady beat apart. lead: seconds from the start to "go".
def count(parts,beat,go):
    W=[say(x,0.88) for x in parts]; sr=W[0][1]; y=np.zeros(int(sr*(beat*3+1.2)),'float32')
    for i,(a,_) in enumerate(W): k=int(sr*(i*beat-(go if i==3 else 0))); y[k:k+len(a)]+=a
    e=np.where(np.abs(y)>0.01)[0][-1]; return y[:e+sr//20],sr,round(beat*3+0.02,2)
lead={}
for pack in ('base','mi','km'):
    for id,text in L[pack]:
        f=f'{out}/{pack}-{id}.wav'
        if os.path.exists(f): continue
        if id.startswith('count'): a,sr,lead[id]=count(['Three,','Two,','One,','Go!'],0.9,0) if id.endswith('1') else count(['Three!','Two!','One!','And go!'],0.88,0.2); json.dump(lead,open(out+'/lead.json','w'))
        else: a,sr=say(text,PACE)
        sf.write(f,a,sr)
    print(pack,'done',flush=True)
