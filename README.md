# DAYMARK · 顺手工具集

5 个油猴脚本和 10 个可单独打开的 HTML 页面，涵盖论坛签到、音视频笔记、日历整理和多人排期。

**[下载完整工具集 ZIP](https://github.com/terry65536/daymark-tools/archive/refs/heads/main.zip)**　解压后双击对应的 HTML 文件即可使用。首次使用脚本时，可以先打开 [Start.html](./Start.html) 查看前四个脚本的操作说明。

## 油猴脚本

在已安装用户脚本管理器的浏览器里点击下表的安装链接，核对匹配网站和权限后再安装。若浏览器只显示源码，可在脚本管理器中新建脚本并粘贴完整源码。

| 脚本 | 操作方式 | 安装 |
| --- | --- | --- |
| [小站签到](./01-checkin.user.js) | 源论坛与古龙岛。在签到页核对登录状态，每天最多尝试点击一次。可通过脚本菜单按站设置。 | [安装](https://raw.githubusercontent.com/terry65536/daymark-tools/main/01-checkin.user.js) |
| [划词日历](./02-calendar.user.js) | 在 HTTPS 页面选中含日期的通知，按 `Alt+Shift+J`，核对后导出日历。 | [安装](https://raw.githubusercontent.com/terry65536/daymark-tools/main/02-calendar.user.js) |
| [盯一块](./03-watch.user.js) | 按 `Alt+Shift+X` 选定网页区域，重访时对比文字变化。 | [安装](https://raw.githubusercontent.com/terry65536/daymark-tools/main/03-watch.user.js) |
| [留一段](./04-clips.user.js) | 在小宇宙或哔哩哔哩按 `Alt+Shift+K` 标记刚才 20 秒，按 `Alt+Shift+L` 回听、循环或导出笔记。 | [安装](https://raw.githubusercontent.com/terry65536/daymark-tools/main/04-clips.user.js) |
| [周计划](./WeekPlan/weekplan.user.js) | 选中每周、隔周或补课安排，按 `Alt+Shift+P` 展开场次并检查冲突。 | [安装](https://raw.githubusercontent.com/terry65536/daymark-tools/main/WeekPlan/weekplan.user.js) |

仓库内的 [Daymark.user.zip](./Daymark.user.zip) 只包含最初四个脚本。要获取周计划和全部网页工具，请使用顶部的完整下载链接。

## 本地网页工具

GitHub 的文件页显示源码。下载并解压后，用现代浏览器打开对应的 HTML 文件。

| 用途 | 打开的文件 | 功能 |
| --- | --- | --- |
| 操作指南 | [Start.html](./Start.html) | 查看脚本说明，离线使用划词日历 |
| 自选签到 | [SitePass.html](./SitePass/SitePass.html) | 给其他站点生成专用脚本，先预览再启用 |
| 片段笔记 | [ClipDesk.html](./ClipDesk/ClipDesk.html) | 把时间标记与字幕对齐 |
| 批量排期 | [WeekPlan.html](./WeekPlan/WeekPlan.html) | 处理每周、隔周和补课安排 |
| 导入核对 | [CalCheck.html](./CalCheck/CalCheck.html) | 查重、检查冲突、寻找同日空档 |
| 周期活动 | [CalSeries.html](./CalSeries/CalSeries.html) | 展开重复日程，核对改期、加场和取消 |
| 跨时区 | [CalZones.html](./CalZones/CalZones.html) | 对照当地与北京时间，识别夏令时变化 |
| 共同空档 | [MeetWindow.html](./MeetWindow/MeetWindow.html) | 对齐最多 8 人的作息和忙闲时间 |
| 约时投票 | [MeetVote.html](./MeetVote/MeetVote.html) | 收集最多 100 人的回复，比较最多 8 个时间 |
| 分场助手 | [MeetGroups.html](./MeetGroups/MeetGroups.html) | 按名额、最低人数和休息间隔分组，支持固定座位 |

## 从找时间到分场

1. 在 **共同空档** 中挑选 1 到 3 个时间，生成邀约文案。
2. 在 **约时投票** 中新建投票，粘贴邀约文案。收集并核对回复后，点击「保存进度」。
3. 在 **分场助手** 中打开这份 JSON，设置名额与开场条件，再导出文案或日历。只有一次活动时，也可以直接在投票工具里导出选中的日程。

## 使用前请注意

- 签到脚本会在已登录的网站上执行操作。请遵守站点规则，先核对目标与设置。
- 含有姓名和选择的投票进度、分场方案以及个人日历请自行保管。分享前检查文案或填写页的内容。
- 日历换算使用浏览器的时区数据。导入日历前请核对时区、重复事件与提醒，避免重复导入。
