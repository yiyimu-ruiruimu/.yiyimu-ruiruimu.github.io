// 记录"自测成绩"的小程序
// 学生完成自测后，前端把测试项目、得分、正确率等提交进来，写入账本
// 用户身份由 Netlify 服务端自动验证，邮箱无法伪造

const { getStore } = require('@netlify/blobs');

exports.handler = async (event, context) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: '只允许 POST 请求' })
    };
  }

  try {
    // 服务端验证登录用户
    const user = context.clientContext && context.clientContext.user;
    if (!user) {
      return {
        statusCode: 401,
        body: JSON.stringify({ error: '未登录，不记录成绩' })
      };
    }

    let body = {};
    try {
      body = JSON.parse(event.body || '{}');
    } catch (e) {
      body = {};
    }

    // 限制长度，避免异常数据
    const testKey = String(body.testKey || '').slice(0, 50);
    const testName = String(body.testName || '').slice(0, 100);
    const score = Number(body.score) || 0;
    const total = Number(body.total) || 0;
    const accuracy = Number(body.accuracy) || 0;
    const theory = String(body.theory || '').slice(0, 50);
    const config = String(body.config || '').slice(0, 50);
    const troubleshoot = String(body.troubleshoot || '').slice(0, 50);

    if (!testKey || total <= 0) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: '成绩数据不完整' })
      };
    }

    const store = getStore('logs');
    const entry = {
      type: 'score',
      email: user.email,
      userId: user.sub,
      testKey: testKey,
      testName: testName || testKey,
      score: score,
      total: total,
      accuracy: accuracy,
      theory: theory,
      config: config,
      troubleshoot: troubleshoot,
      time: new Date().toISOString(),
      ip: event.headers['client-ip'] || event.headers['x-forwarded-for'] || '未知'
    };

    const key = 'score/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    await store.set(key, JSON.stringify(entry));

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true })
    };
  } catch (error) {
    console.error('记录成绩失败:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: '记录失败' })
    };
  }
};
