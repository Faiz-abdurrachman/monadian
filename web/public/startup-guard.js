// Global startup error guard to prevent silent white screen on mobile browsers
// Externalized from index.html so Content-Security-Policy can omit 'unsafe-inline' in script-src.
(function () {
  window.addEventListener('error', function (e) {
    console.error('Monadian Startup Error:', e.message, e.filename, e.lineno);
    var root = document.getElementById('root');
    if (root && (!root.children || root.children.length === 0)) {
      var wrap = document.createElement('div');
      wrap.style.cssText =
        'color:#2F121A;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#FFF8F7;font-family:sans-serif;text-align:center;padding:20px;';

      var icon = document.createElement('div');
      icon.style.cssText = 'font-size:32px;margin-bottom:12px;';
      icon.textContent = '🌸';

      var title = document.createElement('h2');
      title.style.cssText = 'color:#FF4D6D;margin:0 0 8px;';
      title.textContent = 'MONADIAN';

      var msg = document.createElement('p');
      msg.style.cssText = 'color:#574144;font-size:13px;max-width:280px;line-height:1.4;';
      msg.textContent =
        'Memuat sistem game Monad... Silakan ketuk tombol di bawah jika layar belum muncul.';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText =
        'margin-top:16px;background:linear-gradient(to right,#FF758F,#FF4D6D);color:white;font-weight:bold;border:none;padding:10px 24px;border-radius:12px;font-size:14px;cursor:pointer;';
      btn.textContent = 'Muat Ulang (Reload)';
      btn.addEventListener('click', function () {
        window.location.reload();
      });

      wrap.appendChild(icon);
      wrap.appendChild(title);
      wrap.appendChild(msg);
      wrap.appendChild(btn);
      root.appendChild(wrap);
    }
  });
})();
