# 瑞娅 · 终刻王女 · V07 冲锋版

示例保存原版金冕六芒的分层、镜头曲线、演出、卡点、四层天蓝拖影与两行台词。跟随通用模板从两张图制作新角色时，使用仓库首页的制作流程。

## 重建成片

在仓库根目录准备 Node.js、Python、FFmpeg 和 Chrome 或 Chromium。依赖安装和自定义浏览器配置见[环境说明](../../docs/agent-workflow.md#环境与素材)。Python 环境需安装 `requirements.txt` 和 `yt-dlp`，Node 依赖通过 `npm ci` 安装。

```sh
python tools/demo.py
```

输出到 `work/v07-charge/build/v07-charge.mp4`。脚本下载和初始化缺失的 B 站参考资源，重新生成角色透明帧和胸口材质，再把镜头、金冕法阵、文字、故障和拖影合成进成片。输出为 1080 × 1920、60 fps、892 帧、48 kHz AAC 双声道。构建时约需 2 GB 临时空间，成功后只保留成片与可复用的参考资源。

可通过 `--output 路径` 改变交付位置，`--workers 2` 限制人物序列的并行进程数。传入本地保存的 V07 时，`--reference 原片.mp4` 会检查原片规格并输出全片 SSIM。不同浏览器、字体或 B 站转码批次可能产生少量像素差异。原版拉丁标题的字体为 Impact，构建时读取本机字体，缺失时使用系统粗体。

## 项目素材

- `scene/` 保存原版 V07 的场景脚本、相机数据、法阵、文字、法杖、发束和拖影图层。`scene/assets/crown-copy.js` 保存「终刻王女」「以布伦希尔德的名义」「瑞世糖冲锋！」。
- `character/` 保存重建 V05 底层人物表演及 V07 上身回弹所需的 Python 脚本、拆层与参数。跑完整片时由仓库的 `tools/demo.py` 和 `tools/render-demo.mjs` 调度。
- 配乐、底纹和片尾由仓库的[参考资源初始化流程](../../docs/agent-workflow.md#环境与素材)生成。示例美术为瑞娅二创，代码按仓库 MIT 许可证发布，示例角色与品牌适用各自权利。Noto Sans SC 字形子集随 [SIL OFL 1.1](scene/assets/OFL-NotoSansSC.txt) 提供。
