/**
 * 独立驱动：不依赖 DSH 客户端，直接调用本仓库 core lib 读取本机微信 4.x 数据。
 * 需要 Node.js 22.5+（node:sqlite / zstdDecompressSync）与 koffi（npm install）。
 *
 * 所有本机相关参数均来自命令行参数或环境变量，仓库内不含任何个人账号/路径：
 *   WECHAT_EXE        微信主程序 Weixin.exe 绝对路径（自动发现失败时用）
 *   WECHAT_DATA_ROOT  微信数据根目录（内含 <账号目录>/db_storage），如 E:\xwechat_files
 *   WECHAT_ACCOUNT_DIR  账号目录完整路径，如 E:\xwechat_files\xxxx_60da（可省略，捕获密钥后自动匹配）
 *   WECHAT_OUT_DIR    导出主目录（默认 ./exports）
 *
 * 用法：
 *   node wechat-cli.mjs config --exe <路径> --data <目录> [--account-dir <完整路径>] [--out <目录>]
 *   node wechat-cli.mjs env
 *   node wechat-cli.mjs capture
 *   node wechat-cli.mjs list
 *   node wechat-cli.mjs read <wxid> [count]
 *   node wechat-cli.mjs export <wxid>
 *   node wechat-cli.mjs daily <wxid>        每日增量导出（供定时任务调用）
 *
 * 捕获密钥需先完全退出微信；脚本会拉起微信并等待你在手机确认登录。
 * 密钥只写本机 <用户目录>/.wechat4-export/key.txt，绝不上传。
 */
import {
  writeSettings,
  describeEnvironment,
  captureDatabaseKey,
  listConversations,
  previewConversation,
  exportConversations,
} from './lib/service.js';

const [action, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};
const env = (name, fallback = '') => process.env[name] ?? fallback;

try {
  if (action === 'config') {
    const s = await writeSettings({
      dataRoot: flag('data') ?? env('WECHAT_DATA_ROOT'),
      accountDir: flag('account-dir') ?? env('WECHAT_ACCOUNT_DIR'),
      wechatExe: flag('exe') ?? env('WECHAT_EXE'),
      captureTimeoutSeconds: 240,
      outDir: flag('out') ?? env('WECHAT_OUT_DIR', 'exports'),
    });
    console.log('配置已写入:', JSON.stringify(s, null, 2));
  } else if (action === 'env') {
    const e = await describeEnvironment();
    console.log(JSON.stringify({
      dataRoots: e.dataRoots, accounts: e.accounts, keyPresent: e.keyPresent,
      keyValidatesAccount: e.keyValidatesAccount, capture: e.capture, stateDir: e.stateDir,
    }, null, 2));
  } else if (action === 'capture') {
    const r = await captureDatabaseKey({ onProgress: (m) => console.log('[进度]', m) });
    console.log(JSON.stringify(r, null, 2));
  } else if (action === 'list') {
    const r = await listConversations();
    if (!r.ok) { console.log(JSON.stringify(r, null, 2)); }
    else {
      console.log(`账号目录: ${r.accountDir}\n会话数: ${r.sessions.length}（群聊 ${r.sessions.filter((s) => s.isGroup).length}）`);
      for (const s of r.sessions.filter((x) => x.isGroup)) {
        console.log(`${s.name}\t${s.wxid}\t${new Date(s.lastTimestamp * 1000).toISOString()}`);
      }
    }
  } else if (action === 'read') {
    if (!rest[0]) throw new Error('缺少 wxid');
    console.log(JSON.stringify(await previewConversation(rest[0], Number(rest[1]) || 200), null, 2));
  } else if (action === 'export') {
    if (!rest[0]) throw new Error('缺少 wxid');
    console.log(JSON.stringify(await exportConversations({ wxids: [rest[0]] }), null, 2));
  } else if (action === 'daily') {
    if (!rest[0]) throw new Error('缺少 wxid');
    const r = await exportConversations({ wxids: [rest[0]], incremental: true });
    console.log(JSON.stringify({
      ok: r.ok, exportDir: r.exportDir, bundle: r.bundle,
      exported: r.exported?.map((e) => ({ name: e.name, total: e.total, first: e.first, last: e.last })),
      noNewMessages: r.noNewMessages, error: r.error,
    }, null, 2));
  } else {
    console.log('用法: config | env | capture | list | read <wxid> | export <wxid> | daily <wxid>');
  }
} catch (error) {
  console.error('错误:', error?.stack ?? error);
  process.exit(1);
}
