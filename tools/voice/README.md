# The coach's voice

Only needed when a line in `guide.js` changes. Every line is a whole sentence said in one go, and common lines have two or three takes. Keep it that way: single words glued together sound like a machine.

1. Get a model from the `tts-models` release of https://github.com/k2-fsa/sherpa-onnx and unpack it. The current voice is number 3 of `sherpa-onnx-supertonic-3-tts-int8-2026-05-11` (Supertonic 3 by Supertone, OpenRAIL-M). Its licence asks us to say that the voice is made by a computer, so keep that line in the app.
2. `pip install sherpa-onnx==1.13.8 sherpa-onnx-core==1.13.8 soundfile numpy`. `ffmpeg` is needed too.
3. `node tools/voice/lines.js`
4. `SUPERTONIC=path/to/sherpa-onnx-supertonic-3-tts-int8-2026-05-11 python3 tools/voice/speak.py s3` (about a quarter of an hour for everything)
5. `WHISPER=path/to/sherpa-onnx-whisper-base.en python3 tools/voice/retake.py s3`, with `SUPERTONIC` set as above. It listens to every line and records unclear ones again. The recogniser is in the `asr-models` release of the same project.
6. `python3 tools/voice/pack.py s3`
7. `node tests/guide-test.js` and `node tools/build.js`

Never copy the voice of a real person who has not agreed to it.
