# dsh-reject-message

DeepSeek Harness Web 插件: 接管原生提权窗口, 并在原生 plan 审查卡上补一个拒绝入口. 拒绝时可以填写描述, 模型会看到这段话.

原生审批点 "拒绝" 只会回一条固定的 `rejected`, 模型不知道为什么被拒. 本插件用同一张提权卡片接住这次询问, 点拒绝后切到同款拒绝窗口, 描述可选; 留空则不插入描述, 只受下面那条尾句改写影响.

plan 审查卡原生没有拒绝输入框. 本插件不重画这张卡: 卡片, 摘要, 右侧栏里的完整计划, "去聊天里说" / "确认执行" 都由原生渲染, 插件只在卡上多挂一个拒绝入口, 点开弹窗填写描述; 描述走 `exit_plan_mode` 的 Keep planning `custom`, 不是提权那条 post-execute.

## 效果

适用于走标准工具审批卡且会产生工具结果的调用, 包括 `browser_acquire` 和 `browser_open`. 没有命令字段时仍显示审批理由和拒绝输入框. 自动拒绝或普通问答不经过这张卡.

- 提权卡片的等待条, 标题, 工具详情, "拒绝" / "允许一次" 都用原生原子组件与原生窗口排布, Enter 允许一次, Escape 进入拒绝窗口.
- 点拒绝不会立刻结束审批, 而是进入拒绝窗口, 仍展示原来的原因和命令, 并多一个描述输入框.
- 确认拒绝后, Host 把描述插到该次工具错误结果的开头, 并挂一条 plugin additionalContext.
- 提权被拒时宿主那句尾句写着 "it stays denied, so stop and explain instead of working around it", 插件把它换成可以重新阐述后再发起的表述, 前段的拒绝事实与目标档位原样保留. 这一步只看文本, 没填描述时同样生效; 宿主改了措辞就原样放行, 不猜它的新意思.
- 返回可以回到提权窗口. 允许一次仍直接放行.
- plan 审查卡外观完全跟随原生: 摘要, 完整计划预览, 侧栏自动打开都不受影响, 插件只在卡上多一个 "拒绝" 入口; 弹窗留空等于原生 Keep planning.

## 安装

Web 端装进 `web` profile:

```shell
dsh plugin --profile web add azazo1/dsh-reject-message
```

固定版本:

```shell
dsh plugin --profile web add azazo1/dsh-reject-message#v0.1.0
```

本地目录:

```shell
dsh plugin --profile web add "link:$(pwd)"
```

装完重启 `dsh web`, 浏览器里刷新一次页面. 卸载: `dsh plugin --profile web remove dsh-reject-message`.

桌面端装进 `desktop` profile. 它由 Electron 应用独占管理, `dsh plugin` 会拒绝 `--profile desktop`, 所以要用应用内的插件管理器: 在插件页的安装入口填上面命令里对应的包名或本地目录. 装上后重启应用, 窗口刷新一次.

要求 DSH `^0.3.0-rc.1`, 开发依赖锁定在 `0.3.0-rc.1`.

web 与 desktop 两个 profile 跑的是同一套 Web 应用, 桌面端只是多起一个 Host 子进程并给 `<html>` 打上平台标记, 所以同一份包在两边通用, 不需要分别构建.

开发检查: `just verify`.

## 配置

`cordis.patch.yml` 行配置:

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `maxLength` | `4000` | 拒绝描述最大字符数 |

## 实现

提权审批使用原生 `conversation.approval.card` 工厂, 选择拒绝后才显示留言窗口. 确认时经 `rejectMessage/record` 记录描述, Host 在 `tools/post-execute` 中把它交给模型.

计划审查由原生 `ui-user-questions` 渲染. `conversation.plan-review.actions` 中的拒绝按钮通过 `useSessionStatus` 获取当前请求, 只有会话, 请求和问题都与卡片一致时才显示. 留言作为 Keep planning 答案的 `custom` 交回.
