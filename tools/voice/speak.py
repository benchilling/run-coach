# Speaks every line in /tmp/voice/lines.json into /tmp/voice/wav. Lines already there are kept.
import json,sys,os,numpy as np,soundfile as sf
import sherpa_onnx
M=os.environ.get('KOKORO','kokoro-en-v0_19').rstrip('/')+'/'; os.makedirs('/tmp/voice/wav',exist_ok=True); L=json.load(open('/tmp/voice/lines.json'))
m=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=M+'model.onnx',voices=M+'voices.bin',tokens=M+'tokens.txt',data_dir=M+'espeak-ng-data'),num_threads=2)
t=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=m,max_num_sentences=1))
# each line is spoken inside its own short breath, then trimmed; single words are slowed a little
for pack in ('base','mi','km'):
    for id,text in L[pack]:
        f=f'/tmp/voice/wav/{pack}-{id}.wav'
        if os.path.exists(f): continue
        r=t.generate(text,sid=1,speed=0.92 if len(text.split())<4 else 0.97); a=np.array(r.samples,dtype='float32'); k=np.where(np.abs(a)>0.012)[0]
        a=a[max(0,k[0]-480):k[-1]+1400] if len(k) else a; sf.write(f,a,r.sample_rate)
    print(pack,'done',flush=True)
