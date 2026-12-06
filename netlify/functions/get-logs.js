// 管理员查账小程序
// 只有管理员邮箱能调用，返回账本里的记录，并支持按账户筛选与按账户汇总
// 用法：GET /api/get-logs                      返回全部 + 账户汇总
//       GET /api/get-logs?email=xxx@...       只看某个账户的记录（汇总仍为全部账户）
//       GET /api/get-logs?type=login          只看进入平台记录
//       GET /api/get-logs?type=operation      只看操作记录
//       GET /api/get-logs?type=score          只看自测成绩
//       GET /api/get-logs?test=vlan           只看某个测试项目的成绩

const { getStore } = require('@netlify/blobs');

// 管理员邮箱列表（只有这些邮箱能看日志）
const ADMIN_EMAILS = ['272989398@qq.com'];

// 最多返回多少条（防止一次拉太多）
const MAX_ENTRIES = 500;

exports.handler = async (event, context) => {
  try {
    // 验证调用者是管理员
    const user = context.clientContext && context.clientContext.user;
    if (!user || !ADMIN_EMAILS.includes(user.email)) {
      return {
        statusCode: 403,
        body: JSON.stringify({ error: '无权访问：仅管理员可查看日志' })
      };
    }

    const params = event.queryStringParameters || {};
    const type = params.type || 'all';
    const emailFilter = (params.email || '').trim().toLowerCase();
    const testFilter = (params.test || '').trim().toLowerCase();
    const store = getStore('logs');

    // 全量记录（用于汇总）与筛选后的明细（用于表格展示）
    const allLoginLogs = [];
    const allOperationLogs = [];
    const allScores = [];
    const loginLogs = [];
    const operationLogs = [];
    const scores = [];

    function accept(email) {
      return !emailFilter || String(email || '').toLowerCase() === emailFilter;
    }

    // 读取指定前缀的日志：先按 key（时间戳开头）倒序取最新，再解析
    // extraAccept 用于成绩的项目筛选（不影响登录/操作日志）
    // 单个前缀失败不中断整体（例如某个 store 暂时不可用），错误收集到 readErrors 一并返回
    const readErrors = [];
    async function loadLogs(prefix, allBucket, filteredBucket, extraAccept) {
      try {
        const result = await store.list({ prefix: prefix });
        const blobs = (result && result.blobs) || [];
        const latest = blobs.slice().sort((a, b) => b.key.localeCompare(a.key)).slice(0, MAX_ENTRIES);
        for (const b of latest) {
          try {
            const data = await store.get(b.key, { type: 'json' });
            if (!data) continue;
            allBucket.push(data);
            if (accept(data.email) && (!extraAccept || extraAccept(data))) filteredBucket.push(data);
          } catch (e) { /* 跳过坏数据 */ }
        }
      } catch (e) {
        console.error('读取日志失败 ' + prefix + ':', e);
        readErrors.push(prefix + ': ' + (e && e.message ? e.message : String(e)));
      }
      allBucket.sort((a, b) => new Date(b.time) - new Date(a.time));
      filteredBucket.sort((a, b) => new Date(b.time) - new Date(a.time));
    }

    if (type === 'all' || type === 'login') {
      await loadLogs('login/', allLoginLogs, loginLogs);
    }
    if (type === 'all' || type === 'operation') {
      await loadLogs('op/', allOperationLogs, operationLogs);
    }
    if (type === 'all' || type === 'score') {
      await loadLogs('score/', allScores, scores, function(s) {
        return !testFilter || String(s.testKey || '').toLowerCase() === testFilter;
      });
    }

    // 按账户汇总：进入次数、操作次数、最后活跃时间（基于全量记录）
    const accounts = {};
    function touch(email) {
      const key = email || '未知用户';
      if (!accounts[key]) {
        accounts[key] = {
          email: key, loginCount: 0, operationCount: 0,
          testCount: 0, scoreSum: 0, totalSum: 0, lastActive: null
        };
      }
      return accounts[key];
    }
    allLoginLogs.forEach(function(l) {
      const a = touch(l.email);
      a.loginCount++;
      if (!a.lastActive || new Date(l.time) > new Date(a.lastActive)) a.lastActive = l.time;
    });
    allOperationLogs.forEach(function(l) {
      const a = touch(l.email);
      a.operationCount++;
      if (!a.lastActive || new Date(l.time) > new Date(a.lastActive)) a.lastActive = l.time;
    });
    allScores.forEach(function(s) {
      const a = touch(s.email);
      a.testCount++;
      a.scoreSum += (Number(s.score) || 0);
      a.totalSum += (Number(s.total) || 0);
      if (!a.lastActive || new Date(s.time) > new Date(a.lastActive)) a.lastActive = s.time;
    });
    const accountSummary = Object.keys(accounts)
      .map(function(k) {
        const a = accounts[k];
        a.avgScore = a.totalSum > 0 ? Math.round((a.scoreSum / a.totalSum) * 100) : null;
        return a;
      })
      .sort(function(a, b) { return new Date(b.lastActive || 0) - new Date(a.lastActive || 0); });

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loginLogs: loginLogs,
        operationLogs: operationLogs,
        scores: scores,
        accountSummary: accountSummary,
        filterEmail: emailFilter || null,
        filterTest: testFilter || null,
        readErrors: readErrors
      })
    };
  } catch (error) {
    console.error('查询日志失败:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: '查询失败：' + (error && error.message ? error.message : String(error)),
        errorType: error && error.name ? error.name : 'Error'
      })
    };
  }
};
