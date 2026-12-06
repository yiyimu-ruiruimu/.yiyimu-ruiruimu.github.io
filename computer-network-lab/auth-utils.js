// auth-utils.js：Netlify Identity 通用初始化脚本
// 替换原来的 Auth0 方案，改用 Netlify 内置的身份认证服务
// 使用方法：在 HTML 中引入 Netlify Identity Widget + 本文件

// 等待 netlify-identity-widget 加载完成
function waitForIdentity() {
  return new Promise((resolve) => {
    if (window.netlifyIdentity) {
      resolve(window.netlifyIdentity);
      return;
    }
    // 每 100ms 检查一次，最多等 5 秒
    let attempts = 0;
    const timer = setInterval(() => {
      if (window.netlifyIdentity || attempts > 50) {
        clearInterval(timer);
        resolve(window.netlifyIdentity);
      }
      attempts++;
    }, 100);
  });
}

// 初始化 Identity
async function initIdentity() {
  const identity = await waitForIdentity();
  if (!identity) {
    console.error('Netlify Identity SDK 未加载，请检查 HTML 中的 script 标签');
    return null;
  }
  identity.init();
  return identity;
}

// 打开登录弹窗
async function login() {
  const identity = await initIdentity();
  if (identity) {
    identity.open('login');
  }
}

// 打开注册弹窗
async function register() {
  const identity = await initIdentity();
  if (identity) {
    identity.open('signup');
  }
}

// 退出登录
async function logout() {
  const identity = await initIdentity();
  if (identity) {
    identity.logout();
  }
}

// 检查是否已登录
async function isLoggedIn() {
  const identity = await initIdentity();
  if (!identity) return false;
  const user = identity.currentUser();
  return !!user;
}

// 获取当前用户信息
async function getCurrentUser() {
  const identity = await initIdentity();
  if (!identity) return null;
  return identity.currentUser();
}

// 获取当前用户的邮箱（用于显示）
async function getCurrentUserEmail() {
  const user = await getCurrentUser();
  return user ? user.email : null;
}

// 获取 JWT token（用于调用后端 API）
async function getToken() {
  const identity = await initIdentity();
  if (!identity) return null;
  const user = identity.currentUser();
  if (!user) return null;
  return await user.jwt();
}

// ============ 日志上报功能（第二步新增） ============

// 记录"进入平台"（每次学生打开课程主页时调用一次，相当于考勤）
async function trackLogin() {
  try {
    const token = await getToken();
    if (!token) return;
    await fetch('/.netlify/functions/track-login', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token }
    });
  } catch (e) {
    console.warn('记录进入平台失败（不影响使用）:', e);
  }
}

// 记录"操作行为"（在页面里调用：trackOperation('切换阶段', '阶段一-企业初创')）
// page 缺省自动取当前页面路径，便于后台追溯操作发生在哪个页面
async function trackOperation(action, target, page) {
  try {
    const token = await getToken();
    if (!token) return;
    await fetch('/.netlify/functions/track-operation', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: action,
        target: target || '',
        page: page || window.location.pathname
      })
    });
  } catch (e) {
    console.warn('记录操作失败（不影响使用）:', e);
  }
}

// 页面加载时自动初始化
document.addEventListener('DOMContentLoaded', function() {
  initIdentity().then(identity => {
    if (!identity) return;

    // 登录成功事件：既打印也记入日志
    identity.on('login', (user) => {
      console.log('登录成功:', user.email);
      trackOperation('登录平台', '', window.location.pathname);
    });

    // 退出登录事件
    identity.on('logout', () => {
      console.log('已退出登录');
      trackOperation('退出登录', '', window.location.pathname);
      // 退出后跳回首页
      if (window.location.pathname.includes('/html/')) {
        window.location.href = '../index.html';
      }
    });

    // 自动埋点：用事件委托统一记录资源下载/视频/自测/分析入口的点击
    // 链接可加 data-track 属性自定义动作名；否则按链接类型自动推断
    document.addEventListener('click', function(e) {
      const el = e.target.closest ? e.target.closest('a, button') : null;
      if (!el || !identity.currentUser()) return;

      // 认证动作由上面的 login/logout 事件单独记录，避免重复
      if (/login\(|register\(|logout\(/.test(el.getAttribute('onclick') || '')) return;

      const custom = el.getAttribute('data-track');
      const href = el.getAttribute('href') || '';
      const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!text && !href) return;

      let action = '点击操作';
      if (/\.mp4($|\?)/i.test(href)) action = '观看讲解视频';
      else if (/\.(pkt|pka|docx|pptx|pdf)($|\?)/i.test(href)) action = '下载实验资源';
      else if (/self-test/i.test(href) || /自测/.test(text)) action = '进入智能自测';
      else if (/analysis/i.test(href)) action = '进入数据分析实验';

      trackOperation(custom || action, text || href, window.location.pathname);
    });
  }).catch(error => {
    console.error('Identity 初始化失败:', error);
  });
});
