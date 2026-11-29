# Agent 制作流程

从仓库根目录执行。用户只需提供人物全身图和中景图。首次运行可并行准备参考资源和角色拆层，两个阶段都结束后再渲染。

## 环境与素材

使用 Python 3.11–3.13、Node.js ≥ 22.12、npm、含 H.264/AAC 的 FFmpeg、ffprobe 及本地 Chrome、Edge 或 Chromium。自定义浏览器可设置 `CHROME_PATH`。用 `python -m venv .venv` 建立环境，PowerShell 运行 `.\.venv\Scripts\Activate.ps1`，Bash 运行 `source .venv/bin/activate`。也可以直接使用虚拟环境中 Python 的绝对路径。

```sh
python -m pip install -r requirements.txt
python -m pip install yt-dlp
npm ci
python tools/init_resources.py
```

最后一条由 Agent 执行。它下载缺失的四条公开 B 站原片，调用 `tools/resources.py` 初始化本地素材，之后可复用。若东爱璃原片的默认音轨下载失败，自动重试同一原片的备用 AAC，并继续做音轨指纹校验。完整资源构建成功才切换 `.local/active.txt`。网络超时可重跑，缓存过期可使用 `--refresh`。当前环境若限制网络或无头 Chrome，由 Agent 申请对应权限，按返回结果继续。

| 源片 | 用途 |
| --- | --- |
| [白神遥](https://www.bilibili.com/video/BV1WFWv6YEJt/) | 主声轨、底纹与本地片尾 |
| [东爱璃](https://www.bilibili.com/video/BV1UVWi6kE5v/) 与 [早稻叽](https://www.bilibili.com/video/BV1iLsr66EVv/) | 固定配乐的同步音轨 |
| [流浪剑士 · Lulu](https://www.bilibili.com/video/BV1jLsE6GEty/) | 运镜参考。制作时使用已校准的 V07 相机数据 |

如已有完整本地源，`python tools/resources.py --haruka PATH --lovely PATH --wase PATH --lulu PATH` 可直接导入。源码只发布构图、运动、效果与工具，源片和重建数据保存在本地。

## 为新图定位和绑定

```sh
python tools/rig.py init work/my-cut --character "/path/to/character.png" --midground "/path/to/midground.png"
```

1. 读取规范化的 `inputs/character.png` 和 `generated/guide.jpg`。在这张裁切后的图上定位，不使用输入文件含空白边距时的坐标。已有作品继续编辑原目录。复杂背景可从原图分割灰度人物蒙版，在初次导入时加 `--matte`。
2. 按[镜头标记](camera.md)填写人物本体的高度、双眼、服饰、鞋和代表性细节的位置。有腰带或腰缝时，在图上标出这条腰线的两端，再标出领口中心到骨盆中心的躯干轴。镜头取二者交点，斜腰带上的装饰扣可以偏离这个位置。道具和飘带可以越过人物框。需要独立展示的物件须有可单独绘制的图层。检查从鞋扫向道具、再扫向表情的两个落点。
3. 按[绑定说明](rigging.md)拆层。查看纹理走向，用各发束真实中心线从发根标到自由端，保留前后遮挡。标出胸口衣身的两个受力区与支撑边界，使皮肤、衣料、饰边连续变形。对头发和衣身，分别检查发梢的延迟和表情特写刹车后的衰减。确实不适用的材质在 rig 中写明。对露出的遮挡区使用补底，膝部、衣摆及道具则按当前角色姿势绑定。
4. 坐姿有自由下垂的双腿时，用 `seatedKick` 分别绑定髋与膝。特写前两腿开始反相摆动，小腿达到约 40° 总行程，落版渐收至约 20°。对照 F105 与 F147 相反的两次摆动极值，补齐露出的裙、原被覆盖的后腿及膝部过渡。鞋子踏地时保留支撑。挑一个可见的道具装饰响应入镜，例如羽翼同步扇动。补全层可放在身体后方，独立插镜需检查道具轮廓有无夹带手指和衣料。
5. 填写名称、短显示名、称号和两条台词。启用默认文字、分带故障、闪白、四层拖影、风摆和回弹。中景先使用默认适配，从落版预览判断实际可见范围。需要修正时优先确认素材边界，再按清楚的遮挡或构图原因调整尺度和中心。[画面设置](format.md) · [特效说明](visual-effects.md)

## 检查和交付

```sh
python tools/rig.py check work/my-cut
npm run review -- work/my-cut --scale 0.5
npm run study -- work/my-cut --scale 0.5
npm run render -- work/my-cut
```

`check` 重新准备图层并检查绑定。`review` 生成 `build/review.png`，从片头、腿、两次快扫、表情特写、独立道具、全身和片尾抽取实际渲染帧。F167 检查杖尖或代表性细节的天蓝分层，F256 看衣身刹停，F270 看眼睛附近的构图，F320 检查插镜是否能独立遮满画面，F492 检查人物、中景和标题的相对大小。若发梢或胸口移动难辨，用固定机位对照启用和关闭对应绑定时的局部，再检查实拍摄像机下的效果。

`build/material-study.png` 展示固定取景下的实际材质形变。`build/material-study.json` 另列每束发从根到梢五处在一个周期内的理论纵向行程，单位为立绘像素和人物高度百分比。若行程已足够而成片发尾仍然停在原地，应检查这段纹理的归属、图层顺序与补底。

`npm run preview -- work/my-cut` 可以逐帧拖动或带音播放。`npm run still -- work/my-cut --frame 270` 可输出单帧。全尺寸成片为 1080 × 1920、60 fps、892 帧，含立体声 AAC。交付实际路径、预览、启用的特效与适用范围，并告诉用户可调节哪些内容。
