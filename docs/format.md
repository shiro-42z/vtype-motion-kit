# 作品配置

每个作品在 `work/<作品>/` 保存自己的 `project.json`、`rig.json`、`inputs/` 与生成目录。改绑定后用 `python tools/rig.py check work/<作品>` 重新准备。改文字或效果时刷新预览即可。

## 镜头与画幅

镜头以输出帧 0 起算，在 480 × 852 的设计画幅上求值，最终以 60 fps 输出到 1080 × 1920。0–59 为开场与人物分带曝光，60–119 为服饰，120–163 为鞋，164–247 为代表性细节，248–303 为表情，304–375 为独立插镜，376–553 为全身与角色卡，554–891 为两段片尾。快扫跨越对应的名义切点。位置、旋转、放大率及快门曝光使用同一相机谱，构图按新画的可见部位适配。[镜头标记与曲线](camera.md)

`project.json` 的 `midground.mode` 可取 `auto`、`object` 或 `cover`。自动模式测量透明图中实际可见的边界；透明物件按落版人物高度限制显示长边，近乎不透明且铺到画布四边的场景图按比例铺满。可用 `midground.bounds` 指定素材中的可见范围 `[左,上,右,下]`（0–1），用 `center` 指定画面中心位置，用 `scale` 微调尺寸。`midgroundReveal` 配置从显现到完全展开的帧区间。`midgroundOpacity`、`parallax` 分别控制不透明度与对镜头位移的跟随量。

## 作品文案与特效

`name` 是人物名，`displayName` 是开场和卡面的短显示名，`title` 为称号，`quotes` 为台词数组，`tag` 为卡片小标签。`brandLines` 默认两行大写。`background` 取 `reference` 使用已重建的背景纹理，取 `plain` 使用纸色。`ending` 取 `reference` 使用本地重建的参考片尾，取 `titles` 使用作品自己的文字片尾。

`effects` 默认启用 `typography`、`glitch`、`flash`、`trail` 四条 V07 轨。单项可设 `enabled: false`，或调整 `opacity`、`frames`、`ranges`。`effects: []` 可关闭全部画面特效。文字字段可按人物更换。范围、强度和片尾品牌重排见[视觉效果](visual-effects.md)。

`performance.hairWind`、`performance.torsoRecoil`、`performance.breath` 与 `performance.seatedKick` 均可独立调节，数值 0 关闭，1 为标准强度，最高可调至 2。坐姿踢腿只驱动主动绑定的关节。腿层的 `motion.type` 设为 `seatedKick`，`joint` 填 `thigh` 或 `shin`，`side` 填视角中的 `near` 或 `far`。小腿的 `parent` 可指向同侧大腿层。受力中心、固定区、发束方向、父子关节、补底与可见部位的语义标记保存在 `rig.json`。[拆层与绑定](rigging.md)
