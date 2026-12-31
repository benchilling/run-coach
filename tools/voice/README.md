# The coach's voice

Only needed when a line in `guide.js` changes. All lines are recorded with the same voice, so a change means recording that line again.

1. Get the model: `kokoro-en-v0_19.tar.bz2` from the `tts-models` release of https://github.com/k2-fsa/sherpa-onnx (Apache 2.0). Unpack it.
2. `pip install sherpa-onnx==1.12.26 sherpa-onnx-core==1.12.26 soundfile numpy`. Version 2 does not read this model. `ffmpeg` is needed too.
3. `node tools/voice/lines.js`
4. `KOKORO=path/to/kokoro-en-v0_19 python3 tools/voice/speak.py` (voice 1, about half an hour for everything)
5. `python3 tools/voice/pack.py`
6. `node tests/guide-test.js` and `node tools/build.js`
