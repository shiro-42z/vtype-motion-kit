# V-Type Motion Kit

用一张人物全身立绘和一张独立中景图，制作 1080 × 1920、60 fps 的角色展示。沿用 Lulu 版的特写顺序、两次快扫和全身落版时机。换角色时，Agent 重新标记镜头落点、拆分可动部位、配置文案与特效。成片共 892 帧，约 14.87 秒。

## 安装

需要 Python 3.11–3.13、Node.js 22.12 或以上版本、带 `libx264` 与 AAC 编码器的 FFmpeg、ffprobe，以及本地 Chrome、Chromium 或 Edge。从仓库根目录执行：

```sh
python -m venv .venv
```

在 PowerShell 中运行 `.\.venv\Scripts\Activate.ps1`，在 Bash 中运行 `source .venv/bin/activate`，再安装依赖：

```sh
python -m pip install -r requirements.txt
npm ci
```

若浏览器安装在自定义位置，将 `CHROME_PATH` 设为浏览器可执行文件的绝对路径。

## 首次准备参考资源

从下面四个 B 站页面手动取得源片，保留原始开头和音画时序。前三个文件用于重建固定 BGM，Lulu 用于提取镜头运动。主参考还提供可选的背景底纹与片尾。

| 本地导入参数 | 需要的内容 | 来源 |
| --- | --- | --- |
| `--haruka` | 完整视频及音轨 | [白神遥展示](https://www.bilibili.com/video/BV1WFWv6YEJt/) |
| `--lovely` | 原始音轨，可用带音轨的视频 | [BV1UVWi6kE5v](https://www.bilibili.com/video/BV1UVWi6kE5v/) |
| `--wase` | 原始音轨，可用带音轨的视频 | [BV1iLsr66EVv](https://www.bilibili.com/video/BV1iLsr66EVv/) |
| `--lulu` | 原始视频轨 | [流浪剑士 · Lulu](https://www.bilibili.com/video/BV1jLsE6GEty/) |

将命令中的路径替换为本机文件。若主参考的音轨、视频轨是两个文件，可先用 `ffmpeg -i 视频轨 -i 音轨 -map 0:v:0 -map 1:a:0 -c copy haruka.mp4` 合并。

```sh
python tools/resources.py --haruka "/path/to/haruka.mp4" --lovely "/path/to/lovely.mp4" --wase "/path/to/wase.mp4" --lulu "/path/to/lulu.mp4"
```

初始化读取本地源片，校验音频指纹，再生成镜头曲线、固定配乐与视觉素材。完成后可在本机的多个作品间复用。生成结果保存在 Git 忽略的 `.local/`。

## 制作自己的角色展示

将两张图及作品文案交给能够读图、编辑文件和执行命令的 Agent，指定本仓的 [AGENTS.md](AGENTS.md) 作为入口。完整流程见[制作技能](skills/make-vtype/SKILL.md)。手动操作时，从建立作品开始：

```sh
python tools/rig.py init work/my-cut --character "/path/to/character.png" --midground "/path/to/midground.png"
```

角色以透明 PNG 为佳。纯色底图会尝试自动去底，复杂背景可用 `--matte` 传入同尺寸灰度遮罩。中景可使用任意形状的透明图，也可使用完整背景画面。

1. 打开作品的 `generated/guide.jpg`，在 `rig.json` 标出脸、服装、脚、代表性细节与全身中心。按实际轮廓为头发、衣摆、关节或道具定义遮罩、转轴和动作。新建作品先提供完整角色轮廓，分层精度由 Agent 或制作者控制。
2. 在 `project.json` 填写标题、名字和台词，选择背景、片尾与特效。天蓝分层拖影、行错位故障与闪白均可选，可按帧、时间段或整体运动量控制。字段与分镜表见[配置说明](docs/format.md)。
3. 重新生成图层，抽查特写，播放预览，最后输出成片：

```sh
python tools/rig.py prepare work/my-cut
npm run still -- work/my-cut --frame 167
npm run preview -- work/my-cut
npm run render -- work/my-cut
```

预览命令会显示本机地址，按 Ctrl+C 结束。默认输出 `work/my-cut/build/showcase.mp4`。可用 `--scale 0.5` 快速试渲染，或用 `--output` 指定成片路径。

## 目录

| 位置 | 内容 |
| --- | --- |
| `AGENTS.md`、`skills/make-vtype/` | Agent 入口与从读图到验片的工作流 |
| `template/` | 创建作品时复制的画面配置与绑定配置 |
| `storyboard/` | 分镜节奏、镜头焦点、固定 BGM 的导入标识 |
| `tools/` | 素材导入、相机曲线拟合、角色拆层、动画、预览和视频渲染 |
| `effects/` | 可按作品启用的画面特效 |
| `work/`、`.local/` | 本地作品、渲染输出与手动导入的参考资源 |

代码使用 [MIT 许可证](LICENSE)。B 站源片、音乐和角色原画由使用者另行取得。
