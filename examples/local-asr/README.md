# 本地普通话语音输入验证

在仓库根目录运行以下命令。安装需要 Node.js 22.19 或以上、`tar` 和网络。运行时从回环地址提供已下载的模型和 WASM，语音在浏览器 Worker 中识别。

```sh
npm run setup:asr
npm run start:asr
```

打开 [本地验证页](http://127.0.0.1:4181/)。端口被占用时，可用 `PORT=4182 npm run start:asr` 启动。

- 「试一条合成样本」应转出「去温室看看土壤湿度」。样本由本项目集成的 Mili TTS 苏晴音色合成。
- 「开始短录音」后按浏览器提示授权。单次至多录 8 秒，停止后在草稿框编辑文字。
- 停止、取消和离开页面会释放音轨。取消或识别失败时保留草稿。录音与转写仅用于独立验证页。

## 验收记录

原型在 Chrome Worker 中通过 12 条干净合成短句、6 条对应加噪版本和 1 条静音样本。干净组字错率为 6.37%，游戏关键词命中 19/26。加噪组分别为 9.21% 和 11/15。虚拟麦克风检查覆盖了授权后转写、停止、取消和策略拒绝。上述数字只代表这批合成语音，转写宜先作为可编辑草稿。

## 依赖来源

- [中文 Zipformer Small CTC int8 模型](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01)，Apache-2.0。安装脚本固定官方归档和解包文件的 SHA-256。
- [Sherpa-ONNX](https://github.com/k2-fsa/sherpa-onnx) 和 [Sherpaw 浏览器封装](https://github.com/sumimakito/sherpaw)，Apache-2.0。浏览器包版本锁定在示例的 `package-lock.json`。
- [Mili TTS](https://github.com/kevinzhow/mili-tts) 提供合成样本使用的苏晴音色。
