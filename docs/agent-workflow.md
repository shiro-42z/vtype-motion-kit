# Agent 制作流程

以下操作由收到制作任务的 Agent 在仓库根目录执行。用户提供角色立绘、中景和想展示的文字。首次制作时准备环境与参考资源。如果只是修改已有作品，先读取作品配置，直接从受影响的阶段继续。

## 1. 准备本地工具

检查 Python 3.11–3.13、Node.js ≥ 22.12、npm、FFmpeg、ffprobe 和本机 Chrome、Chromium 或 Edge。FFmpeg 需要支持 `libx264` 和 AAC。自定义浏览器路径可通过 `CHROME_PATH` 指定。

先复用项目的虚拟环境。新环境用 `python -m venv .venv` 创建，PowerShell 用 `.\.venv\Scripts\Activate.ps1` 激活，Bash 用 `source .venv/bin/activate`。在同一环境中安装所需依赖。

```sh
python -m pip install -r requirements.txt
python -m pip install yt-dlp
npm ci
```

## 2. 首次初始化参考素材

读取 `.local/active.txt` 指向的资源目录。若目录中已有 `music.m4a`、`camera.json`、`background-rows.png`、`background-grain.png` 和完整的 `ending/000.png` 至 `ending/168.png`，直接进入作品制作。否则在 `.local/sources/` 检查下表中的源片，并由 Agent 下载缺少的项。

| 参数 | 来源 | 用途 |
| --- | --- | --- |
| `--haruka` | [白神遥 · BV1WFWv6YEJt](https://www.bilibili.com/video/BV1WFWv6YEJt/) | 主音轨、背景纹理与参考片尾，需要完整音视频 |
| `--lovely` | [BV1UVWi6kE5v](https://www.bilibili.com/video/BV1UVWi6kE5v/) | 与主音轨同步的第一条配乐参考 |
| `--wase` | [BV1iLsr66EVv](https://www.bilibili.com/video/BV1iLsr66EVv/) | 第二条配乐参考 |
| `--lulu` | [流浪剑士 · Lulu · BV1jLsE6GEty](https://www.bilibili.com/video/BV1jLsE6GEty/) | 参考视频轨，用于拟合运镜与两次快扫 |

首次下载可在 PowerShell 或 Bash 执行以下单行命令。续做时只传缺失的 URL。yt-dlp 使用 BV 号命名文件，调用 FFmpeg 合并音视频并输出最终路径。保留原始开头、帧序和音轨。

```sh
python -m yt_dlp --ignore-config --no-playlist -t mkv -P .local/sources -o '%(id)s.%(ext)s' --print after_move:filepath 'https://www.bilibili.com/video/BV1WFWv6YEJt/' 'https://www.bilibili.com/video/BV1UVWi6kE5v/' 'https://www.bilibili.com/video/BV1iLsr66EVv/' 'https://www.bilibili.com/video/BV1jLsE6GEty/'
```

将下载结果交给资源构建脚本。已有匹配的本地源片时，可直接传入它们的实际路径。

```sh
python tools/resources.py --haruka .local/sources/BV1WFWv6YEJt.mkv --lovely .local/sources/BV1UVWi6kE5v.mkv --wase .local/sources/BV1iLsr66EVv.mkv --lulu .local/sources/BV1jLsE6GEty.mkv
```

构建脚本校验前三条音轨的指纹，重建固定 BGM，从 Lulu 原片提取镜头曲线，并生成背景底纹和片尾。所有产物完成后才更新 `.local/active.txt`。如果指纹校验失败，核对报错的 BV 号与文件开头，重新获取对应源片后再构建。若访问需要用户登录或授予网络权限，向用户说明需要协助的具体一步，得到访问权限后由 Agent 继续。

## 3. 建立作品和绑定

以下命令中的 `work/my-cut` 替换为实际作品目录，两个输入路径取自用户提供的文件。首次创建后，迭代沿用该目录中的配置。

```sh
python tools/rig.py init work/my-cut --character "/path/to/character.png" --midground "/path/to/midground.png"
```

1. 查看 `inputs/character.png` 和 `generated/guide.jpg`。复杂背景需要先从同一张立绘提取灰度人物遮罩，再在初始化命令中加 `--matte 遮罩路径`。遮罩与输入原图尺寸一致。
2. 在 `rig.json` 标出脸、服装或腰身、脚部、标志性细节和全身构图中心。标志性细节可以选手、道具或服饰装饰，按这张立绘最值得展示的部位决定。
3. 沿线稿拆出会在相应特写中运动的发片、衣摆、关节和道具。为较大的遮挡留出补底。给发片错开相位，让波动从根部传向发尾。给关节设置转轴和父子关系，让回弹与入镜衔接。检查接缝、重影和露底，再确定最终幅度。
4. 在 `project.json` 填写角色名、称号和台词，配置中景的显现时机。按用户偏好选择天蓝分层拖影、行错位故障或闪白，并指定生效时段。具体字段和帧表见[配置说明](format.md)。

## 4. 预览、渲染与交付

改过拆层或绑定后重建图层。改文案或特效时，刷新预览即可。用静帧核对各镜头焦点，用连续播放核对动作衔接和节拍。

```sh
python tools/rig.py prepare work/my-cut
npm run still -- work/my-cut --frame 167
npm run preview -- work/my-cut
```

帧 120、167、250 和 320 可分别检查脚部、代表性细节、表情与插镜。帧 391 和 492 可看全身拉远与落版，帧 620 和 790 可看两段片尾。预览命令会输出本机地址。完成检查后结束预览服务，执行全尺寸渲染。

```sh
npm run render -- work/my-cut
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames,duration -of compact work/my-cut/build/showcase.mp4
```

核对 1080 × 1920、60 fps、892 个视频帧与 AAC 音轨，将成片实际路径交给用户。快速试渲染可加 `--scale 0.5`，如需指定交付位置可加 `--output`。
