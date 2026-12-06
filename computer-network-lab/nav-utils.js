/**
 * nav-utils.js - 站点公共导航条
 * 在所有子页面注入「返回上一页 / 返回主页」；
 * 管理员登录后额外显示「账户管理 / 查看日志」入口。
 * 用法：在 <body> 后引入本脚本即可，无需在其他脚本中调用。
 */
(function () {
  'use strict';

  // 管理员邮箱（与 netlify/functions/get-logs.js、admin.html 保持一致）
  var ADMIN_EMAILS = ['272989398@qq.com'];

  // 站点根目录相对路径：html/ 下的页面用 ../，根目录页面用 ./
  var base = location.pathname.indexOf('/html/') !== -1 ||
    location.pathname.indexOf('\\html\\') !== -1 ? '../' : './';

  // 已在管理页时不再显示管理入口，避免自我链接
  var isAdminPage = /(^|\/)admin\.html$/.test(location.pathname);

  // 样式
  var style = document.createElement('style');
  style.textContent = [
    '.site-nav-bar{position:fixed;top:0;left:0;right:0;z-index:10000;',
    'display:flex;align-items:center;gap:6px;flex-wrap:wrap;',
    'padding:8px 16px;background:rgba(255,255,255,.96);',
    'border-bottom:1px solid #e2e8f0;box-shadow:0 1px 6px rgba(0,0,0,.06);',
    'font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-size:14px;}',
    '.site-nav-bar a{display:inline-block;padding:5px 12px;border-radius:5px;',
    'text-decoration:none;color:#2b6cb0;background:#edf4fb;white-space:nowrap;}',
    '.site-nav-bar a:hover{background:#dbeafe;}',
    '.site-nav-bar .nav-home{background:#2b6cb0;color:#fff;}',
    '.site-nav-bar .nav-home:hover{background:#1a4971;}',
    '.site-nav-bar .nav-admin{display:none;align-items:center;gap:6px;',
    'margin-left:auto;padding-left:10px;border-left:1px solid #e2e8f0;}',
    '.site-nav-bar .nav-admin a{background:#805ad5;color:#fff;}',
    '.site-nav-bar .nav-admin a:hover{background:#6b46c1;}',
    '.site-nav-bar .nav-label{color:#718096;font-size:12px;margin-right:2px;}',
    'body{padding-top:44px;}',
    '@media(max-width:600px){.site-nav-bar{padding:6px 10px;font-size:13px;}',
    '.site-nav-bar a{padding:4px 8px;}}'
  ].join('');
  document.head.appendChild(style);

  // 导航条 DOM
  var bar = document.createElement('div');
  bar.className = 'site-nav-bar';
  bar.innerHTML =
    '<a href="javascript:void(0)" class="nav-back" title="返回上一页">← 返回</a>' +
    '<a href="' + base + 'index.html" class="nav-home" title="返回平台首页">主页</a>' +
    (isAdminPage ? '' :
      '<span class="nav-admin">' +
      '<span class="nav-label">管理：</span>' +
      '<a href="' + base + 'admin.html?tab=accounts">账户管理</a>' +
      '<a href="' + base + 'admin.html?tab=logs">查看日志</a>' +
      '<a href="' + base + 'admin.html?tab=scores">测试成绩</a>' +
      '</span>');
  if (document.body) {
    document.body.insertBefore(bar, document.body.firstChild);
  }

  // 返回按钮：优先 history.back，无历史时回主页
  bar.querySelector('.nav-back').addEventListener('click', function () {
    if (history.length > 1) {
      history.back();
    } else {
      location.href = base + 'index.html';
    }
  });

  // 管理员判定：依赖 netlify-identity-widget，未加载则动态注入
  function refreshAdmin() {
    if (isAdminPage || !window.netlifyIdentity) return;
    var identity = window.netlifyIdentity;
    var user = typeof identity.currentUser === 'function' ? identity.currentUser() : null;
    var panel = bar.querySelector('.nav-admin');
    if (!panel) return;
    panel.style.display = (user && ADMIN_EMAILS.indexOf(user.email) !== -1) ? 'flex' : 'none';
  }

  function bindIdentity(identity) {
    if (!identity) return;
    if (typeof identity.on === 'function') {
      identity.on('login', refreshAdmin);
      identity.on('logout', refreshAdmin);
      identity.on('init', refreshAdmin);
    }
    refreshAdmin();
  }

  if (window.netlifyIdentity) {
    // 若页面已引入 widget，稍等其 init 完成再判定
    setTimeout(function () { bindIdentity(window.netlifyIdentity); }, 300);
  } else {
    var script = document.createElement('script');
    script.src = 'https://identity.netlify.com/v1/netlify-identity-widget.js';
    script.onload = function () {
      if (window.netlifyIdentity && typeof window.netlifyIdentity.init === 'function') {
        window.netlifyIdentity.init();
      }
      bindIdentity(window.netlifyIdentity);
    };
    document.head.appendChild(script);
  }
})();
