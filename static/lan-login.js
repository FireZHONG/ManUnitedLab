const form = document.getElementById('login-form');
const input = document.getElementById('pin');
const status = document.getElementById('login-status');
const submit = document.getElementById('login-submit');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pin = input.value.trim();
  if (!/^[0-9]{6}$/.test(pin)) {
    status.textContent = '请输入 6 位数字访问口令。';
    input.focus();
    return;
  }
  submit.disabled = true;
  status.textContent = '正在验证…';
  try {
    const response = await fetch('/api/lan/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
      credentials: 'same-origin',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      status.textContent = result.error || '口令验证失败，请重试。';
      input.select();
      return;
    }
    status.textContent = '验证成功，正在进入…';
    window.location.replace('/');
  } catch (error) {
    status.textContent = '无法连接本机服务，请确认电脑上的助手仍在运行。';
  } finally {
    submit.disabled = false;
  }
});
