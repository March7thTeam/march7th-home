// 站点内容的唯一来源：目录、搜索索引、JSON-LD 和 llms.txt 都由 tools/build.mjs 从这里生成。
// 新增作品只改这个文件，然后运行 `node tools/build.mjs`。

export const SITE = {
  url: 'https://march7th.cn/',
  name: 'March7thTeam',
  tagline: '把一瞬间，做成能用很久的东西。',
  founded: '2022-05-17',
  github: 'https://github.com/March7thTeam',
  community: 'https://misskey.march7th.cn/',
};

// 目录分类。color 统一明度与彩度（oklch 0.68 0.08），只变色相，不冲淡纸墨橙三色体系。
export const CATEGORIES = [
  { id: 'platform', name: '平台服务', note: '把想法连接起来。', color: 'oklch(0.68 0.08 240)' },
  { id: 'oss', name: '开源项目', note: '源码都在 GitHub，欢迎来翻。', color: 'oklch(0.68 0.08 350)' },
  { id: 'hsr', name: '崩坏：星穹铁道', note: '下一站，跃迁与灵感。', color: 'oklch(0.68 0.08 285)' },
  { id: 'gi', name: '原神', note: '计算、演奏，也留一点好运。', color: 'oklch(0.68 0.08 82)' },
  { id: 'zzz', name: '绝区零', note: '接入新艾利都的另一面。', color: 'oklch(0.68 0.08 42)' },
  { id: 'daily', name: '实用工具', note: '让日常操作轻一点。', color: 'oklch(0.68 0.08 165)' },
];

// repo：我们自己的开源仓库（有则显示「开源」标记）；domain：列表里展示的地址（缺省取 url 的域名）
// origin：缺省为原创。'hosted' 表示托管别人的开源项目，必须写 upstream：
//   by 原作者，url 原仓库（找不到仓库时写作者主页并加 note），org 表示作者是组织，label 可替换默认署名「原作 by」。
//   目录会显示「托管」标记和署名，并在末尾的「出处」里列出原仓库。来源核对记录见 docs/SOURCES.md。
export const PRODUCTS = [
  // 平台服务
  {
    id: 'api', cat: 'platform', name: 'AI API 换乘枢纽',
    desc: 'OpenAI 兼容接口，换一个 base_url 就能接入；注册即领密钥，按积分结算，每次调用都有记录。',
    url: 'https://api.march7th.cn/', repo: 'https://github.com/March7thTeam/march7th-api',
    kw: 'api openai gpt claude 模型 网关 密钥 key 接口',
  },
  {
    id: 'misskey', cat: 'platform', name: '三月第七站',
    desc: '基于 Misskey 的社区，分享日常、想法与新鲜事。',
    url: 'https://misskey.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Misskey', url: 'https://github.com/misskey-dev/misskey', org: true, label: '软件 Misskey' },
    kw: '社区 misskey 联邦宇宙 fediverse 论坛 交流',
  },
  {
    id: 'paste', cat: 'platform', name: 'March7th Paste',
    desc: '把代码、Markdown、公式和短笺变成一个链接，支持访问密码与阅后即焚。',
    url: 'https://paste.march7th.cn/', repo: 'https://github.com/March7thTeam/CloudPaste/tree/main/march7th-paste',
    kw: '剪贴板 分享 代码 markdown pastebin 文件',
  },
  {
    id: 'profile', cat: 'platform', name: 'EarthOL 玩家档案',
    desc: '把你的人生渲染成一份玩家档案，记录角色设定。',
    url: 'https://profile.march7th.cn/',
    kw: 'earthol 档案 角色 人生 卡片',
  },

  // 开源项目
  {
    id: 'fog', cat: 'oss', name: '雾港档案',
    desc: '悬疑解谜网页游戏：在港口调查室里校准时间、修复录音、拼合照片，重建失踪案的证据链。',
    url: 'https://fog-harbor-archive.luomo.moe/', repo: 'https://github.com/March7thTeam/fog-harbor-archive',
    kw: '解谜 游戏 悬疑 推理 侦探 fog harbor',
  },
  {
    id: 'atlas', cat: 'oss', name: 'Design Atlas',
    desc: '浏览器里的前端设计工作台：80 个网站案例、实时编辑预览、模块拼装与源码导出。',
    url: 'https://design-atlas.march7th.cn/', repo: 'https://github.com/March7thTeam/design-atlas',
    kw: '设计 前端 模板 网页 工作台 组件 design',
  },
  {
    id: 'mcbot', cat: 'oss', name: 'mc-bot',
    desc: 'Minecraft 合作生存机器人：原版、Paper、Fabric、Forge、NeoForge 都能进，AI 后端可插拔，支持工作流与 MCP。',
    url: 'https://github.com/March7thTeam/mc-bot#readme', domain: 'gh:March7thTeam/mc-bot',
    repo: 'https://github.com/March7thTeam/mc-bot',
    kw: 'minecraft 我的世界 mc 机器人 bot mineflayer ai mcp 生存',
  },
  {
    id: 'boardroom', cat: 'oss', name: 'Boardroom',
    desc: 'Agent 协商与证据账本：Agent 询价、提案、承诺、交付证据，人来观察、干预和验收。',
    url: 'https://github.com/March7thTeam/boardroom#readme', domain: 'gh:March7thTeam/boardroom',
    repo: 'https://github.com/March7thTeam/boardroom',
    kw: 'agent 智能体 看板 协商 治理 ai 账本 kanban',
  },
  {
    id: 'proxy', cat: 'oss', name: '白名单下载代理',
    desc: '只放行白名单域名的流式下载代理，支持 Range 断点续传，DNS 解析后拒绝内网目标。',
    url: 'https://github.com/March7thTeam/file-download-proxy#readme', domain: 'proxy.march7th.cn',
    repo: 'https://github.com/March7thTeam/file-download-proxy',
    kw: '下载 代理 加速 github proxy ssrf range',
  },

  // 以下 14 个都是托管：社区作者的开源项目，我们只部署并加了 SEO 元数据
  // 崩坏：星穹铁道
  {
    id: 'hsrwarp', cat: 'hsr', name: '跃迁模拟器', desc: '模拟星穹铁道跃迁过程，体验列车上的小小期待。', url: 'https://hsrwarp.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Mantan21', url: 'https://github.com/Mantan21/HSR-Warp-Simulator', org: true },
    kw: '星铁 抽卡 跃迁 模拟 warp',
  },
  {
    id: 'lightcone', cat: 'hsr', name: '流光忆庭', desc: '自定义光锥内容，生成星穹铁道风格的光锥。', url: 'https://light-cone.march7th.cn/',
    origin: 'hosted', upstream: { by: 'blacktunes', url: 'https://github.com/blacktunes/sr-light-cone' },
    kw: '星铁 光锥 生成 light cone',
  },
  {
    id: 'msg', cat: 'hsr', name: '星穹短信', desc: '生成星穹铁道风格的短信对话，写下脑海里的故事。', url: 'https://msg.march7th.cn/',
    origin: 'hosted', upstream: { by: 'blacktunes', url: 'https://github.com/blacktunes/sr-message-maker' },
    kw: '星铁 短信 对话 生成',
  },
  {
    id: 'grove', cat: 'hsr', name: '罗浮杂俎', desc: '打开星穹铁道风格的罗浮杂俎，浏览仙舟奇谈。', url: 'https://sr-ghostly-grove.march7th.cn/',
    origin: 'hosted', upstream: { by: 'blacktunes', url: 'https://github.com/blacktunes/sr-ghostly-grove' },
    kw: '星铁 罗浮 仙舟 杂俎',
  },

  // 原神
  {
    id: 'yswish', cat: 'gi', name: '祈愿模拟器', desc: '模拟原神祈愿过程，感受愿望揭晓的瞬间。', url: 'https://yswish.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Mantan21', url: 'https://github.com/Mantan21/Genshin-Impact-Wish-Simulator', org: true },
    kw: '原神 抽卡 祈愿 模拟 wish',
  },
  {
    id: 'gsdmg', cat: 'gi', name: '伤害计算与可视化', desc: '计算原神伤害，用可视化结果辅助理解输出。', url: 'https://gsdmg.march7th.cn/',
    origin: 'hosted', upstream: { by: 'never1andwxy', url: 'https://github.com/never1andwxy/GenshinImpactDMGvisualizer_WEB' },
    kw: '原神 伤害 计算 配装 dmg',
  },
  {
    id: 'gsmusic', cat: 'gi', name: '琴谱练习与录制', desc: '练习原神琴谱，录制指尖流过的旋律。', url: 'https://gsmusic.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Specy', url: 'https://github.com/Specy/genshin-music' },
    kw: '原神 琴谱 风物之诗琴 音乐 music',
  },
  {
    id: 'gspiano', cat: 'gi', name: '原神钢琴', desc: '在网页里打开原神钢琴，随时弹奏一段旋律。', url: 'https://gs-piano.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Ran-ying', url: 'https://github.com/Ran-ying/Genshin-piano' },
    kw: '原神 钢琴 演奏 piano',
  },
  {
    id: 'gsteam', cat: 'gi', name: '随机组队', desc: '随机生成原神角色队伍，为下一次冒险换个组合。', url: 'https://genshin-team.march7th.cn/',
    origin: 'hosted', upstream: { by: 'Pustur', url: 'https://github.com/Pustur/genshin-impact-team-randomizer' },
    kw: '原神 组队 随机 队伍',
  },
  {
    id: 'start', cat: 'gi', name: '原神，启动！', desc: '一个「原神启动」主题的趣味页面。', url: 'https://start.march7th.cn/',
    origin: 'hosted', upstream: { by: 'righit', url: 'https://github.com/righit', note: '原仓库已不公开' },
    kw: '原神 启动 梗',
  },

  // 绝区零
  {
    id: 'interknot', cat: 'zzz', name: '绳网', desc: '打开绝区零风格的绳网页面。', url: 'https://interknot.march7th.cn/',
    origin: 'hosted', upstream: { by: 'blacktunes', url: 'https://github.com/blacktunes/interknot' },
    kw: '绝区零 绳网 zzz inter-knot',
  },

  // 实用工具
  {
    id: 'ittool', cat: 'daily', name: 'IT Tools', desc: '开发者常用工具箱，集中处理编码、转换、生成等日常小任务。', url: 'https://ittool.march7th.cn/',
    origin: 'hosted', upstream: { by: 'CorentinTh', url: 'https://github.com/CorentinTh/it-tools' },
    kw: '开发 工具 编码 转换 json base64 uuid',
  },
  {
    id: 'hot', cat: 'daily', name: '今日热榜', desc: '聚合各平台热门话题，看看今天大家在关注什么。', url: 'https://hot.march7th.cn/',
    origin: 'hosted', upstream: { by: 'imsyy', url: 'https://github.com/imsyy/DailyHot' },
    kw: '热榜 热搜 新闻 微博 知乎',
  },
  {
    id: 'email', cat: 'daily', name: '临时邮箱', desc: '按需使用一天有效的临时邮件地址。', url: 'https://email.march7th.cn/',
    origin: 'hosted', upstream: { by: 'oiov', url: 'https://github.com/oiov/vmail' },
    kw: '邮箱 临时 email 验证码',
  },
];

// 成员站点：只出现在「成员」区和搜索里，不进目录
export const MEMBER_LINKS = [
  { id: 'blog', name: '洛墨的博客', desc: '记录 AI 智能体、开发实践、服务器运维与日常。', url: 'https://blog.luomo.moe/', kw: '洛墨 luomo 博客 blog' },
  { id: 'luomo', name: '洛墨站主页', desc: '洛墨的个人主页，云上世界的站点入口。', url: 'https://luomo.moe/', kw: '洛墨 luomo 主页' },
  { id: 'now', name: 'Luomo Now', desc: '洛墨此刻在做什么。', url: 'https://status.luomo.moe/', kw: '洛墨 状态 now' },
  { id: 'yang', name: '阳的小站', desc: '阳的个人小站。', url: 'https://yang-qwq.dev/', kw: '阳 yang yang-qwq 博客 小站' },
];

export const ICP = [
  { text: '萌ICP备20247012号', href: 'https://icp.gov.moe/?keyword=20247012' },
  { text: '辽ICP备2025053568号-2', href: 'https://beian.miit.gov.cn/' },
];
